"""Bounded, in-memory progress for local analysis. No filenames or video content."""
from dataclasses import dataclass, field
import threading
import time
from uuid import UUID

TERMINAL = {"complete", "cancelled", "failed"}
class AnalysisCancelled(Exception):
    pass
class JobConflict(Exception):
    pass
class JobBusy(Exception):
    pass

@dataclass
class AnalysisJob:
    id: str
    created: float
    updated: float
    state: str = "receiving"
    cancellation: threading.Event = field(default_factory=threading.Event)
    uploaded_bytes: int = 0
    decoded: int = 0
    sampled: int = 0
    clip_seconds: float = 0.0
    lock: threading.Lock = field(default_factory=threading.Lock)

    def checkpoint(self):
        if self.cancellation.is_set():
            raise AnalysisCancelled()

    def update(self, *, state=None, uploaded_bytes=None, decoded=None, sampled=None, clip_seconds=None):
        with self.lock:
            if self.state in TERMINAL:
                return
            if state is not None: self.state = state
            if uploaded_bytes is not None: self.uploaded_bytes = max(self.uploaded_bytes, uploaded_bytes)
            if decoded is not None: self.decoded = max(self.decoded, decoded)
            if sampled is not None: self.sampled = max(self.sampled, sampled)
            if clip_seconds is not None: self.clip_seconds = max(self.clip_seconds, clip_seconds)
            self.updated = time.monotonic()

    def request_cancel(self):
        with self.lock:
            if self.state not in TERMINAL:
                self.cancellation.set()
                self.updated = time.monotonic()

    def finish(self, state):
        # The lock makes completion vs cancel atomic, so a cancelled result cannot
        # accidentally be published after a late cancel request.
        if state not in TERMINAL:
            raise ValueError("Invalid terminal state")
        with self.lock:
            if self.state not in TERMINAL:
                self.state = "cancelled" if self.cancellation.is_set() else state
                self.updated = time.monotonic()
            return self.state

    def snapshot(self):
        with self.lock:
            return {"id": self.id, "state": self.state,
                    "cancel_requested": self.cancellation.is_set(),
                    "uploaded_bytes": self.uploaded_bytes, "decoded_frames": self.decoded,
                    "sampled_frames": self.sampled, "clip_seconds": round(self.clip_seconds, 3)}


class JobRegistry:
    def __init__(self, max_active=1, max_records=64, ttl=900):
        self.max_active = max_active
        self.max_records = max_records
        self.ttl = ttl
        self.jobs = {}
        self.pending_cancel = {}
        self.lock = threading.Lock()

    def _prune(self):
        cutoff = time.monotonic() - self.ttl
        self.pending_cancel = {key: t for key,t in self.pending_cancel.items() if t >= cutoff}
        for key, job in list(self.jobs.items()):
            if job.snapshot()["state"] in TERMINAL and job.updated < cutoff: del self.jobs[key]

    def create(self, job_id: UUID):
        key = str(job_id)
        with self.lock:
            self._prune()
            if key in self.jobs: raise JobConflict()
            if sum(j.snapshot()["state"] not in TERMINAL for j in self.jobs.values()) >= self.max_active:
                raise JobBusy()
            if len(self.jobs) >= self.max_records:
                completed = [j for j in self.jobs.values() if j.snapshot()["state"] in TERMINAL]
                if not completed: raise JobBusy()
                del self.jobs[min(completed, key=lambda j: j.updated).id]
            now = time.monotonic()
            job = AnalysisJob(key, now, now)
            self.jobs[key] = job
            if self.pending_cancel.pop(key,None) is not None:job.request_cancel()
            return job

    def get(self, job_id: UUID):
        with self.lock:
            self._prune()
            return self.jobs.get(str(job_id))

    def cancel(self, job_id: UUID):
        """Remember a bounded cancellation even if multipart parsing is unfinished."""
        key=str(job_id)
        with self.lock:
            self._prune()
            job=self.jobs.get(key)
            if job:
                job.request_cancel()
                return job.snapshot()
            if key not in self.pending_cancel and len(self.pending_cancel)>=self.max_records:
                del self.pending_cancel[min(self.pending_cancel,key=self.pending_cancel.get)]
            self.pending_cancel[key]=time.monotonic()
            return {"id":key,"state":"receiving","cancel_requested":True,"uploaded_bytes":0,
                    "decoded_frames":0,"sampled_frames":0,"clip_seconds":0.0}
