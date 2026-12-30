# Other Files (`Other_Files/`)

This folder is part of the HackFusion submission layout. It intentionally holds no duplicated application code or datasets.

Because NEXTCIV is a **single Next.js App Router project**, the Prisma database schema, migrations, and versioned CSV datasets live inside `01_Source_Code/Frontend/` rather than at root or in a duplicated directory:

- **Prisma schema & migrations:** `01_Source_Code/Frontend/prisma/` (`schema.prisma` and `migrations/`)
- **Prisma 7 config:** `01_Source_Code/Frontend/prisma7.config.ts`
- **Versioned policy & history CSV datasets (`V1`–`V4`, `invalid_V3`):** `01_Source_Code/Frontend/data/`
- **CLI data & embedding scripts:** `01_Source_Code/Frontend/scripts/`
- **Local Python Whisper STT server:** `01_Source_Code/Backend/stt-server/`
- **Root CI workflow (kept at root for GitHub Actions):** `.github/workflows/ci.yml`
- **Database overview:** [`../01_Source_Code/Database/README.md`](../01_Source_Code/Database/README.md)

Files intentionally **excluded from Git** (`.gitignore`): `.env`, `.env.local`, `certificates/`, `node_modules/`, `.next/`, `**/src/generated/prisma`, and `**/stt-server/.venv/`.
