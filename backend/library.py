"""Content-addressed local pose results and explicitly retained originals."""
from contextlib import contextmanager, closing
from functools import lru_cache
import hashlib
import json
import sqlite3
import time
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import Response, JSONResponse
from .archive import data_dir, DIGEST

router = APIRouter(prefix="/api/library")
MAX_VIDEO = 150 * 1024**2
MAX_RESULT = 32 * 1024**2
MAX_LIBRARY = 5 * 1024**3
# Increment when inference, landmark semantics or sampling changes.
ENGINE = "pose-v1"
NO_STORE = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}


def model_path():
    import os
    return Path(os.environ.get("SWING_POSE_MODEL", Path(__file__).resolve().parents[1]/"models"/"pose_landmarker_full.task"))


@lru_cache(maxsize=4)
def model_digest(path, size, modified):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def engine():
    path = model_path()
    try:
        stat = path.stat()
    except FileNotFoundError:
        return ENGINE, None
    return ENGINE, model_digest(path, stat.st_size, stat.st_mtime_ns)


def compatible(row, current):
    version, model = current
    return row["engine"] == version and (model is None or row["model"] == model)


@contextmanager
def database(write=False):
    try:
        directory = data_dir()
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / "library.sqlite3"
        with closing(sqlite3.connect(path, timeout=6)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA auto_vacuum=FULL")
            db.execute("PRAGMA secure_delete=ON")
            db.execute("""CREATE TABLE IF NOT EXISTS clips (
                digest TEXT UNIQUE NOT NULL, name TEXT NOT NULL, updated INTEGER NOT NULL,
                engine TEXT, model TEXT, result BLOB, video BLOB, mime TEXT
            )""")
            with db:
                if write:
                    db.execute("BEGIN IMMEDIATE")
                yield db
    except (sqlite3.Error, OSError) as e:
        raise HTTPException(503, "Local library unavailable. Check free space and data folder permissions.") from e


def clip_name(name):
    return (name or "swing").replace(chr(92), "/").split("/")[-1][:240] or "swing"


def check_space(db, size, replacing=0):
    used = db.execute("SELECT sum(ifnull(length(result),0)+ifnull(length(video),0)) FROM clips").fetchone()[0] or 0
    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='swing_reports'").fetchone():
        used += db.execute("SELECT coalesce(sum(length(payload)),0) FROM swing_reports").fetchone()[0]
    if used + size - replacing > MAX_LIBRARY:
        raise HTTPException(507, "Library limit reached. Remove saved videos or analyses to free space.")


def save_result(digest, name, result, version):
    payload = json.dumps(result, allow_nan=False, separators=(",", ":")).encode()
    if len(payload) > MAX_RESULT:
        raise HTTPException(413, "Analysis exceeds the 32 MiB cache limit.")
    with database(True) as db:
        prior = db.execute("SELECT length(result) FROM clips WHERE digest=?", (digest,)).fetchone()
        check_space(db, len(payload), (prior and prior[0]) or 0)
        db.execute("""INSERT INTO clips(digest,name,updated,engine,model,result) VALUES(?,?,?,?,?,?)
            ON CONFLICT(digest) DO UPDATE SET updated=excluded.updated, engine=excluded.engine,
            model=excluded.model, result=excluded.result""",
            (digest, clip_name(name), int(time.time()), *version, payload))


@router.get("")
def inventory():
    current = engine()
    with database() as db:
        rows = db.execute("""SELECT digest,name,updated,engine,model,ifnull(length(result),0) AS analysisBytes,
            ifnull(length(video),0) AS videoBytes,mime FROM clips ORDER BY updated DESC, digest""")
        items = [{**dict(r), "current": compatible(r, current)} for r in rows]
        disk = db.execute("PRAGMA page_count").fetchone()[0] * db.execute("PRAGMA page_size").fetchone()[0]
    return JSONResponse({"items": items, "diskBytes": disk, "limit": MAX_LIBRARY, "engine": current[0]}, headers=NO_STORE)


@router.get("/{digest}/analysis")
def cached(digest: str):
    with database() as db:
        row = db.execute("SELECT engine,model,result FROM clips WHERE digest=?", (digest,)).fetchone()
    if not row or not row["result"]:
        return Response(status_code=204, headers=NO_STORE)
    if not compatible(row, engine()):
        raise HTTPException(409, "Stored analysis uses a different engine or model. Reanalyze to update it.")
    return Response(row["result"], media_type="application/json", headers=NO_STORE)


@router.post("/{digest}/video")
def retain(digest: str, file: UploadFile):
    if not DIGEST.fullmatch(digest) or not file.size or file.size > MAX_VIDEO:
        raise HTTPException(400, "Invalid video identity or size.")
    checksum = hashlib.sha256()
    mime = file.content_type if file.content_type in ("video/mp4","video/webm","video/quicktime","video/ogg") else ""
    with database(True) as db:
        row = db.execute("SELECT video IS NOT NULL FROM clips WHERE digest=?", (digest,)).fetchone()
        if row and row[0]:
            return {"saved": True}
        check_space(db, file.size)
        db.execute("""INSERT INTO clips(digest,name,updated,video,mime) VALUES(?,?,?,zeroblob(?),?)
            ON CONFLICT(digest) DO UPDATE SET name=excluded.name,updated=excluded.updated,
            video=excluded.video,mime=excluded.mime""",
            (digest, clip_name(file.filename), int(time.time()), file.size, mime))
        key = db.execute("SELECT rowid FROM clips WHERE digest=?", (digest,)).fetchone()[0]
        with db.blobopen("clips", "video", key) as blob:
            while chunk := file.file.read(1024**2):
                checksum.update(chunk)
                blob.write(chunk)
        if checksum.hexdigest() != digest:
            raise HTTPException(400, "File contents do not match the requested video.")
    return {"saved": True}


@router.get("/{digest}/video")
def original(digest: str):
    with database() as db:
        row = db.execute("SELECT video FROM clips WHERE digest=?", (digest,)).fetchone()
    if not row or not row[0]:
        raise HTTPException(404, "Original is no longer in the library.")
    return Response(row[0], media_type="application/octet-stream",
                    headers={**NO_STORE, "Content-Disposition": "attachment"})


@router.delete("/{digest}/{part}")
def remove(digest: str, part: Literal["analysis", "video", "both"]):
    with database(True) as db:
        if part in ("analysis", "both"):
            db.execute("UPDATE clips SET result=NULL,engine=NULL,model=NULL WHERE digest=?", (digest,))
        if part in ("video", "both"):
            db.execute("UPDATE clips SET video=NULL,mime=NULL WHERE digest=?", (digest,))
        db.execute("DELETE FROM clips WHERE digest=? AND result IS NULL AND video IS NULL", (digest,))
    return Response(status_code=204)
