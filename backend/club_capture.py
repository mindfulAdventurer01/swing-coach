"""Decode a bounded neighborhood of actual grayscale video frames.

The decoded stream must agree with an independently generated ffprobe index.
No nominal frame-rate seek or guessed timestamp shift can produce a verified
capture. Local-only, no model or NumPy dependency.
"""
import base64
import bisect
import math
import re
import shutil
import subprocess
from fractions import Fraction

from .video_index import inspect_video, ffprobe_available

MAX_SIDE = 640
MAX_NEIGHBORS = 24
MAX_WINDOW = .4
MAX_TIMESTAMP_ERROR = .0005

def capture_available():
    return bool(shutil.which("ffmpeg")) and ffprobe_available()

def match_timestamp(times, t):
    if not isinstance(t,(int,float)) or isinstance(t,bool) or not math.isfinite(t) or not times:
        return None
    j=bisect.bisect_left(times,t)
    candidates=[i for i in (j-1,j) if 0<=i<len(times)]
    i=min(candidates,key=lambda i:abs(times[i]-t))
    gap=min(times[i]-times[i-1] if i else math.inf,times[i+1]-times[i] if i+1<len(times) else math.inf)
    return i if abs(times[i]-t)<=min(MAX_TIMESTAMP_ERROR,.4*gap) else None

def choose_window(index, t, radius):
    times=index["timestamps"]
    if not isinstance(radius,(int,float)) or isinstance(radius,bool) or not math.isfinite(radius) or not 0<=radius<=MAX_WINDOW:
        raise ValueError("Club capture range must be between 0 and 0.4 seconds.")
    seed=match_timestamp(times,t)
    if seed is None:
        raise ValueError("Seed timestamp is not an actual decoded frame. Use frame stepping and pause on a presented frame.")
    first=max(seed-MAX_NEIGHBORS,bisect.bisect_left(times,times[seed]-radius-1e-9))
    last=min(seed+MAX_NEIGHBORS,bisect.bisect_right(times,times[seed]+radius+1e-9)-1)
    return first,last,seed

def verify_capture_times(stderr, expected):
    """Parse showinfo integer PTS/time_base, not rounded pts_time text."""
    lines=stderr.decode("utf-8",errors="replace").splitlines()
    bases=[]; actual=[]
    for line in lines:
        if "showinfo" not in line:continue
        meta=re.search(r"config in time_base:\s*(\d+/\d+)",line)
        if meta:bases.append(Fraction(meta.group(1)))
        frame=re.search(r"\bn:\s*(\d+)\s+pts:\s*(-?\d+)\s+pts_time:",line)
        if frame:
            if not bases or int(frame.group(1))!=len(actual):
                raise ValueError("Capture frame sequence or timebase is not reliable.")
            actual.append(float(int(frame.group(2))*bases[-1]))
    if len(actual)!=len(expected):
        raise ValueError("Capture count differs from the independent frame index.")
    if any(b<=a for a,b in zip(actual,actual[1:])) or any(match_timestamp(expected,a)!=i for i,a in enumerate(actual)):
        raise ValueError("Capture timestamps differ from the independent index; no verified frames returned.")
    return max((abs(a-b) for a,b in zip(actual,expected)),default=0)

def capture_frames(path,t,radius):
    if not capture_available():raise RuntimeError("FFmpeg and ffprobe are required for verified club capture.")
    index=inspect_video(path)
    if index["rotation"]!=0 or index["sample_aspect_ratio"] not in ("1:1","unknown","N/A","0:1"):
        raise ValueError("Verified club capture requires an upright square-pixel video.")
    first,last,seed=choose_window(index,t,radius)
    count=last-first+1
    scale=min(1,MAX_SIDE/max(index["width"],index["height"]))
    width=max(2,round(index["width"]*scale));height=max(2,round(index["height"]*scale))
    if min(width,height)<16 or max(width,height)>MAX_SIDE:
        raise ValueError("Unsupported image geometry for club capture.")
    # -copyts/-start_at_zero follows the same origin as ffprobe's format start.
    # No auto rotation, no FPS filter or duplicated frames.
    vf=f"select=between(n\\,{first}\\,{last}),scale={width}:{height}:flags=area,format=gray,showinfo"
    cmd=[shutil.which("ffmpeg"),"-hide_banner","-nostdin","-loglevel","info","-protocol_whitelist","file",
         "-format_whitelist","mov,matroska,webm,avi,mpegts,mpeg,flv","-copyts","-start_at_zero","-noautorotate",
         "-i",str(path),"-map","0:v:0","-an","-sn","-dn","-vf",vf,"-frames:v",str(count),
         "-fps_mode","passthrough","-threads","1","-f","rawvideo","-pix_fmt","gray","pipe:1"]
    try:r=subprocess.run(cmd,capture_output=True,check=True,timeout=30)
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired,OSError) as error:
        raise ValueError("Local frame capture failed. Try an upright H.264 MP4.") from error
    expected=index["timestamps"][first:last+1]
    max_delta=verify_capture_times(r.stderr,expected)
    pixels=width*height
    if len(r.stdout)!=pixels*count:
        raise ValueError("Decoded pixel count is inconsistent with captured frames.")
    frames=[{"index":first+i,"t":ts,"gray":base64.b64encode(r.stdout[i*pixels:(i+1)*pixels]).decode("ascii")} for i,ts in enumerate(expected)]
    return {"schema":1,"source":"ffmpeg-index-match-v1","index":index,"seed_index":seed,"width":width,"height":height,"max_delta_ms":round(max_delta*1000,6),"frames":frames}
