"""Bounded local video timestamp inspection (independent of pose inference)."""
import json
import math
import shutil
import subprocess
from fractions import Fraction

MAX_DURATION = 45.0
MAX_FRAMES = 18_000
MAX_OUTPUT = 8 * 1024 * 1024


def ffprobe_available():
    return shutil.which("ffprobe") is not None


def number(value):
    try:
        result = float(value)
        return result if math.isfinite(result) else None
    except (TypeError, ValueError):
        return None


def parse_index(data):
    streams = data.get("streams", [])
    if len(streams) != 1:
        raise ValueError("No usable first video stream.")
    stream = streams[0]
    fmt = data.get("format", {})
    duration = number(fmt.get("duration"))
    if duration is None or not 0 < duration <= MAX_DURATION + 0.001:
        raise ValueError("Frame indexing requires a finite clip of 45 seconds or less.")
    frames = data.get("frames", [])
    if not frames or len(frames) > MAX_FRAMES:
        raise ValueError("No decoded frames or frame limit exceeded.")
    origin = number(fmt.get("start_time"))
    if origin is None:
        raise ValueError("The movie time origin is unknown; use approximate stepping.")
    raw = [number(f.get("best_effort_timestamp_time")) for f in frames]
    if any(t is None for t in raw):
        raise ValueError("Missing decoded timestamps; use approximate stepping.")
    timestamps = [round(t - origin, 6) for t in raw]
    if timestamps[0] < -0.001 or timestamps[-1] > duration + 0.001:
        raise ValueError("Decoded timestamps do not align to the movie duration.")
    timestamps[0] = max(0, timestamps[0])
    gaps = [b - a for a, b in zip(timestamps, timestamps[1:])]
    if any(g <= 0 for g in gaps):
        raise ValueError("Duplicate or non-monotonic decoded timestamps; use approximate stepping.")
    try:
        fps = float(Fraction(stream.get("avg_frame_rate", "0/1")))
    except (ValueError, ZeroDivisionError, TypeError):
        fps = 0
    if not math.isfinite(fps) or fps <= 0:
        fps = (len(timestamps) - 1) / (timestamps[-1] - timestamps[0]) if len(timestamps)>1 else 0
    rotation = next((number(s["rotation"]) for s in stream.get("side_data_list", []) if "rotation" in s), 0)
    variable = bool(len(gaps)>1 and max(gaps)-min(gaps)>max(0.001, 0.05*min(gaps)))
    width, height = stream.get("width"), stream.get("height")
    if not isinstance(width,int) or not isinstance(height,int) or not 0 < width <= 16384 or not 0 < height <= 16384:
        raise ValueError("Unsupported coded image dimensions.")
    return {"timestamps":timestamps,"duration":duration,"nominal_fps":fps,"variable_rate":variable,
            "width":width,"height":height,"rotation":rotation,
            "sample_aspect_ratio":stream.get("sample_aspect_ratio","unknown"),
            "source":"ffprobe-decoded","start_offset":timestamps[0]}


def inspect_video(path):
    """Use the local executable, not a shell or network URL. Restrict formats and protocols."""
    exe = shutil.which("ffprobe")
    if not exe:
        raise RuntimeError("ffprobe is not installed.")
    cmd = [exe,"-hide_banner","-loglevel","error","-protocol_whitelist","file",
           "-format_whitelist","mov,matroska,webm,avi,mpegts,mpeg,flv",
           "-select_streams","v:0","-show_entries",
           "format=start_time,duration:stream=width,height,avg_frame_rate,sample_aspect_ratio:stream_side_data=rotation",
           "-of","json",str(path)]
    # Probe the duration first, so a long clip is not decoded merely to reject it.
    try:
        meta = subprocess.run(cmd, capture_output=True, check=True, timeout=12)
        metadata = json.loads(meta.stdout)
        duration = number(metadata.get("format", {}).get("duration"))
        if duration is None or not 0 < duration <= MAX_DURATION + .001:
            raise ValueError("Frame indexing requires a finite clip of 45 seconds or less.")
        # 46 seconds is a hard limit on the read interval; the output is limited
        # and the actual decoded timestamps are validated again.
        frame_cmd = cmd[:cmd.index("-show_entries")] + ["-show_frames","-read_intervals","%+46",
                                  "-show_entries","frame=best_effort_timestamp_time",
                                  "-of","json",str(path)]
        result = subprocess.run(frame_cmd, capture_output=True, check=True, timeout=30)
        if len(result.stdout)>MAX_OUTPUT:
            raise ValueError("Frame index output exceeds the supported limit.")
        metadata["frames"] = json.loads(result.stdout).get("frames", [])
        return parse_index(metadata)
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired,json.JSONDecodeError) as e:
        raise ValueError("Could not inspect this video locally. Use an upright MP4 or approximate stepping.") from e
