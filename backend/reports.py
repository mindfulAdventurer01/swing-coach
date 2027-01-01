"""Local inbox for versioned, validated swing reports. No network calls."""
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import tempfile
import threading
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError

from . import library

router = APIRouter(prefix="/api/reports")
MAX_BYTES = 512 * 1024
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)]
Notes = Annotated[list[Text], Field(max_length=4)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Measurement(Strict):
    label: Short
    value: float
    unit: Short
    detail: Short


class Swing(Strict):
    start_seconds: float = Field(ge=0, lt=45)
    strengths: Notes
    improvements: Notes
    uncertain: Notes
    next_step: Text | None
    measurements: list[Measurement] = Field(max_length=12)


class Analysis(Strict):
    swings: list[Swing] = Field(min_length=1, max_length=30)


class Report(Analysis):
    schema_version: Literal[1]
    video_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    video_name: Text
    generated_at: str = Field(max_length=40)


def timestamp(report):
    stamp = datetime.fromisoformat(report.generated_at.replace("Z", "+00:00"))
    if stamp.tzinfo is None:
        raise ValueError("generated_at needs a UTC offset.")
    return stamp.timestamp()


def validate(report):
    stamp = timestamp(report)
    if stamp <= 0 or stamp > datetime.now(timezone.utc).timestamp()+86400:
        raise ValueError("Check generated_at.")
    last = -1
    for swing in report.swings:
        if swing.start_seconds <= last:
            raise ValueError("Swing start times must increase.")
        last = swing.start_seconds
        if not (swing.strengths or swing.improvements or swing.uncertain):
            raise ValueError("Include at least one finding or limitation per swing.")
        if len({m.label.casefold() for m in swing.measurements}) != len(swing.measurements):
            raise ValueError("Measurement labels must be unique within a swing.")
    return report


def unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON field.")
    return obj


def parse(raw):
    if len(raw) > MAX_BYTES:
        raise ValueError("JSON is larger than 512 KiB.")
    value = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique_fields)
    return validate(Report.model_validate(value))


def folder():
    return Path(os.environ.get("SWING_DIRECTORY") or Path(__file__).resolve().parents[1]/"swing_directory")


def setup(db):
    db.execute("""CREATE TABLE IF NOT EXISTS swing_reports (
        id INTEGER PRIMARY KEY, digest TEXT NOT NULL, source TEXT NOT NULL,
        name TEXT NOT NULL, generated REAL NOT NULL, fingerprint TEXT NOT NULL,
        payload BLOB NOT NULL, UNIQUE(digest,source,fingerprint))""")
    db.execute("""CREATE INDEX IF NOT EXISTS report_latest
        ON swing_reports(digest,source,generated DESC,id DESC)""")


def save(report, source="manual"):
    validate(report)
    payload = report.model_dump_json().encode()
    if len(payload)>MAX_BYTES:
        raise ValueError("Report is too large.")
    content = json.dumps(report.model_dump(include={"swings"}),sort_keys=True,allow_nan=False)
    fingerprint = hashlib.sha256(content.encode()).hexdigest()
    with library.database(True) as db:
        setup(db)
        if db.execute("SELECT 1 FROM swing_reports WHERE digest=? AND source=? AND fingerprint=?",
                      (report.video_sha256, source, fingerprint)).fetchone():
            return
        library.check_space(db, len(payload))
        db.execute("""INSERT INTO swing_reports
            (digest,source,name,generated,fingerprint,payload) VALUES (?,?,?,?,?,?)""",
            (report.video_sha256,source,library.clip_name(report.video_name),
             timestamp(report),fingerprint,payload))


def latest(digest, source):
    with library.database() as db:
        setup(db)
        return db.execute("""SELECT payload FROM swing_reports WHERE digest=? AND source=?
            ORDER BY generated DESC,id DESC LIMIT 1""",(digest,source)).fetchone()


_lock = threading.Lock()
_seen = {}
_issues = []


def scan():
    global _seen, _issues
    with _lock:
        directory = folder()
        seen, problems = {}, []
        try:
            directory.mkdir(parents=True,exist_ok=True)
            files = sorted(directory.iterdir())
        except OSError:
            _issues = ["Cannot read swing_directory. Check folder permissions."]
            return
        for path in files:
            if path.suffix.lower() != ".json" or path.name.startswith("."):
                continue
            try:
                if path.is_symlink() or not path.is_file():
                    continue
                stat = path.stat()
                key = (str(library.data_dir()),path)
                signature = (stat.st_mtime_ns,stat.st_size,stat.st_ino)
                if _seen.get(key)!=signature:
                    with path.open("rb") as f:
                        report = parse(f.read(MAX_BYTES+1))
                    save(report)
                seen[key] = signature
            except (ValueError, OSError, RecursionError, OverflowError, HTTPException):
                problems.append(path.name)
        _seen, _issues = seen, problems


@asynccontextmanager
async def lifespan(app):
    await asyncio.to_thread(scan)
    stop = asyncio.Event()
    async def watch():
        while not stop.is_set():
            try:
                await asyncio.wait_for(stop.wait(),timeout=5)
            except asyncio.TimeoutError:
                await asyncio.to_thread(scan)
    worker = asyncio.create_task(watch())
    try:
        yield
    finally:
        stop.set()
        await worker


@router.get("")
def inventory():
    with library.database() as db:
        setup(db)
        rows = db.execute("""SELECT id,digest,source,name,generated AS updated FROM
            (SELECT id,digest,source,name,generated,row_number() OVER
            (PARTITION BY digest,source ORDER BY generated DESC,id DESC) AS rank
            FROM swing_reports) WHERE rank=1 ORDER BY generated DESC,id DESC""")
        items = [dict(row) for row in rows]
    return JSONResponse({"items":items,"issues":_issues[:5],
                         "online":bool(os.getenv("OPENAI_API_KEY"))},headers=library.NO_STORE)


@router.get("/{source}/{digest}")
def read_report(source:Literal["manual","online"],digest:str):
    row = latest(digest,source)
    if not row:
        raise HTTPException(404,"No matching report.")
    return JSONResponse(json.loads(row["payload"]),headers=library.NO_STORE)


@router.post("/import")
def place_report(file: UploadFile):
    try:
        report = parse(file.file.read(MAX_BYTES+1))
        data = report.model_dump_json().encode()
        directory = folder()
        directory.mkdir(parents=True,exist_ok=True)
        target = directory/(hashlib.sha256(data).hexdigest()+".json")
        if not target.exists():
            with tempfile.NamedTemporaryFile(dir=directory,delete=False) as tmp:
                tmp.write(data)
            try:
                os.replace(tmp.name,target)
            finally:
                Path(tmp.name).unlink(missing_ok=True)
        save(report)
    except ValidationError as exc:
        issue=exc.errors(include_input=False)[0]
        field=".".join(str(part) for part in issue["loc"])
        raise HTTPException(422,f"Check {field or 'report'} in the ChatGPT file. {issue['msg']}") from exc
    except (ValueError, RecursionError, OverflowError) as exc:
        raise HTTPException(422,"Invalid swing JSON. Use the prompt from Swing Coach and check the timestamps.") from exc
    except OSError as exc:
        raise HTTPException(503,"Could not write to swing_directory. Check folder permissions.") from exc
    return {"digest":report.video_sha256}
