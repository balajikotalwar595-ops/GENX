# Setup Instructions (`06_Setup_Instructions/`)

All Node.js, Prisma, test, and build commands run from **`01_Source_Code/Frontend/`**. The optional local Whisper STT server lives in **`01_Source_Code/Backend/stt-server/`**.

## Prerequisites

- **Node.js 24+** and `npm`
- **PostgreSQL** with the **`pgvector`** extension enabled
- **Python 3.12** (optional — only needed for local voice transcription)
- **Firebase project** (Authentication enabled) and **Google Gemini API key**

## 1. Install Frontend / Full-Stack App Dependencies

```bash
cd 01_Source_Code/Frontend
npm install
```

## 2. Configure Environment Variables

Copy `01_Source_Code/Frontend/.env.example` to `01_Source_Code/Frontend/.env.local` and fill in your real keys. See [`../02_Documentation/ENVIRONMENT_VARIABLES.md`](../02_Documentation/ENVIRONMENT_VARIABLES.md) for every variable's purpose.

Generate `SESSION_COOKIE_SECRET` (64 hex characters):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> Never commit `.env` or `.env.local`.

## 3. Set Up Database & Seed Policy Data (Additive Only)

From `01_Source_Code/Frontend/`:

```bash
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```

Load policy version `V1` and generate embeddings (optional if connecting to an already populated database):

```bash
node scripts/load-policy.mjs --dir data/V1 --version V1 --activate
node scripts/embed-grievance-history.mjs --limit 10
node scripts/embed-grievance-history.mjs
```

> Never run `prisma migrate reset` or drop existing databases containing `GrievanceHistory` embeddings or append-only audit logs.

## 4. Optional: Set Up Local Whisper STT (`en`, `hi`, `mr`)

**Windows (PowerShell):**

```powershell
cd 01_Source_Code\Backend\stt-server
py -3.12 -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
```

**macOS / Linux:**

```bash
cd 01_Source_Code/Backend/stt-server
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

If `.venv` is omitted, `npm run dev` logs a setup hint and keeps the Next.js web app running normally.

## 5. Run the App

From `01_Source_Code/Frontend/`:

| Command | Description |
| --- | --- |
| `npm run dev` | Starts **both** the Next.js HTTPS dev server (`[web]`) and local Whisper STT (`[stt]`). `Ctrl+C` stops both. |
| `npm run dev:web` | Starts **only** the Next.js HTTPS dev server. |
| `npm run dev:http` | Starts Next.js dev server over HTTP (web only). |
| `npm run dev:stt` | Starts **only** the local Whisper STT server on `127.0.0.1:8001`. |
| `npm run build` | Builds the production Next.js bundle. |
| `npm start` | Runs the production Next.js server (`[web]`) and Whisper STT (`[stt]`) together. |
| `npm run start:web` | Runs **only** the production Next.js server. |
| `npm run typecheck` | Runs `tsc --noEmit`. |
| `npm test` | Runs the Vitest suite (19 tests). |

## 6. Continuous Integration

GitHub Actions workflow stays at the repository root: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). It sets `working-directory: 01_Source_Code/Frontend` and runs `npm ci`, `prisma validate`, `prisma generate`, `typecheck`, `npm test`, and `npm audit --audit-level=high`.
