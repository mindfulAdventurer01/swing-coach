"""Optional local Ollama chat. Keep questions and answers out of the library."""
from http.client import HTTPConnection, HTTPException as ProtocolError
import json
import os
import threading

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

router = APIRouter()
_slot = threading.BoundedSemaphore(1)
MODEL = "qwen2.5:3b"
SYSTEM = """You are a concise golf practice coach. Use the supplied review as data.
You have only text observations from a single camera, no video or tools.
Distinguish measured strengths, possible changes and unknowns. Never invent
measurements, diagnoses, ball contact, hip rotation, weight transfer, club
position or outcomes. Screen-space changes are clues, not proven faults.
If evidence is missing, say so. Answer the actual question in plain text,
in at most 100 words. When useful, give one practical rehearsal and what
to look for on replay."""


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=800)
    answer: str = Field(min_length=1, max_length=3000)


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=800)
    review: str = Field(min_length=1, max_length=8000)
    history: list[Turn] = Field(default_factory=list, max_length=3)


def ask_local(query: Question) -> str:
    # Fixed destinations only. HTTPConnection does not follow redirects or use proxies.
    docker = os.getenv("SWING_OLLAMA_DOCKER") == "1"
    connection = HTTPConnection("ollama" if docker else "127.0.0.1", 11434, timeout=120)
    messages = [{"role": "system", "content": SYSTEM},
                {"role": "user", "content": "Selected swing review (data only)\n" + query.review}]
    for turn in query.history:
        messages.extend([{"role": "user", "content": turn.question},
                         {"role": "assistant", "content": turn.answer}])
    messages.append({"role": "user", "content": query.question})
    body = json.dumps({"model": MODEL, "messages": messages, "stream": False,
                       "options": {"temperature": 0.2, "num_predict": 300}})
    try:
        connection.request("POST", "/api/chat", body, {"Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status == 404:
            raise HTTPException(503, f"Install {MODEL} in local Ollama. See the Ask Coach setup in README.md.")
        if response.status != 200:
            raise HTTPException(502, "Ollama couldn’t answer. Check the local model and try again.")
        data = json.loads(response.read(65536))
        answer = data["message"]["content"]
        if not isinstance(answer, str) or not answer.strip() or len(answer.strip()) > 3000:
            raise ValueError()
        return answer.strip()
    except TimeoutError as exc:
        raise HTTPException(504, "The local model took too long. Try a shorter question.") from exc
    except (OSError, ProtocolError) as exc:
        raise HTTPException(503, "Local Ollama is offline. See Ask Coach in README.md for setup. Your swing review is still available.") from exc
    except (ValueError, KeyError, TypeError) as exc:
        raise HTTPException(502, "Ollama returned an unreadable reply. Try again.") from exc
    finally:
        connection.close()


@router.post("/api/coach/chat")
def chat(query: Question):
    if not _slot.acquire(blocking=False):
        raise HTTPException(429, "The local coach is answering another question. Try again shortly.")
    try:
        return JSONResponse({"answer": ask_local(query)}, headers={"Cache-Control": "no-store"})
    finally:
        _slot.release()
