# NEXTCIV — Community Impact Intelligence Platform

Next.js App Router + PostgreSQL/Prisma 7 + pgvector + Firebase Auth + Vercel AI SDK (Gemini) + local faster-whisper STT + Edge Neural TTS.

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env.local` and configure required keys (never commit `.env` or `.env.local`):
- `DATABASE_URL` (PostgreSQL with `pgvector`)
- `NEXT_PUBLIC_FIREBASE_*` and `OFFICER_ALLOWED_EMAILS`
- `SESSION_COOKIE_SECRET` (64 random hex characters; generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
- `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`
- Optional: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `LANGFUSE_*`, `DEMO_WEBHOOK_URL`

### 2. Local Whisper STT Setup (Optional)
Create the virtual environment once so voice input works in `en`, `hi`, and `mr`:

**Windows (PowerShell):**
```powershell
python -m venv stt-server\.venv
stt-server\.venv\Scripts\pip install -r stt-server\requirements.txt
```

**macOS / Linux:**
```bash
python3 -m venv stt-server/.venv
stt-server/.venv/bin/pip install -r stt-server/requirements.txt
```

If `stt-server/.venv` is not present, `npm run dev` prints a clear setup hint and keeps the web app running.

### 3. Run Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Starts **both** the Next.js HTTPS dev server (`[web]`) and local Whisper STT (`[stt]`). Press `Ctrl+C` to stop both. |
| `npm run dev:web` | Starts **only** the Next.js HTTPS dev server. |
| `npm run dev:http` | Starts Next.js dev server over HTTP (web only). |
| `npm run dev:stt` | Starts **only** the local Whisper STT server on `127.0.0.1:8001`. |
| `npm run build` | Builds the production Next.js bundle. |
| `npm start` | Runs the production Next.js server (`[web]`) and local Whisper STT (`[stt]`) together. |
| `npm run start:web` | Runs **only** the production Next.js server. |
| `npm run typecheck` | Runs `tsc --noEmit`. |
| `npm test` | Runs the Vitest security & policy test suite. |

### 4. Database
```bash
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```
Never reset or drop databases holding non-recreatable data (`GrievanceHistory` embeddings or audit logs).
