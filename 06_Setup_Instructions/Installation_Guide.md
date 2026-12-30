# NEXTCIV — Installation & Setup Guide

Follow these steps to run NEXTCIV locally on Windows (PowerShell), macOS, or Linux.

## 1. Prerequisites

See [Requirements.txt](Requirements.txt) for exact versions. Summary:
- **Node.js** `24.x` (matches `.github/workflows/ci.yml`) and **npm**
- **PostgreSQL** with the **`pgvector`** extension enabled
- **Python** `3.12` *(optional — only needed for local Whisper voice input)*
- External keys listed in [Environment_Configuration.md](Environment_Configuration.md)

## 2. Clone & Install Node Dependencies

```bash
git clone https://github.com/balajikotalwar595-ops/Nextciv.git
cd Nextciv
npm install
```

> Do **not** run `npm audit fix --force`. Scoped overrides in `package.json` keep Prisma 7 transitive packages (`effect`, `mysql2`) patched.

## 3. Configure Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env` or `.env.local`):

- **Windows (PowerShell):** `Copy-Item .env.example .env.local`
- **macOS / Linux:** `cp .env.example .env.local`

Fill in your values following [Environment_Configuration.md](Environment_Configuration.md).

Generate a 64-character hex `SESSION_COOKIE_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 4. Database Setup (Prisma 7 + `pgvector`)

Ensure PostgreSQL is running and `DATABASE_URL` in `.env.local` points to a database with `pgvector` installed (migrations enable the extension via `CREATE EXTENSION IF NOT EXISTS vector`).

```bash
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```

> **Safety rule:** Never run `prisma migrate reset` or drop a database that holds embedded `GrievanceHistory` rows or immutable `AiAuditLog` / `PolicyActivationLog` rows.

## 5. Seed Policy Data & Historical Embeddings (One-Time / Re-Runnable)

Load `V1` policy snapshot (departments, categories, and 800 `GrievanceHistory` rows — re-runnable without duplicates):

```bash
node scripts/load-policy.mjs V1
```

Embed the 800 `GrievanceHistory` rows into `vector(768)` using `GOOGLE_GENERATIVE_AI_API_KEY` (resumable; skips already-embedded rows):

```bash
node scripts/embed-grievance-history.mjs
```

> Do **not** import `policy_cases.csv` files from `V2`/`V3`/`V4`.

## 6. Optional: Local Whisper STT Server (`en`, `hi`, `mr`)

Set up the Python virtual environment once so voice input works locally with no OpenAI API key:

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

The first transcription downloads the `faster-whisper` `small` model (~460 MB) into the Hugging Face cache and runs on CPU (`int8`). If `stt-server/.venv` is absent, `npm run dev` prints a setup hint and keeps the web app running.

## 7. Run the Application

| Command | Purpose |
|---|---|
| `npm run dev` | Starts **both** the Next.js HTTPS dev server (`[web]`) and local Whisper STT (`[stt]`). Press `Ctrl+C` to stop both. |
| `npm run dev:web` | Starts only the Next.js HTTPS dev server (`https://localhost:3000`). |
| `npm run dev:http` | Starts only the Next.js HTTP dev server (`http://localhost:3000`). |
| `npm run dev:stt` | Starts only the local Whisper STT server on `127.0.0.1:8001`. |
| `npm run build` | Builds the production Next.js bundle. |
| `npm start` | Runs production Next.js (`[web]`) and Whisper STT (`[stt]`) together. |
| `npm run start:web` | Runs only the production Next.js server. |

> Browser microphone access requires `https://localhost:3000` or `http://localhost:3000` (secure context). With `--experimental-https`, accept the self-signed certificate warning on first visit.

## 8. Verify Installation

```bash
npm run typecheck
npm test
npm run build
```

Expected results:
- `npm run typecheck` exits with code `0`.
- `npm test` passes `2` test files (`19/19` tests).
- `npm run build` completes cleanly with all App Router pages and API routes compiled.
- Open `/api/health/db` to confirm PostgreSQL connectivity.

## 9. Common Troubleshooting

- **Missing `pgvector` extension:** Install PostgreSQL `pgvector` package for your Postgres version and grant extension creation privileges to the `DATABASE_URL` user.
- **No access to `/officer`:** Add your verified Firebase login email to `OFFICER_ALLOWED_EMAILS` in `.env.local` (comma-separated, email must be verified in Firebase).
- **STT returns `503`:** Confirm `stt-server` is running on `127.0.0.1:8001` (`GET http://127.0.0.1:8001/health`) and `stt-server/.venv` has `stt-server/requirements.txt` installed.
- **TTS falls back to browser voice:** Normal if Edge Neural TTS cannot reach Microsoft's endpoint; browser `speechSynthesis` takes over automatically.
- **Windows sandbox Turbopack build errors:** On restricted sandboxes, symlink/junction creation inside `.next/node_modules/` may require standard filesystem permissions.
