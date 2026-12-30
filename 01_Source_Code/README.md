# 01 — Source Code Map

This folder maps the real NEXTCIV repository structure instead of duplicating source files. All paths below are relative to the repository root (`docs/submission` branch).

## Frontend

| Area | Repository Path | Purpose |
|---|---|---|
| App Router Pages & Layouts | `src/app/` | Root layout/theme/i18n setup (`layout.tsx`, `globals.css`, `loading.tsx`, `not-found.tsx`), Citizen pages (`/`, `/complaints`, `/complaints/new`, `/complaints/[id]`, `/track`, `/notifications`, `/profile`, `/settings`, `/privacy`, `/login`), and Officer pages (`/officer`, `/officer/grievances`, `/officer/grievances/[id]`, `/officer/incidents`, `/officer/incidents/[id]`, `/officer/assistant`, `/officer/hotspots`, `/officer/departments`, `/officer/sla`, `/officer/verification`, `/officer/audit`, `/officer/policies`, `/officer/notifications`, `/officer/history`, `/officer/reports`, `/officer/settings`). |
| Auth UI | `src/components/auth/` | Firebase client auth context (`AuthProvider`) and login/sign-up UI components. |
| Citizen UI | `src/components/citizen/` | Guided AI intake chat (`AiIntakeAssistant`), manual/shared form (`SubmitComplaintForm`, `ComplaintIntakeShell`), MapLibre location preview (`LocationPreviewMap`, `LocationMapInner`), voice recorder (`useVoiceRecorder`), Edge/browser TTS hook (`useIntakeTts`), message actions (`AiMessageActions`), tracking, notifications, profile prototype (`PersonalInfoSection`), and settings. |
| Dashboard Shell | `src/components/dashboard/` | Shared Citizen layout shell, sidebar, topbar, brand logo, stat cards, status badges, and quick actions. |
| Officer UI | `src/components/officer/` | Officer operations shell (`OfficerShell`, `OfficerSidebar`, `OfficerTopbar`), intelligence panel, collapsible similar-complaints accordion, Officer AI Assistant chat (`OfficerAssistantView`), policy version activation UI, SLA/hotspot/department/audit/verification views. |
| Theme & UI Primitives | `src/components/theme/`, `src/components/ui/` | System/Light/Dark `ThemeProvider` + `ThemeToggle`, reusable primitives (`Button`, `Dialog`, `FormField`, `PageHeader`, `StatusTimeline`, `CurrentLocationInput`, etc.). |
| Internationalization | `src/i18n/` | `en`, `hi`, `mr` dictionaries (`messages/en.json`, `hi.json`, `mr.json` — 1,036 keys each with TypeScript parity checks), locale provider (`provider.tsx`), localized policy/taluka/category labels (`policyLabels.ts`), settings and privacy copy. |
| Shared Client Utilities & Types | `src/lib/`, `src/types/`, `src/data/` | Firebase client SDK init (`firebase.ts`), formatting/departments/evidence helpers, MapLibre style helper, client notification stores, TypeScript interfaces (`dashboard.ts`, `intake.ts`, `officer.ts`), and static fallback/navigation definitions (`src/data/`). |
| Security Middleware (Proxy) | `src/proxy.ts` | Next.js 16 proxy enforcing security headers (HSTS, nonce CSP) and route protection. |
| Static Public Assets | `public/` | MapLibre worker asset (`maplibre-gl-worker.js`). |
| Fonts | `src/fonts/` | Font folder and README (`next/font/google` serif/sans fonts loaded in `src/app/layout.tsx`). |

## Backend

| Area | Repository Path | Purpose |
|---|---|---|
| API Route Handlers | `src/app/api/` | 28 Next.js App Router API routes covering auth session (`/api/auth/session`), health (`/api/health/db`), complaints CRUD (`/api/complaints`, `/api/complaints/[id]`), evidence analysis (`/api/evidence/analyze`), AI intake chat/sessions/STT/TTS (`/api/intake/*`), reverse geocoding (`/api/location/reverse`), citizen notifications (`/api/notifications/*`), policy options (`/api/policy/options`), RAG similarity (`/api/rag/similar`), and Officer APIs (`/api/officer/overview`, `grievances/[id]/*`, `duplicates/[suggestionId]/decision`, `sla/sweep`, `policies/*`, `assistant/*`). |
| Auth & RBAC | `src/backend/auth/` | Server-side Firebase RS256 ID token verification, HMAC-signed `HttpOnly` `nextciv_session` cookie handling, live `OFFICER_ALLOWED_EMAILS` allowlist checks, `requireAuth` / `requireOfficer`, and owner isolation helpers (`firebaseAuth.ts`). Note: `verifyAuthPlaceholder.ts` is an earlier placeholder retained in the tree. |
| Security Guards & Privacy | `src/backend/security/` | CSRF Origin/`Sec-Fetch-Site` check and JSON size guards (`apiGuard.ts`), binary magic-byte checks for images/PDFs (`fileMagic.ts`), Devanagari-aware PII/PAN/Aadhaar/phone/GPS/name redactor (`piiRedactor.ts`), unified sliding-window in-memory rate limiter (`rateLimit.ts`), and sensitive-case masking (`sensitiveMasking.ts`). |
| Domain Services | `src/backend/services/` | Core business logic: policy-gated intake (`intakePolicyGate.ts`, `intakePrompt.ts`, `intakeTools.ts`, `intakeSessionService.ts`), unified complaint ID generation (`complaintId.ts`), complaint CRUD (`complaintService.ts`), RAG embeddings & search (`ragEmbedding.ts`, `ragSearchService.ts`), intake intelligence & duplicate detection (`complaintIntelligenceService.ts`), duplicate approve/reject + Incident linking (`duplicateDecisionService.ts`), versioned policy loading/validation/atomic activation (`policyActivationService.ts`, `policyOptionsService.ts`), predictive SLA analytics (`predictiveSlaService.ts`), agent policy guard & tool execution (`agentPolicyGuard.ts`, `officerAgentService.ts`, `officerAssistantTools.ts`, `officerSuggestionService.ts`, `officerChatSessionService.ts`, `officerService.ts`), Resend transactional email (`emailService.ts`), and citizen notifications / simulated WhatsApp / optional webhook outbox (`notificationOutboxService.ts`). |
| Request/Response Validators | `src/backend/validators/` | Zod v4 validation schemas for complaints (`complaint.ts`), AI intake (`intake.ts`), and Officer AI Assistant (`officerAssistant.ts`). |
| Temporary Policy Config | `src/backend/config/` | `temporaryIntakePolicy.ts` — emergency 112 patterns (`en`/`hi`/`mr` + transliterated), sensitive patterns, TTS voices, Whisper defaults, and intake limits. |
| Observability | `src/backend/observability/` | Optional Langfuse OTel HTTP exporter (`langfuse.ts`) with PII redaction and full sensitive-case withholding. |
| Local Python STT Microservice | `stt-server/` | FastAPI + `faster-whisper` OpenAI-compatible server (`app.py`, `requirements.txt`, `README.md`) serving `POST /v1/audio/transcriptions` on `127.0.0.1:8001` (CPU, `int8`, `task="transcribe"` for `en`, `hi`, `mr`). |

