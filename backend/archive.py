"""Bounded, local-only archive. Immutable JSON records, never video bytes.

The server validates the envelope and its bounded structural contract. The web
client also validates full session/profile semantics before restoring a record.
A backup import is a merge, not a database replacement.
"""
import json
import math
import os
import re
import sqlite3
import time
from contextlib import closing, contextmanager
from datetime import datetime, date as calendar_date
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

SCHEMA=2
MAX_RECORDS=500
MAX_TOTAL=60*1024*1024
MAX_BACKUP=64*1024*1024
LIMITS={"review":256*1024,"session":32*1024*1024,"workspace":8*1024*1024,"practice":64*1024}
ID=re.compile(r"[A-Za-z0-9_-]{1,120}\Z")
DIGEST=re.compile(r"[0-9a-f]{64}\Z")
MODES=("Manual","Automatic","Hybrid")

from .measurement import valid_capture,valid_measurement,VIEW

class ArchiveError(ValueError):pass
class ArchiveConflict(ArchiveError):pass
class ArchiveFull(ArchiveError):pass

def data_dir():
    return Path(os.environ.get("SWING_DATA_DIR") or Path(os.environ.get("LOCALAPPDATA",Path.home()/".local"/"state"))/"SwingCoach")

def require(ok,message):
    if not ok:raise ArchiveError(message)

def obj(x):return isinstance(x,dict)
def string(x,limit=255):return isinstance(x,str) and 0<len(x)<=limit
def number(x,lo,hi):return type(x) in (int,float) and lo<=x<=hi
def date(x):
    if not string(x,64):return False
    try:return datetime.fromisoformat(x.replace("Z","+00:00")).tzinfo is not None
    except ValueError:return False

def canonical(x):
    try:return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode("utf-8")
    except (TypeError,ValueError,UnicodeError,RecursionError,OverflowError) as e:raise ArchiveError("Invalid JSON values.") from e

def check_tree(x,depth=0):
    require(depth<=32,"Archive JSON is nested too deeply.")
    if isinstance(x,dict):
        require(all(isinstance(k,str) and len(k)<=256 and k not in ("__proto__","prototype","constructor") for k in x),"Invalid JSON keys.")
        for v in x.values():check_tree(v,depth+1)
    elif isinstance(x,list):
        for v in x:check_tree(v,depth+1)
    elif isinstance(x,float):require(math.isfinite(x),"Nonfinite number.")
    elif isinstance(x,str):require(len(x)<=16384,"Archive field is too long.")
    elif isinstance(x,int):require(abs(x)<=9007199254740991,"Integer outside supported range.")
    else:require(x is None,"Unsupported JSON value.")

def profile(p):
    return obj(p) and all(string(p.get(k),100) for k in ("club","shot","view","handed")) and type(p.get("enabled")) is bool
def fingerprint(f):return f is None or obj(f) and f.get("algorithm")=="sampled-sha256-v1" and isinstance(f.get("digest"),str) and DIGEST.fullmatch(f["digest"])
def identifier(x):return isinstance(x,str) and ID.fullmatch(x) is not None
def optional_text(x,limit):return isinstance(x,str) and len(x)<=limit
def valid_day(x):
    if not isinstance(x,str) or len(x)!=10:return False
    try:return calendar_date.fromisoformat(x).isoformat()==x
    except ValueError:return False

def validate_practice(p,i):
    fields={"schema","practiceId","parentId","title","day","golfer","club","shot","view","handed","goal","correction","expected","result","notes","tags","camera","status","reviewIds","baselineId","favorite"}
    require(set(p)==fields and type(p["schema"]) is int and p["schema"]==1 and identifier(p["practiceId"]),"Invalid practice revision.")
    parent=p["parentId"]
    require((parent is None and p["practiceId"]==i) or (identifier(parent) and parent!=i and p["practiceId"]!=i),"Invalid practice revision parent.")
    require(string(p["title"],120) and p["title"].strip() and valid_day(p["day"]) and optional_text(p["golfer"],100) and all(string(p[k],100) for k in ("club","shot")) and p["view"] in ("Face-on","Down the line") and p["handed"] in ("Right","Left"),"Invalid practice context.")
    require(all(optional_text(p[k],1000) for k in ("goal","correction","expected","result","notes")) and p["status"] in ("planned","active","completed") and type(p["favorite"]) is bool,"Invalid practice notes or status.")
    tags=p["tags"]; refs=p["reviewIds"]
    require(isinstance(tags,list) and len(tags)<=12 and all(string(t,40) and t.strip()==t for t in tags) and len({t.casefold() for t in tags})==len(tags),"Invalid practice tags.")
    require(isinstance(refs,list) and len(refs)<=100 and all(identifier(r) for r in refs) and len(set(refs))==len(refs) and (p["baselineId"] is None or p["baselineId"] in refs),"Invalid practice review links.")
    c=p["camera"]
    require(obj(c) and set(c)=={"label","heightCm","distanceCm","fps","notes"} and optional_text(c["label"],100) and optional_text(c["notes"],500) and all(c[k] is None or number(c[k],1,10000 if k=="distanceCm" else 1000) for k in ("heightCm","distanceCm","fps")),"Invalid camera setup.")
    return p

