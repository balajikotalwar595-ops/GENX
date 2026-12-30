"""
Local OpenAI-compatible Speech-to-Text (STT) server for NEXTCIV.
Powered by FastAPI + faster-whisper (CPU, int8, no API key).

Run on localhost only:
  uvicorn app:app --host 127.0.0.1 --port 8001
"""

from __future__ import annotations

import asyncio
import logging
import os
import tempfile
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

import av
import numpy as np
# pyrefly: ignore[missing-import]
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
# pyrefly: ignore[missing-import]
from fastapi.responses import JSONResponse, PlainTextResponse
from faster_whisper import WhisperModel

logging.basicConfig(
    level=os.getenv("STT_LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("nextciv.stt")

MODEL_NAME = os.getenv("WHISPER_MODEL", "small").strip() or "small"
MAX_AUDIO_BYTES = int(os.getenv("STT_MAX_AUDIO_BYTES", str(5 * 1024 * 1024)))  # 5 MB
MAX_AUDIO_SECONDS = float(os.getenv("STT_MAX_AUDIO_SECONDS", "65"))  # slight grace above 60s UI cap
ALLOWED_LANGUAGES = {"en", "hi", "mr"}
# Devanagari script anchors ensure Hindi and Marathi transcriptions stay in Devanagari.
LANGUAGE_INITIAL_PROMPTS = {
    "hi": "यह एक हिंदी नागरिक शिकायत है। कृपया देवनागरी लिपि में लिखें।",
    "mr": "ही एक मराठी नागरी तक्रार आहे. कृपया देवनागरी लिपीत लिहा.",
}
ALLOWED_EXTENSIONS = {".webm", ".wav", ".mp3", ".mpeg", ".mp4", ".m4a", ".ogg", ".oga", ".flac"}
CONTENT_TYPE_TO_EXT = {
    "audio/webm": ".webm",
    "video/webm": ".webm",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/mp4": ".mp4",
    "audio/m4a": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/ogg": ".ogg",
    "audio/opus": ".ogg",
    "audio/flac": ".flac",
}
ALLOWED_CONTENT_TYPES = set(CONTENT_TYPE_TO_EXT.keys()) | {"application/octet-stream"}

_model: Optional[WhisperModel] = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Load the CPU int8 WhisperModel once at startup so download/load errors show immediately."""
    global _model
    started = time.perf_counter()
    logger.info("Loading WhisperModel '%s' (device=cpu, compute_type=int8)...", MODEL_NAME)
    try:
        _model = WhisperModel(MODEL_NAME, device="cpu", compute_type="int8")
        logger.info("WhisperModel '%s' ready in %.2fs.", MODEL_NAME, time.perf_counter() - started)
    except Exception:
        logger.exception("Failed to load WhisperModel '%s' at startup.", MODEL_NAME)
        raise
    yield
    _model = None


app = FastAPI(title="NEXTCIV Local Whisper STT", version="1.0.0", lifespan=lifespan)


def resolve_audio_suffix(filename: Optional[str], content_type: str) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext in ALLOWED_EXTENSIONS:
        return ext
    if content_type in CONTENT_TYPE_TO_EXT:
        return CONTENT_TYPE_TO_EXT[content_type]
    return ".webm"


def decode_audio_16k_mono(file_path: str, sampling_rate: int = 16000) -> np.ndarray:
    """
    Decode audio with PyAV without passing removed `metadata_errors` kwarg
    (fixes faster-whisper 1.2.1 incompatibility with PyAV 19.x).
    Returns a 1-D float32 numpy array normalized to [-1, 1] at 16 kHz mono.
    """
    resampler = av.AudioResampler(format="s16", layout="mono", rate=sampling_rate)
    chunks: list[np.ndarray] = []

    with av.open(file_path, mode="r") as container:
        audio_streams = [s for s in container.streams if s.type == "audio"]
        if not audio_streams:
            raise ValueError("No audio stream found in uploaded file.")

        for frame in container.decode(audio=0):
            frame.pts = None
            for resampled in resampler.resample(frame):
                arr = resampled.to_ndarray()
                chunks.append(arr.reshape(-1))

        # Flush delayed frames from resampler.
        for resampled in resampler.resample(None):
            arr = resampled.to_ndarray()
            chunks.append(arr.reshape(-1))

    if not chunks:
        raise ValueError("Decoded audio contains no samples.")

    pcm = np.concatenate(chunks).astype(np.float32) / 32768.0
    return pcm


@app.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "model": MODEL_NAME,
        "device": "cpu",
        "compute_type": "int8",
        "loaded": _model is not None,
    }


def _run_transcription_sync(tmp_path: str, raw_lang: str) -> tuple[str, Optional[str], float]:
    if _model is None:
        raise RuntimeError("Whisper model is not loaded.")

    audio = decode_audio_16k_mono(tmp_path, sampling_rate=16000)
    duration_sec = float(audio.shape[0]) / 16000.0
    if duration_sec > MAX_AUDIO_SECONDS:
        raise HTTPException(
            status_code=400,
            detail="Audio clip exceeds the maximum allowed length (60 seconds).",
        )

    initial_prompt = LANGUAGE_INITIAL_PROMPTS.get(raw_lang)
    segments, info = _model.transcribe(
        audio,
        task="transcribe",
        language=raw_lang or None,
        initial_prompt=initial_prompt,
        beam_size=1,
        vad_filter=True,
    )

    text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
    detected_lang = raw_lang or getattr(info, "language", None)
    duration = round(float(getattr(info, "duration", 0.0)), 2)
    return text, detected_lang, duration


@app.post("/v1/audio/transcriptions")
async def transcribe_audio(
    file: UploadFile = File(...),
    model: Optional[str] = Form(default=None),
    language: Optional[str] = Form(default=None),
    task: Optional[str] = Form(default="transcribe"),
    response_format: Optional[str] = Form(default="json"),
):
    del model  # Single configured CPU model loaded from WHISPER_MODEL env var.
    del task  # Always force task="transcribe"; never translate to English.

    raw_lang = (language or "").strip().lower()
    if raw_lang and raw_lang not in ALLOWED_LANGUAGES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported language '{raw_lang}'. Allowed: en, hi, mr.",
        )

    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type and content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported content type '{content_type}'.",
        )

    raw_ext = Path(file.filename or "").suffix.lower()
    if raw_ext and raw_ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio extension '{raw_ext}'.",
        )

    suffix = resolve_audio_suffix(file.filename, content_type)

    data = await file.read(MAX_AUDIO_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Audio file is empty.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio file exceeds 5 MB limit.")

    if _model is None:
        logger.error("Transcription requested before WhisperModel finished loading.")
        return JSONResponse(
            status_code=503,
            content={"detail": "Whisper model is not loaded.", "error_type": "ModelNotLoadedError"},
        )

    tmp_path: Optional[str] = None
    try:
        # Write and CLOSE the temp file before PyAV reads it (avoids Windows file lock).
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(data)
            tmp_path = tmp.name

        # Run CPU-bound decoding and Whisper inference off the event loop so /health stays responsive.
        text, detected_lang, duration = await asyncio.to_thread(
            _run_transcription_sync,
            tmp_path,
            raw_lang,
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception(
            "Transcription failed (suffix=%s, content_type=%s, size=%d, language=%s).",
            suffix,
            content_type,
            len(data),
            raw_lang or "auto",
        )
        return JSONResponse(
            status_code=500,
            content={
                "detail": "Transcription failed.",
                "error_type": type(exc).__name__,
            },
        )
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
            "language": detected_lang,
            "duration": duration,
        }
    )


if __name__ == "__main__":
    # pyrefly: ignore[missing-import]
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=8001, reload=False)
