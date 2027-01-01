"""Local API. Decode from temporary files. Original retention requires explicit opt-in."""
import hashlib
from . import library
from . import reports
from . import online
from .coach_chat import router as coach_router
import importlib.util
import json
import os
from pathlib import Path
import tempfile
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from uuid import UUID, uuid4
from fastapi.staticfiles import StaticFiles
from fastapi.responses import Response
from .archive import router as archive_router
from .recording import recording_available,finalize_recording
from .local_boundary import LocalBoundary
from starlette.concurrency import run_in_threadpool
from .video_index import ffprobe_available, inspect_video
from .analysis_jobs import JobRegistry, JobConflict, JobBusy, AnalysisCancelled
from .pose_pipeline import PresentationSampler, SubjectGuard
from .diagnostics import collect
from .club_capture import capture_available, capture_frames
from .checkpoint_capture import capture_checkpoints
import threading

ROOT=Path(__file__).resolve().parents[1]
MODEL=library.model_path()
MAX_BYTES=library.MAX_VIDEO
VERSION="0.6.0"
app=FastAPI(lifespan=reports.lifespan,title="Swing Coach local API",version=VERSION)
app.add_middleware(LocalBoundary,max_body_bytes=MAX_BYTES+1024*1024)
app.include_router(archive_router)
app.include_router(library.router)
app.include_router(coach_router)
app.include_router(reports.router)
app.include_router(online.router)
JOBS=JobRegistry()
CAPTURE_LOCK=threading.BoundedSemaphore(1)
RECORDING_LOCK=threading.BoundedSemaphore(1)

def missing_pose_packages():
    return [name for name in ('mediapipe', 'av', 'numpy') if importlib.util.find_spec(name) is None]

def available():
    return MODEL.is_file() and not missing_pose_packages()

@app.get("/api/status")
def status():
    missing = missing_pose_packages()
    model = MODEL.is_file()
    return {"app_id":"swing-coach-local","version":VERSION,"pose_ready":model and not missing,
            "model_present":model,"missing_pose_packages":missing,"local_only":True,"frame_index_ready":ffprobe_available(),"club_capture_ready":capture_available(),"recording_finalize_ready":recording_available()}

@app.get("/api/diagnostics")
async def diagnostics():
    return await run_in_threadpool(collect,MODEL,VERSION)

@app.get("/api/analysis-jobs/{job_id}")
def analysis_progress(job_id:UUID):
    job=JOBS.get(job_id)
    if job is None:raise HTTPException(404,"Analysis job not found or expired.")
    return job.snapshot()

@app.post("/api/analysis-jobs/{job_id}/cancel")
def cancel_analysis(job_id:UUID):
    return JOBS.cancel(job_id)

def analyze(path,job=None):
    import av
    import numpy as np
    import mediapipe as mp
    from mediapipe.tasks import python
    from mediapipe.tasks.python import vision
    options=vision.PoseLandmarkerOptions(base_options=python.BaseOptions(model_asset_path=str(MODEL)),running_mode=vision.RunningMode.VIDEO,num_poses=2,min_pose_detection_confidence=.5,min_tracking_confidence=.5)
    frames=[]
    guard=SubjectGuard()
    if job:job.checkpoint()
    with av.open(str(path)) as container, vision.PoseLandmarker.create_from_options(options) as landmarker:
        stream=container.streams.video[0]
        if container.duration is not None and container.duration/1_000_000>45.001:
            raise ValueError("Trim the swing clip to 45 seconds or less before analysis.")
        fps=float(stream.average_rate or 30)
        origin=float(container.start_time)/1_000_000 if container.start_time is not None else None
        sampler=PresentationSampler(fps,origin)
        rotation=stream.metadata.get("rotate")
        width,height=stream.width,stream.height
        for frame in container.decode(video=0):
            if job:job.checkpoint()
            chosen=sampler.consider(frame.time)
            if job:job.update(decoded=sampler.decoded,sampled=len(frames),clip_seconds=sampler.clip_time)
            if chosen is None:continue
            t,ms=chosen
            rgb=np.ascontiguousarray(frame.to_ndarray(format="rgb24"))
            result=landmarker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB,data=rgb),ms)
            if job:job.checkpoint()
            joints=guard.observe(result.pose_landmarks or [],t,width/height)
            frames.append({"t":t,"pose":joints})
    if not frames:raise ValueError("No decodable video frames.")
    if job:job.update(decoded=sampler.decoded,sampled=len(frames),clip_seconds=sampler.clip_time)
    warning="Pose positions are screen-space estimates. Phone rotation metadata may require exporting an upright clip. Club tracking is not included."
    if guard.ambiguous:warning+=" Multiple poses were detected; observations from the ambiguous frame onward were withheld. Crop or refilm one person to reanalyze."
    if guard.identity_uncertain:warning+=" Subject continuity became uncertain ("+str(guard.identity_reason)+"); remaining observations withheld. Refilm a stable single-person clip."
    if not any(f["pose"] for f in frames):warning+=" No usable body landmarks; manual review remains available."
    if sampler.skipped_nonmonotonic:warning+=" Nonmonotonic timestamps were skipped."
    return {"frames":frames,"fps":sampler.fps,"width":width,"height":height,
            "timebase":"approximate" if sampler.approximate else "container-presentation","rotation_metadata":rotation,
            "quality":{"decoded_frames":sampler.decoded,"sampled_frames":len(frames),"skipped_nonmonotonic":sampler.skipped_nonmonotonic,
                       "multi_pose_frames":guard.multi_frames,"identity_uncertain":guard.identity_uncertain,"withheld_frames":guard.withheld_frames,"empty_frames":guard.empty_frames},
            "warning":warning}

