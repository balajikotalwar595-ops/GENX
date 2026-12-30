# NEXTCIV Local STT Server (`faster-whisper`)

Lightweight OpenAI-compatible transcription service running locally on **`127.0.0.1:8001`** (CPU, `int8`, no API key).

- Endpoint: `POST http://127.0.0.1:8001/v1/audio/transcriptions`
- Health check: `GET http://127.0.0.1:8001/health`
- Languages supported: `en`, `hi`, `mr`
- Model env var: `WHISPER_MODEL` (default: `small`)
- Limits: max `5 MB`, max `~60 seconds` audio

## Run on Windows PowerShell

```powershell
cd 01_Source_Code\Backend\stt-server
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
$env:WHISPER_MODEL = "small"
uvicorn app:app --host 127.0.0.1 --port 8001
```

> First transcription downloads the `small` model weights (~460 MB) into Hugging Face cache. Subsequent calls run locally on CPU (`int8`).
