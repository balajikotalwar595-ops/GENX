# NEXTCIV — Community Impact Intelligence Platform

Next.js 16 (App Router) + PostgreSQL/Prisma 7 + `pgvector` + Firebase Auth + Vercel AI SDK (Gemini) + local `faster-whisper` STT + Edge Neural TTS.

## Repository Structure

| Folder | Contents |
| --- | --- |
| [`01_Source_Code/Frontend/`](01_Source_Code/Frontend/) | Complete Next.js App Router app (`src/`, `public/`, `prisma/`, `data/`, `scripts/`, `tests/`, `package.json`, lockfile, configs) |
| [`01_Source_Code/Backend/stt-server/`](01_Source_Code/Backend/stt-server/) | Optional local FastAPI + `faster-whisper` STT microservice (`127.0.0.1:8001`, CPU `int8`) |
| [`01_Source_Code/Database/`](01_Source_Code/Database/README.md) | Pointer README explaining why `prisma/` and `data/` live inside `01_Source_Code/Frontend/` |
| [`02_Documentation/`](02_Documentation/README.md) | Architecture & 6 capabilities, honest incomplete features list, and env variable reference |
| [`03_Demo/`](03_Demo/README.md) | 3-scenario demo guide and [`Screenshots/`](03_Demo/Screenshots/README.md) folder |
| [`04_Test_Cases/`](04_Test_Cases/README.md) | Automated Vitest test matrix (19 tests) and manual smoke test cases |
| [`05_Presentation/`](05_Presentation/README.md) | Presentation deck placeholder & recommended slide outline |
| [`06_Setup_Instructions/`](06_Setup_Instructions/README.md) | Full local setup guide for Windows PowerShell & macOS/Linux |
| [`Other_Files/`](Other_Files/README.md) | Notes on single-project layout and Git-ignored local artifacts |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Root GitHub Actions CI (`working-directory: 01_Source_Code/Frontend`) |

See also [`PROJECT_STRUCTURE.md`](PROJECT_STRUCTURE.md) for the detailed source layout.

## Quick Start

```bash
cd 01_Source_Code/Frontend
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Copy `01_Source_Code/Frontend/.env.example` to `01_Source_Code/Frontend/.env.local` before starting — see [`02_Documentation/ENVIRONMENT_VARIABLES.md`](02_Documentation/ENVIRONMENT_VARIABLES.md) and [`06_Setup_Instructions/README.md`](06_Setup_Instructions/README.md).