@app.post("/api/analyze")
async def analyze_video(file:UploadFile=File(...),job_id:UUID|None=None,keep_original:bool=False):
    job=None
    try:
        if not available():
            raise HTTPException(503,"Pose runtime or model is missing. Install the optional pose dependencies and model (see README). Manual mode remains available.")
        try:job=JOBS.create(job_id or uuid4())
        except JobConflict:raise HTTPException(409,"Analysis job ID already used.")
        except JobBusy:raise HTTPException(429,"Another pose analysis is still running. Wait or cancel it first.")
        job.checkpoint()
        with tempfile.TemporaryDirectory(prefix="swing-coach-") as tmp:
            path=Path(tmp)/"video"
            digest=hashlib.sha256()
            count=0
            with path.open("wb") as out:
                while chunk:=await file.read(1024*1024):
                    job.checkpoint()
                    count+=len(chunk)
                    if count>MAX_BYTES:raise HTTPException(413,"Maximum video size is 150 MB.")
                    digest.update(chunk)
                    out.write(chunk)
                    job.update(uploaded_bytes=count)
            if not count:raise HTTPException(400,"Empty video.")
            job.checkpoint()
            job.update(state="running")
            try:result=await run_in_threadpool(analyze,path,job)
            except AnalysisCancelled:raise
            except (ValueError,IndexError) as error:raise HTTPException(422,str(error)) from error
            except Exception as error:raise HTTPException(422,"Could not decode or analyze this video. Try an upright MP4 clip.") from error
            if job.finish("complete")=="cancelled":raise AnalysisCancelled()
            result=dict(result)
            try:
                version=await run_in_threadpool(library.engine)
                await run_in_threadpool(library.save_result,digest.hexdigest(),file.filename,result,version)
                result["cached"]=True
            except (HTTPException,OSError,ValueError) as exc:
                result["cached"]=False
                result["cache_error"]=exc.detail if isinstance(exc,HTTPException) else "Could not save analysis locally."
            if keep_original:
                try:
                    await file.seek(0)
                    await run_in_threadpool(library.retain,digest.hexdigest(),file)
                    result["original_saved"]=True
                except (HTTPException,OSError) as exc:
                    result["original_saved"]=False
                    result["original_error"]=exc.detail if isinstance(exc,HTTPException) else "Could not store original."
            return result
    except AnalysisCancelled as error:
        if job:job.finish("cancelled")
        raise HTTPException(409,"Analysis cancelled; existing results were not replaced.") from error
    finally:
        if job:job.finish("failed")
        await file.close()


@app.post("/api/video-index")
async def video_index(file:UploadFile=File(...)):
    """Optional local decoded timestamps, without any pose model."""
    try:
        if not ffprobe_available():
            raise HTTPException(503,"Install local FFmpeg/ffprobe or use approximate frame stepping.")
        with tempfile.TemporaryDirectory(prefix="swing-index-") as tmp:
            path=Path(tmp)/"clip"
            count=0
            with path.open("wb") as out:
                while chunk:=await file.read(1024*1024):
                    count+=len(chunk)
                    if count>MAX_BYTES:
                        raise HTTPException(413,"Maximum video size is 150 MB.")
                    out.write(chunk)
            if not count:
                raise HTTPException(400,"Empty video.")
            try:
                return await run_in_threadpool(inspect_video,path)
            except ValueError as error:
                raise HTTPException(422,str(error)) from error
    finally:
        await file.close()

from .movie import render_movie

@app.post("/api/annotated-movie")
async def annotated_movie(file:UploadFile=File(...),overlay:UploadFile=File(...)):
    acquired=False
    try:
        if not capture_available():raise HTTPException(503,"Install FFmpeg and ffprobe for movie export.")
        raw=await overlay.read(950001)
        if len(raw)>950000:raise HTTPException(413,"Too many overlays. Hide a layer or shorten the clip.")
        try:plan=json.loads(raw)
        except (ValueError,RecursionError):raise HTTPException(422,"Invalid movie overlay.")
        acquired=CAPTURE_LOCK.acquire(blocking=False)
        if not acquired:raise HTTPException(429,"Another local export or capture is running.")
        with tempfile.TemporaryDirectory(prefix="swing-movie-") as tmp:
            path=Path(tmp)/"clip"
            with path.open("wb") as out:
                while chunk:=await file.read(1024*1024):
                    if out.tell()+len(chunk)>MAX_BYTES:raise HTTPException(413,"Maximum video size is 150 MB.")
                    out.write(chunk)
            if not path.stat().st_size:raise HTTPException(400,"Empty video.")
            try:movie=await run_in_threadpool(render_movie,path,plan)
            except ValueError as e:raise HTTPException(422,str(e)) from e
            return Response(movie,media_type="video/mp4",headers={"Cache-Control":"no-store"})
    finally:
        if acquired:CAPTURE_LOCK.release()
        await file.close()
        await overlay.close()