> Note: `src/backend/repositories/` currently contains only `.gitkeep` — Prisma queries are implemented inside `src/backend/services/`. `src/backend/README.md` and `PROJECT_STRUCTURE.md` also contain earlier Phase 1 notes describing `src/backend/` as a placeholder; this file reflects the actual current code.

## Database

| Area | Repository Path | Purpose |
|---|---|---|
| Prisma 7 Schema | `prisma/schema.prisma` | 23 PostgreSQL models including `Complaint`, `ComplaintEvidence`, `ComplaintTimeline`, `PolicyVersion`, `PolicyDepartment`, `PolicyField`, `PolicyCategory`, `PolicyLocalRule`, `PolicyActivationLog`, `GrievanceHistory` (`vector(768)`), `ComplaintPolicyState`, `ComplaintPolicyDecision`, `AiChatSession`, `OfficerChatSession`, `ComplaintEmbedding` (`vector(768)`), `ComplaintSimilarCase`, `DuplicateSuggestion`, `Incident`, `IncidentComplaint`, `MockWebhookDelivery`, `AiAuditLog`, `CitizenNotification`, and `SimulatedNotificationLog`. |
| SQL Migrations | `prisma/migrations/` | 10 additive migrations enabling `pgvector`, creating tables, adding soft-withdraw support, adding HNSW cosine indexes, adding append-only PostgreSQL triggers on `AiAuditLog` and `PolicyActivationLog`, and adding `OfficerChatSession`. |
| Prisma Client Config & Singleton | `prisma7.config.ts`, `src/backend/database/prisma.ts` | Prisma 7 config reading `DATABASE_URL`, and singleton `PrismaClient` / `pg.Pool` wrapper using `@prisma/adapter-pg` (generated client output under `src/generated/prisma/`, gitignored). |

## Other

| Area | Repository Path | Purpose |
|---|---|---|
| Operational Scripts | `scripts/` | `load-policy.mjs` (re-runnable CSV policy/history loader), `embed-grievance-history.mjs` (resumable batched 768-dim Gemini embedding script), and `start-stt.mjs` (launcher for `stt-server/.venv` Python used by `npm run dev` / `npm start`). |
| Automated Tests | `tests/`, `vitest.config.ts` | 19 Vitest unit tests (`tests/security.test.ts` and `tests/officer-assistant.test.ts`). |
| CI Workflow | `.github/workflows/ci.yml` | GitHub Actions running `npm ci`, `prisma validate`, `prisma generate`, `npm run typecheck`, `npm test`, and `npm audit --audit-level=high`. |
| Synthetic Datasets | `data/` | Versioned HackFusion 4.0 policy snapshots (`V1`–`V4`), 800-row `mock_grievance_history.csv`, 4 negative fixtures (`invalid_V3/`), and `data/README.txt`. Copied verbatim to `04_Test_Cases/Sample_Test_Data/`. |
| Build & Tooling Config | `package.json`, `package-lock.json`, `tsconfig.json`, `postcss.config.json`, `.env.example`, `.gitignore` | Dependencies (Next.js 16.5.3, React 19.3.1, Prisma 7.10.1, Tailwind CSS v4, Zod v4, AI SDK v7), scoped npm overrides (`effect` `3.22.1`, `mysql2` `3.25.0`), env placeholder template, and ignore rules protecting `.env*`, `.venv/`, certificates, and generated artifacts. |
| Agent / Skill Metadata | `AGENTS.md`, `skills-lock.json`, `.agents/`, `.claude/`, `.windsurf/` | Next.js 16 agent instructions and Prisma skill docs (not runtime code). |
