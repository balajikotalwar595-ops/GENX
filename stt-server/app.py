"""
Local OpenAI-compatible Speech-to-Text (STT) server for NEXTCIV.
Powered by FastAPI + faster-whisper (CPU, int8, no API key).

Run on localhost only:
  uvicorn app:app --host 127.0.0.1 --port 8001
"""

from __future__ import annotations

import os
import tempfile
import threading
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse, PlainTextResponse
from faster_whisper import WhisperModel

MODEL_NAME = os.getenv("WHISPER_MODEL", "small").strip() or "small"
MAX_AUDIO_BYTES = int(os.getenv("STT_MAX_AUDIO_BYTES", str(5 * 1024 * 1024)))  # 5 MB
MAX_AUDIO_SECONDS = float(os.getenv("STT_MAX_AUDIO_SECONDS", "65"))  # slight grace above 60s UI cap
ALLOWED_LANGUAGES = {"en", "hi", "mr"}
ALLOWED_EXTENSIONS = {".webm", ".wav", ".mp3", ".mpeg", ".mp4", ".m4a", ".ogg", ".oga", ".flac"}
ALLOWED_CONTENT_TYPES = {
    "audio/webm",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/ogg",
    "audio/opus",
    "audio/flac",
    "video/webm",
    "application/octet-stream",
}

app = FastAPI(title="NEXTCIV Local Whisper STT", version="1.0.0")

_model: Optional[WhisperModel] = None
_model_lock = threading.Lock()


def get_model() -> WhisperModel:
    """Lazy-loads the CPU int8 faster-whisper model once per process."""
    global _model
    if _model is None:
        with _model_lock:
            if _model is None:
                _model = WhisperModel(MODEL_NAME, device="cpu", compute_type="int8")
    return _model


@app.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "model": MODEL_NAME,
        "device": "cpu",
        "compute_type": "int8",
        "loaded": _model is not None,
    }


@app.post("/v1/audio/transcriptions")
async def transcribe_audio(
    file: UploadFile = File(...),
    model: Optional[str] = Form(default=None),
    language: Optional[str] = Form(default=None),
    response_format: Optional[str] = Form(default="json"),
):
    del model  # Single configured CPU model loaded from WHISPER_MODEL env var.

    raw_lang = (language or "").strip().lower()
    if raw_lang and raw_lang not in ALLOWED_LANGUAGES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported language '{raw_lang}'. Allowed: en, hi, mr.",
        )

    suffix = Path(file.filename or "audio.webm").suffix.lower() or ".webm"
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio extension '{suffix}'.",
        )

    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type and content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported content type '{content_type}'.",
        )

    data = await file.read(MAX_AUDIO_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Audio file is empty.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio file exceeds 5 MB limit.")

    tmp_path: Optional[str] = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(data)
            tmp_path = tmp.name

        whisper = get_model()
        segments, info = whisper.transcribe(
            tmp_path,
            language=raw_lang or None,
            beam_size=1,
            vad_filter=True,
        )

        if info.duration and info.duration > MAX_AUDIO_SECONDS:
            raise HTTPException(
                status_code=400,
                detail="Audio clip exceeds the maximum allowed length (60 seconds).",
            )

        text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
    except HTTPException:
        raise
    except Exception as exc:  # pragma: no cover - defensive runtime guard
        raise HTTPException(status_code=500, detail="Transcription failed.") from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass

    if (response_format or "json").lower() == "text":
        return PlainTextResponse(content=text)

    return JSONResponse(
        content={
            "text": text,
            "language": raw_lang or getattr(info, "language", None),
            "duration": round(float(getattr(info, "duration", 0.0)), 2),
        }
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8001, reload=False)
