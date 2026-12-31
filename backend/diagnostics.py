"""Local, non-identifying diagnostics. Does not read frames or send telemetry."""
import hashlib
import importlib.metadata
import importlib.util
import platform
import shutil
import subprocess
import sys

MAX_HASH_BYTES=128*1024*1024

def package_status(name):
    try:
        present=importlib.util.find_spec(name) is not None
    except (ImportError,ValueError,AttributeError):
        present=False
    try:
        version=importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        version=None
    return {"present":present,"version":version}

def model_status(path):
    # Do not leak full host path or model bytes. Digest is a local identifier,
    # not an authenticity assertion.
    result={"present":False,"bytes":None,"sha256":None,"hash_status":"missing"}
    try:
        if not path.is_file():return result
        size=path.stat().st_size
        result.update(present=True,bytes=size,hash_status="unread")
        if size>MAX_HASH_BYTES:
            result["hash_status"]="size_limit"
            return result
        sha=hashlib.sha256();read=0
        with path.open("rb") as f:
            while chunk:=f.read(1024*1024):
                read+=len(chunk)
                if read>MAX_HASH_BYTES:
                    result["hash_status"]="size_limit"
                    return result
                sha.update(chunk)
        if read!=size:
            result["hash_status"]="changed"
            return result
        result.update(sha256=sha.hexdigest(),hash_status="computed")
    except OSError:
        result["hash_status"]="unreadable"
    return result

def executable_status(tool):
    path=shutil.which(tool)
    if not path:return {"present":False,"version":None,"responds":False}
    try:
        result=subprocess.run([path,"-version"],capture_output=True,text=True,timeout=3,check=True)
        first=result.stdout.splitlines()[0][:160] if result.stdout else None
        return {"present":True,"version":first,"responds":bool(first)}
    except (OSError,subprocess.SubprocessError):
        return {"present":True,"version":None,"responds":False}

def collect(model,version):
    packages={k:package_status(k) for k in ("fastapi","uvicorn","mediapipe","av","numpy")}
    m=model_status(model)
    all_present=m["present"] and all(packages[k]["present"] for k in ("mediapipe","av","numpy"))
    return {"schema":1,"version":version,"server":{"system":platform.system(),"architecture":platform.machine(),
             "python":platform.python_version(),"local_only":True},
            "pose":{"setup":"files_present_unverified" if all_present else "missing_dependencies_or_model",
                    "runtime_verified":False,"model":m},
            "packages":packages,
            "media":{"ffprobe":executable_status("ffprobe"),"ffmpeg":executable_status("ffmpeg")},
            "limits":{"analysis_max_bytes":150*1024*1024,"analysis_max_seconds":45,"max_decoded_frames":18000},
            "notes":["Package presence and model digest do not verify inference or model authenticity.",
                     "No camera, clip contents, file paths, device identifiers or network addresses are included."]}