def check_practice_lineage(db):
    rows={r["id"]:json.loads(r["record"])["payload"] for r in db.execute("SELECT id,record FROM records WHERE kind='practice'")}
    # A revision must reach its declared root. Imports may arrive in any order.
    # Distinct sibling revisions are preserved as branches rather than overwritten.
    for i,p in rows.items():
        root=p["practiceId"]; seen=set()
        while p["parentId"] is not None:
            require(i not in seen,"Practice revision cycle.")
            seen.add(i);i=p["parentId"]
            require(i in rows,"Practice revision parent is missing. Import the complete practice history.")
            p=rows[i]
            require(p["practiceId"]==root,"Practice revisions cannot cross practice sets.")
        require(i==root,"Invalid practice revision root.")

def validate_record(r):
    require(obj(r) and set(r)=={"kind","id","created","payload"},"Invalid archive record envelope.")
    k,i,c,p=r["kind"],r["id"],r["created"],r["payload"]
    require(isinstance(k,str) and k in LIMITS and isinstance(i,str) and ID.fullmatch(i) and date(c) and obj(p),"Invalid archive record identity.")
    check_tree(p)
    raw=canonical(r)
    require(len(canonical(p))<=LIMITS[k] and len(raw)<=LIMITS[k]+1024,"Archive record exceeds its size limit.")
    if k=="review":
        require(p.get("id")==i and p.get("created")==c and string(p.get("videoName"),512) and profile(p.get("profile")) and number(p.get("aspect"),.05,20) and p.get("mode") in MODES,"Invalid review metadata.")
        require(p.get("evidencePolicy") in (None,"frame-matched-v1","frame-matched-v2"),"Unsupported review evidence policy.")
        if "clipIdentity" in p:
            clip=p["clipIdentity"]
            require(obj(clip) and number(clip.get("size"),1,9007199254740991) and fingerprint(clip.get("fingerprint")),"Invalid review clip identity.")
        if "capture" in p:require(valid_capture(p["capture"],p["aspect"]),"Invalid review camera metadata.")
        snaps=p.get("snapshots")
        require(isinstance(snaps,list) and 0<len(snaps)<=10,"Invalid review checkpoints.")
        for s in snaps:
            require(obj(s) and string(s.get("phase"),100) and number(s.get("t"),0,86400) and s.get("position") in (None,*["P"+str(a) for a in range(1,11)]) and isinstance(s.get("feedback"),list) and len(s["feedback"])<=64,"Invalid review checkpoint.")
            for f in s["feedback"]:
                require(obj(f) and f.get("state") in ("good","warn","bad","unknown","info") and all(isinstance(f.get(a),str) and len(f[a])<=4096 for a in ("id","name","value","target","reason","action")) and (f.get("confidence") is None or number(f.get("confidence"),0,1)),"Invalid review feedback.")
                if "measurement" in f:require(valid_measurement(f),"Invalid numeric measurement or display value.")
        name,context=p["videoName"],p["profile"]
    elif k=="session":
        v=p.get("video")
        require(type(p.get("schema")) is int and p["schema"] in range(1,7) and obj(v) and string(v.get("name"),512) and number(v.get("size"),1,9007199254740991) and number(v.get("fps"),1,1000) and fingerprint(v.get("fingerprint")) and profile(p.get("profile")),"Invalid session metadata.")
        require(p["schema"]>=3 and number(v.get("duration"),.000001,86400),"Archive requires session schema 3–6 with duration.")
        for key in ("manual","drawings","marks"):
            require(obj(p.get(key)),"Invalid session "+key+".")
        require(isinstance(p.get("frames"),list),"Invalid session frames.")
        name,context=v["name"],p["profile"]
    elif k=="practice":
        validate_practice(p,i)
        name,context=p["title"],p
    else:
        require(type(p.get("schema")) is int and p["schema"]==1 and set(p)=={"schema","focus","references"} and (p["focus"] is None or obj(p["focus"])) and obj(p["references"]) and p["references"].get("schema") in (1,2) and obj(p["references"].get("profiles")),"Invalid practice workspace.")
        name,context="Practice focus and references",{}
    return raw,name,context.get("club",""),context.get("shot","")

