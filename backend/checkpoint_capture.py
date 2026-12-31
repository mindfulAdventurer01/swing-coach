"""Color checkpoint contact sheets from bounded, independently indexed local clips.
No FPS synthesis, no guessed offsets, and no annotations on approximate matches.
"""
import base64
import bisect
import math
import shutil
import subprocess
from .club_capture import capture_available, match_timestamp, verify_capture_times
from .video_index import inspect_video

MAX_CHECKPOINTS=10
MAX_SIDE=640

def choose_checkpoints(index, times):
    if not isinstance(times,list) or not 1<=len(times)<=MAX_CHECKPOINTS:
        raise ValueError("Choose between one and ten checkpoints.")
    if any(type(t) not in (int,float) or not math.isfinite(t) or not 0<=t<=index["duration"] for t in times):
        raise ValueError("Checkpoint time outside the video.")
    if any(b<=a for a,b in zip(times,times[1:])):
        raise ValueError("Checkpoints must be in chronological order.")
    actual=index["timestamps"]
    matches=[]
    for t in times:
        exact=match_timestamp(actual,t)
        i=exact if exact is not None else bisect.bisect_right(actual,t)-1
        if i<0:raise ValueError("A checkpoint precedes the first decoded video frame.")
        matches.append({"requested":t,"index":i,"t":actual[i],"exact":exact is not None})
    return matches

def capture_checkpoints(path,times):
    if not capture_available():raise ValueError("Local FFmpeg and ffprobe are required for checkpoint exports.")
    index=inspect_video(path)
    if index["rotation"]!=0 or index["sample_aspect_ratio"] not in ("1:1","unknown","N/A","0:1"):
        raise ValueError("Checkpoint exports require upright square-pixel video. Convert the original and review it again.")
    matches=choose_checkpoints(index,times)
    indices=sorted({m["index"] for m in matches})
    expected=[index["timestamps"][i] for i in indices]
    factor=min(1,MAX_SIDE/max(index["width"],index["height"]))
    w,h=max(2,round(index["width"]*factor)),max(2,round(index["height"]*factor))
    if min(w,h)<16:raise ValueError("Unsupported image geometry for checkpoint export.")
    select="+".join(f"eq(n\\,{i})" for i in indices)
    vf=f"select={select},scale={w}:{h}:flags=area,format=rgb24,showinfo"
    cmd=[shutil.which("ffmpeg"),"-hide_banner","-nostdin","-loglevel","info","-protocol_whitelist","file",
         "-format_whitelist","mov,matroska,webm,avi,mpegts,mpeg,flv","-copyts","-start_at_zero","-noautorotate",
         "-i",str(path),"-map","0:v:0","-an","-sn","-dn","-vf",vf,"-frames:v",str(len(indices)),
         "-fps_mode","passthrough","-threads","1","-f","rawvideo","-pix_fmt","rgb24","pipe:1"]
    try:r=subprocess.run(cmd,capture_output=True,check=True,timeout=40)
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired,OSError) as e:
        raise ValueError("Local color checkpoint capture failed. Try an upright H.264 MP4.") from e
    delta=verify_capture_times(r.stderr,expected)
    pixels=w*h*3
    if len(r.stdout)!=pixels*len(indices):raise ValueError("Unexpected decoded color pixel count.")
    frames=[{"index":i,"t":t,"rgb":base64.b64encode(r.stdout[j*pixels:(j+1)*pixels]).decode("ascii")} for j,(i,t) in enumerate(zip(indices,expected))]
    return {"schema":1,"source":"ffmpeg-color-index-match-v1","width":w,"height":h,
            "index":index,"max_delta_ms":round(delta*1000,6),"matches":matches,"frames":frames}
