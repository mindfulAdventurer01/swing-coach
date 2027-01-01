"""Explicit, optional paid analysis of timestamped stills. Never called by the inbox."""
import base64
from datetime import datetime, timezone
import hashlib
from http.client import HTTPSConnection, HTTPException as ProtocolError
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from . import library, reports
from .video_index import inspect_video

router = APIRouter()
slot = threading.Lock()
MODEL = "gpt-5.4-mini"


def samples(path):
    index = inspect_video(path)
    if index["rotation"]:
        raise ValueError("Use an upright export.")
    times = index["timestamps"]
    indices = []
    for i,t in enumerate(times):
        if not indices or t-times[indices[-1]]>=.245:
            indices.append(i)
    if len(indices)<3 or len(indices)>185:
        raise ValueError("Unsupported frame count.")
    select="+".join(f"eq(n\\,{i})" for i in indices)
    pattern=path.parent/"frame%03d.jpg"
    subprocess.run(["ffmpeg","-v","error","-nostdin","-protocol_whitelist","file",
        "-format_whitelist","mov,matroska,webm,avi,mpegts,mpeg,flv","-i",str(path),
        "-map","0:v:0","-an","-sn","-dn","-vf",f"select={select},scale=512:512:force_original_aspect_ratio=decrease",
        "-fps_mode","passthrough","-frames:v",str(len(indices)),str(pattern)],check=True,timeout=60,capture_output=True)
    frames=[]
    for n,i in enumerate(indices,1):
        data=(path.parent/f"frame{n:03d}.jpg").read_bytes()
        frames.extend([{"type":"input_text","text":f"{times[i]:.3f} seconds"},
                       {"type":"input_image","detail":"low","image_url":"data:image/jpeg;base64,"+base64.b64encode(data).decode()}])
    return frames,index["duration"]


def request_analysis(key,frames):
    prompt=("Review every distinct golf swing visible in these sampled frames in chronological order. "
            "Use the actual timestamps for start_seconds. Give brief evidence-based strengths and improvements "
            "including posture and hips when visible, limitations under uncertain, and one next_step. "
            "Omit unsupported measurements. Do not infer impact, rotation or exact timing between frames. "
            "Use empty arrays for unsupported lists and null for unavailable next_step. If no swing is visible return an empty swings list.")
    schema=reports.Analysis.model_json_schema()
    # The local validator applies bounds after the service checks the output shape.
    for obj in [schema,*schema.get("$defs",{}).values()]:
        for prop in obj.get("properties",{}).values():
            for part in [prop,prop.get("items",{}),*prop.get("anyOf",[])]:
                for constraint in ("minLength","maxLength","minItems","maxItems","minimum","exclusiveMaximum"):
                    part.pop(constraint,None)
    body={"model":MODEL,"store":False,"max_output_tokens":6000,
          "input":[{"role":"user","content":[{"type":"input_text","text":prompt},*frames]}],
          "text":{"format":{"type":"json_schema","name":"swing_review","strict":True,"schema":schema}}}
    conn=HTTPSConnection("api.openai.com",timeout=180)
    try:
        conn.request("POST","/v1/responses",json.dumps(body),
                     {"Authorization":"Bearer "+key,"Content-Type":"application/json"})
        response=conn.getresponse()
        if response.status!=200:
            raise HTTPException(502,f"OpenAI returned HTTP {response.status}. Check API access and billing.")
        result=json.loads(response.read(2*1024*1024))
        if result.get("status")!="completed":
            raise ValueError("Incomplete response.")
        texts=[c["text"] for item in result["output"] for c in item.get("content",[]) if c["type"]=="output_text"]
        return reports.Analysis.model_validate_json("".join(texts))
    finally:
        conn.close()


@router.post("/api/online")
def analyze_online(file:UploadFile,confirm:bool=False):
    key=os.getenv("OPENAI_API_KEY")
    if not key or not confirm:
        raise HTTPException(403,"A configured API key and explicit paid analysis confirmation are required.")
    if not file.size or file.size>library.MAX_VIDEO:
        raise HTTPException(413,"Check the video size.")
    if not slot.acquire(blocking=False):
        raise HTTPException(429,"An online analysis is already running.")
    try:
        digest=hashlib.file_digest(file.file,"sha256").hexdigest()
        old=reports.latest(digest,"online")
        if old:
            return JSONResponse(json.loads(old["payload"]),headers=library.NO_STORE)
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"clip"
            file.file.seek(0)
            with path.open("wb") as out:
                while chunk:=file.file.read(1024**2):
                    out.write(chunk)
            try:
                frames,duration=samples(path)
            except (ValueError,RuntimeError,OSError,subprocess.SubprocessError) as exc:
                raise HTTPException(422,"Could not sample this clip. Use an upright video up to 45 seconds with FFmpeg installed.") from exc
        try:
            analysis=request_analysis(key,frames)
            if any(s.start_seconds>=duration for s in analysis.swings):
                raise ValueError("Invalid swing time.")
            report=reports.Report(schema_version=1,video_name=library.clip_name(file.filename),
                video_sha256=digest,generated_at=datetime.now(timezone.utc).isoformat(),swings=analysis.swings)
            reports.save(report,"online")
        except (ValueError,KeyError,TypeError,AttributeError,ProtocolError,OSError) as exc:
            raise HTTPException(502,"No usable report received. Check API usage before retrying.") from exc
        return JSONResponse(report.model_dump(),headers=library.NO_STORE)
    finally:
        slot.release()