class Archive:
    def __init__(self,path):self.path=Path(path)
    @contextmanager
    def connect(self):
        self.path.parent.mkdir(parents=True,exist_ok=True)
        with closing(sqlite3.connect(self.path,timeout=8,isolation_level=None)) as db:
            db.row_factory=sqlite3.Row
            db.execute("PRAGMA busy_timeout=8000")
            db.execute("BEGIN IMMEDIATE")
            try:
                version=db.execute("PRAGMA user_version").fetchone()[0]
                if version==0:
                    # Do not silently convert a different database.
                    require(not db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchone(),"Unknown archive database schema.")
                    db.execute("CREATE TABLE records(kind TEXT NOT NULL,id TEXT NOT NULL,created TEXT NOT NULL,name TEXT NOT NULL,club TEXT NOT NULL,shot TEXT NOT NULL,bytes INTEGER NOT NULL,record BLOB NOT NULL,PRIMARY KEY(kind,id))")
                    db.execute("CREATE INDEX chronological ON records(created DESC,kind,id)")
                    db.execute(f"PRAGMA user_version={SCHEMA}")
                elif version==1:
                    # Same physical table, new record kind and portable backup contract.
                    db.execute(f"PRAGMA user_version={SCHEMA}")
                else:require(version==SCHEMA,"Archive schema is newer or unsupported; use a compatible application.")
                db.execute(VIEW)
                db.execute("COMMIT")
            except BaseException:
                db.execute("ROLLBACK");raise
            # Opening several first-use connections can race on the one-time
            # rollback-journal -> WAL switch. Retry only this mode-setting step,
            # never replay a record transaction. Already-WAL databases need no
            # mode change, so normal reads/writes avoid this exclusive lock.
            deadline=time.monotonic()+8
            while True:
                try:
                    if db.execute("PRAGMA journal_mode").fetchone()[0].lower()!="wal":
                        mode=db.execute("PRAGMA journal_mode=WAL").fetchone()[0]
                        if mode.lower()!="wal":raise sqlite3.OperationalError("archive journal mode unavailable")
                    break
                except sqlite3.OperationalError as e:
                    if not any(word in str(e).lower() for word in ("locked","busy")) or time.monotonic()>=deadline:raise
                    time.sleep(.025)
            yield db
    def merge(self,records):
        require(isinstance(records,list) and len(records)<=MAX_RECORDS,"Too many archive records.")
        pending=[(r,*validate_record(r)) for r in records]
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                count,total=db.execute("SELECT COUNT(*),COALESCE(SUM(bytes),0) FROM records").fetchone()
                added=0;duplicates=0
                for r,raw,name,club,shot in pending:
                    old=db.execute("SELECT record FROM records WHERE kind=? AND id=?",(r["kind"],r["id"])).fetchone()
                    if old:
                        if old[0]!=raw:raise ArchiveConflict("A record ID already exists with different content. Nothing was imported.")
                        duplicates+=1;continue
                    count+=1;total+=len(raw)
                    if count>MAX_RECORDS or total>MAX_TOTAL:raise ArchiveFull("Local archive limit reached. Export a backup and remove unwanted records before retrying.")
                    db.execute("INSERT INTO records VALUES(?,?,?,?,?,?,?,?)",(r["kind"],r["id"],r["created"],name,club,shot,len(raw),raw))
                    added+=1
                if any(r["kind"]=="practice" for r,*_ in pending):check_practice_lineage(db)
                db.execute("COMMIT")
                return {"added":added,"duplicates":duplicates}
            except BaseException:db.execute("ROLLBACK");raise
    def list(self):
        with self.connect() as db:
            rows=db.execute("SELECT kind,id,created,name,club,shot,bytes FROM records ORDER BY created DESC,kind,id").fetchall()
            return {"schema":SCHEMA,"records":[dict(x) for x in rows],"bytes":sum(x["bytes"] for x in rows),"max_bytes":MAX_TOTAL,"max_records":MAX_RECORDS}
    def get(self,kind,id):
        with self.connect() as db:
            row=db.execute("SELECT record FROM records WHERE kind=? AND id=?",(kind,id)).fetchone()
            return json.loads(row[0]) if row else None
    def reviews(self,full=False):
        with self.connect() as db:
            # The archive has a hard aggregate record/byte cap; the longer view is opt-in.
            return [json.loads(x[0]) for x in db.execute("SELECT record FROM records WHERE kind='review' ORDER BY created DESC,id LIMIT ?",(MAX_RECORDS if full else 50,))]
    def practices(self):
        with self.connect() as db:
            return [json.loads(x[0]) for x in db.execute("SELECT record FROM records WHERE kind='practice' ORDER BY created DESC,id")]
    def delete(self,kind,id):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                if kind=="practice":
                    for row in db.execute("SELECT record FROM records WHERE kind='practice'"):
                        if json.loads(row[0])["payload"]["parentId"]==id:
                            raise ArchiveConflict("Cannot delete a practice revision with children. Delete later revisions first.")
                removed=db.execute("DELETE FROM records WHERE kind=? AND id=?",(kind,id)).rowcount>0
                db.execute("COMMIT");return removed
            except BaseException:db.execute("ROLLBACK");raise
    def search(self,options):
        from .history_search import run_search
        require(obj(options) and set(options)=={"query","scope","phrase","aliases","kind"},"Invalid search options.")
        require(string(options["query"],160) and options["scope"] in ("all","notes","coaching") and
                options["kind"] in ("all",*LIMITS) and type(options["phrase"]) is bool and
                type(options["aliases"]) is bool,"Invalid search filter.")
        try:
            with self.connect() as db:
                return run_search(db,**options)
        except ValueError as e:
            raise ArchiveError("Use 1 to 16 words in the search.") from e
    def focuses(self):
        with self.connect() as db:
            rows=db.execute("SELECT id,created,record FROM records WHERE kind='workspace' ORDER BY created DESC,id")
            return [{"id":r["id"],"created":r["created"],"focus":f} for r in rows
                    if (f:=json.loads(r["record"])["payload"].get("focus"))]
    def backup(self):
        with self.connect() as db:
            require(db.execute("PRAGMA quick_check(1)").fetchone()[0]=="ok","Archive integrity check failed. Keep existing backups; do not overwrite them.")
            return {"schema":SCHEMA,"records":[json.loads(x[0]) for x in db.execute("SELECT record FROM records ORDER BY kind,id")]}
    def restore(self,value):
        require(obj(value) and set(value)=={"schema","records"} and type(value["schema"]) is int and value["schema"] in (1,SCHEMA),"Unsupported archive backup schema.")
        if value["schema"]==1:
            require(isinstance(value["records"],list) and all(obj(r) and r.get("kind") in ("review","session","workspace") for r in value["records"]),"Legacy backups cannot contain practice revisions.")
        return self.merge(value["records"])

