"""Finalize a local browser recording into a seekable container without re-encoding.

Remux only supported video codecs. The original browser recording is kept by
the client; rejected files are never silently converted into approximate time.
"""
import json
import shutil
import subprocess
from pathlib import Path

from .video_index import inspect_video

MAX_RECORDING_BYTES=150*1024*1024
CODECS={"vp8":("webm","video/webm"),"vp9":("webm","video/webm"),"av1":("webm","video/webm"),"h264":("mp4","video/mp4")}

def recording_available():
    return bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))

def finalize_recording(path,directory):
    if not recording_available():raise RuntimeError("FFmpeg and ffprobe are required to finalize the recording.")
    probe=[shutil.which("ffprobe"),"-hide_banner","-loglevel","error","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm","-select_streams","v:0","-show_entries","stream=codec_name","-of","json",str(path)]
    try:
        r=subprocess.run(probe,capture_output=True,check=True,timeout=10)
        streams=json.loads(r.stdout).get("streams",[])
        if len(streams)!=1 or streams[0].get("codec_name") not in CODECS:raise ValueError("Recording codec is not supported for lossless remux. Save the original and use a supported video import.")
        ext,media=CODECS[streams[0]["codec_name"]]
        output=Path(directory)/("finalized."+ext)
        # Stream copy: preserve encoded images and variable timing, strip audio,
        # metadata and other streams. Time/output bounds are guards, not trims:
        # inspect_video subsequently rejects any duration exceeding 45 s.
        cmd=[shutil.which("ffmpeg"),"-hide_banner","-nostdin","-loglevel","error","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm",
             "-copyts","-start_at_zero","-i",str(path),"-map","0:v:0","-an","-sn","-dn","-map_metadata","-1","-map_chapters","-1",
             "-c:v","copy","-t","46","-fs",str(MAX_RECORDING_BYTES+1)]
        if ext=="mp4":cmd+=["-movflags","+faststart"]
        cmd+=[str(output)]
        subprocess.run(cmd,capture_output=True,check=True,timeout=40)
        if not output.is_file() or not 0<output.stat().st_size<MAX_RECORDING_BYTES:raise ValueError("Finalized recording exceeds the supported file size.")
        index=inspect_video(output)
        if index["width"]>4096 or index["height"]>4096:raise ValueError("Recording resolution exceeds the supported size.")
        return output,media,index
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired,json.JSONDecodeError,OSError) as error:
        raise ValueError("Could not finalize the local recording. Save the original or import an upright MP4.") from error