@app.post("/api/checkpoint-capture")
async def checkpoint_capture(file:UploadFile=File(...),timestamps:str=Form(...)):
    acquired=False
    try:
        if not capture_available():raise HTTPException(503,"Local FFmpeg and ffprobe are required for checkpoint exports.")
        if len(timestamps)>512:raise HTTPException(422,"Too many checkpoint timestamps.")
        try:
            times=json.loads(timestamps)
            if not isinstance(times,list) or not 1<=len(times)<=10:raise ValueError()
            # Full validation, including finite values/duration, follows independent indexing.
            if any(type(t) not in (int,float) or not 0<=t<=45.001 for t in times):raise ValueError()
            if any(b<=a for a,b in zip(times,times[1:])):raise ValueError()
        except (ValueError,TypeError):raise HTTPException(422,"Invalid checkpoint timestamp list.")
        acquired=CAPTURE_LOCK.acquire(blocking=False)
        if not acquired:raise HTTPException(429,"A local frame capture is already running.")
        with tempfile.TemporaryDirectory(prefix="swing-checkpoints-") as tmp:
            path=Path(tmp)/"clip"
            count=0
            with path.open("wb") as out:
                while chunk:=await file.read(1024*1024):
                    count+=len(chunk)
                    if count>MAX_BYTES:raise HTTPException(413,"Maximum video size is 150 MB.")
                    out.write(chunk)
            if not count:raise HTTPException(400,"Empty video.")
            try:return await run_in_threadpool(capture_checkpoints,path,times)
            except ValueError as error:raise HTTPException(422,str(error)) from error
    finally:
        if acquired:CAPTURE_LOCK.release()
        await file.close()

@app.post("/api/club-capture")
async def club_capture(file:UploadFile=File(...),t:float=0,radius:float=.25):
    """Return a bounded sequence of independently index-matched grayscale frames."""
    acquired=False
    try:
        if not capture_available():raise HTTPException(503,"Local FFmpeg and ffprobe are required for verified capture.")
        acquired=CAPTURE_LOCK.acquire(blocking=False)
        if not acquired:raise HTTPException(429,"A local frame capture is already running.")
        with tempfile.TemporaryDirectory(prefix="swing-club-") as tmp:
            path=Path(tmp)/"clip"
            count=0
            with path.open("wb") as out:
                while chunk:=await file.read(1024*1024):
                    count+=len(chunk)
                    if count>MAX_BYTES:raise HTTPException(413,"Maximum video size is 150 MB.")
                    out.write(chunk)
            if not count:raise HTTPException(400,"Empty video.")
            try:return await run_in_threadpool(capture_frames,path,t,radius)
            except ValueError as error:raise HTTPException(422,str(error)) from error
    finally:
        if acquired:CAPTURE_LOCK.release()
        await file.close()

@app.post("/api/recording-finalize")
async def recording_finalize(file:UploadFile=File(...)):
    """Remux user-selected camera recording locally; no persistent media storage."""
    acquired=False
    try:
        if not recording_available():raise HTTPException(503,"Local FFmpeg and ffprobe are required to finalize the recording.")
        acquired=RECORDING_LOCK.acquire(blocking=False)
        if not acquired:raise HTTPException(429,"A recording is already being finalized.")
        with tempfile.TemporaryDirectory(prefix="swing-recording-") as tmp:
            path=Path(tmp)/"recording";count=0
            with path.open("wb") as out:
                while chunk:=await file.read(1024*1024):
                    count+=len(chunk)
                    if count>MAX_BYTES:raise HTTPException(413,"Maximum video size is 150 MB.")
                    out.write(chunk)
            if not count:raise HTTPException(400,"Empty recording.")
            try:
                output,media,index=await run_in_threadpool(finalize_recording,path,tmp)
                content=await run_in_threadpool(output.read_bytes)
                return Response(content=content,media_type=media,headers={"Cache-Control":"no-store","X-Swing-Duration":str(index["duration"])})
            except ValueError as error:raise HTTPException(422,str(error)) from error
    finally:
        if acquired:RECORDING_LOCK.release()
        await file.close()

DIST=ROOT/"frontend"/"dist"
if DIST.is_dir():
    app.mount("/",StaticFiles(directory=DIST,html=True),name="web")