router=APIRouter(prefix="/api/archive")
def store():return Archive(data_dir()/"archive.sqlite3")
def call(f,*args):
    try:return f(*args)
    except ArchiveConflict as e:raise HTTPException(409,str(e)) from e
    except ArchiveFull as e:raise HTTPException(507,str(e)) from e
    except ArchiveError as e:raise HTTPException(422,str(e)) from e
    except (sqlite3.Error,OSError) as e:raise HTTPException(503,"Local archive is unavailable. Check data-folder permissions and free space.") from e

async def body(request,limit):
    if request.headers.get("content-type","").split(";")[0].strip().lower()!="application/json":raise HTTPException(415,"Send application/json.")
    blocks=[];size=0
    async for chunk in request.stream():
        size+=len(chunk)
        if size>limit:raise HTTPException(413,"Archive request exceeds its size limit.")
        blocks.append(chunk)
    try:
        def unique(pairs):
            result={}
            for k,v in pairs:
                if k in result:raise ValueError("duplicate JSON key")
                result[k]=v
            return result
        return json.loads(b"".join(blocks),object_pairs_hook=unique,parse_constant=lambda _: (_ for _ in ()).throw(ValueError("nonfinite")))
    except (ValueError,RecursionError,UnicodeError) as e:raise HTTPException(422,"Invalid archive JSON.") from e

@router.get("")
def archive_list():return call(store().list)
@router.get("/reviews")
def recent_reviews(full:bool=False):return call(store().reviews,full)
@router.get("/practices")
def practices():return call(store().practices)
@router.post("/search")
async def search(request:Request):
    return await run_in_threadpool(call,store().search,await body(request,4096))
@router.get("/focuses")
def focuses():return call(store().focuses)
@router.get("/backup")
def backup():return call(store().backup)
@router.post("/backup")
async def restore(request:Request):
    value=await body(request,MAX_BACKUP)
    return await run_in_threadpool(call,store().restore,value)
@router.post("/records")
async def save(request:Request):
    value=await body(request,32*1024*1024+1024)
    return await run_in_threadpool(call,store().merge,[value])
@router.get("/records/{kind}/{id}")
def read(kind:str,id:str):
    value=call(store().get,kind,id)
    if value is None:raise HTTPException(404,"Archive record not found.")
    return value
@router.delete("/records/{kind}/{id}")
def delete(kind:str,id:str):
    if not call(store().delete,kind,id):raise HTTPException(404,"Archive record not found.")
    return {"deleted":True}
