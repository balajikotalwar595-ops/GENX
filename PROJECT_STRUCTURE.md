# NEXTCIV — Project Structure

NEXTCIV uses the HackFusion submission directory layout while keeping the entire Next.js full-stack application intact inside `01_Source_Code/Frontend/` so all imports, Prisma paths, CSV loaders, and tests work with zero duplication.

```text
NEXTCIV/
├── .github/workflows/ci.yml          # GitHub Actions CI (working-directory: 01_Source_Code/Frontend)
├── .gitignore                        # Ignores secrets, build caches, generated Prisma client & STT .venv
├── README.md                         # Repository entry README linking every submission folder
├── PROJECT_STRUCTURE.md              # Architecture & directory ownership guide (this file)
├── 01_Source_Code/
│   ├── Frontend/                     # Single Next.js 16 App Router full-stack project
│   │   ├── .env.example              # Placeholder env variable template (never commit .env/.env.local)
│   │   ├── AGENTS.md                 # Next.js 16 generated guidance
│   │   ├── next.config.ts            # Security headers & Next.js config
│   │   ├── package.json              # Scripts (dev launches web + ../Backend/stt-server)
│   │   ├── package-lock.json         # Deterministic dependency lockfile
│   │   ├── postcss.config.json       # PostCSS (@tailwindcss/postcss)
│   │   ├── prisma7.config.ts         # Prisma 7 CLI config (schema: prisma/schema.prisma)
│   │   ├── skills-lock.json          # Agent skill lockfile
│   │   ├── tsconfig.json             # TypeScript config (strict: true, @/* -> ./src/*)
│   │   ├── vitest.config.ts          # Vitest config (@ -> ./src, tests/**/*.test.ts)
│   │   ├── data/                     # Versioned policy & history CSV datasets (V1–V4, invalid_V3)
│   │   ├── prisma/                   # schema.prisma + 10 additive PostgreSQL/pgvector migrations
│   │   ├── public/                   # Static assets (maplibre-gl-worker.js)
│   │   ├── scripts/                  # load-policy.mjs, embed-grievance-history.mjs, start-stt.mjs
│   │   ├── tests/                    # security.test.ts, officer-assistant.test.ts (19 tests)
│   │   └── src/
│   │       ├── app/                  # Citizen & Officer App Router pages + api/ route handlers
│   │       ├── backend/              # auth, config, database, observability, security, services, validators
│   │       ├── components/           # auth, citizen, dashboard, officer, theme, ui
│   │       ├── data/                 # Static UI seed/navigation definitions
│   │       ├── fonts/                # Font notes & setup
│   │       ├── i18n/                 # en / hi / mr dictionaries with key parity (1036 keys each)
│   │       ├── lib/                  # Shared formatting, MapLibre style, Firebase client, stores
│   │       ├── proxy.ts              # Route protection middleware
│   │       └── types/                # Shared TypeScript interfaces
│   ├── Backend/
│   │   └── stt-server/               # Optional local FastAPI + faster-whisper STT (127.0.0.1:8001)
│   └── Database/
│       └── README.md                 # Explains why prisma/ & data/ reside inside Frontend/
├── 02_Documentation/                 # Capabilities map, incomplete features, env variable reference
├── 03_Demo/                          # 3-scenario demo guide + Screenshots/ placeholder
├── 04_Test_Cases/                    # Automated Vitest matrix + manual verification cases
├── 05_Presentation/                  # Presentation deck placeholder & outline
├── 06_Setup_Instructions/            # Step-by-step setup & run commands
└── Other_Files/
    └── README.md                     # Single-project layout notes & ignored artifacts
```

## Key Links

- [6 Core Capabilities & Implementation Map](02_Documentation/ARCHITECTURE_AND_CAPABILITIES.md)
- [Honest Incomplete Features List](02_Documentation/INCOMPLETE_FEATURES.md)
- [Environment Variables Reference](02_Documentation/ENVIRONMENT_VARIABLES.md)
- [Setup Instructions](06_Setup_Instructions/README.md)
- [Database Details](01_Source_Code/Database/README.md)
- [Test Cases](04_Test_Cases/README.md)
