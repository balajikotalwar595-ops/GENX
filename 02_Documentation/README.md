# 02 — Documentation

NEXTCIV is a **Community Impact Intelligence Platform** built for HackFusion 4.0. It combines multilingual conversational grievance intake, server-enforced safety and versioned policy rules, pgvector case-memory RAG, duplicate grouping without silent drops, predictive SLA escalation, and policy-guarded officer tooling.

## Contents

- [Project_Overview.md](Project_Overview.md) — Problem statement, workflow, key modules, and data/privacy design.
- [Architecture_Diagram.mmd](Architecture_Diagram.mmd) — Mermaid system architecture diagram source.
- [Architecture_Diagram.png](Architecture_Diagram.png) — Rendered PNG diagram (if generated).

## Key Features (Implemented)

- **Multilingual UI (`en` / `hi` / `mr`):** 1,036 translation keys per language with TypeScript key parity, Light/Dark/System themes, and Devanagari-safe serif heading typography.
- **Guided AI Complaint Intake (`/complaints/new`):** Shared state between "Fill with AI" and "Fill Manually" modes, single-question chat with optional quick replies, location permission tool, photo attachment metadata preview, emergency `112` detection, and citizen confirmation gate.
- **Voice Input & Read-Aloud:** Local `faster-whisper` FastAPI STT (`en`, `hi`, `mr` in Devanagari, `task="transcribe"`) with live waveform + editable transcript, and Microsoft Edge Neural TTS (`en-IN-NeerjaNeural`, `hi-IN-SwaraNeural`, `mr-IN-AarohiNeural`) with browser `speechSynthesis` fallback.
- **Unified Privacy-Safe Ticket IDs:** Single canonical ID stored as both `id` and `ticketCode` in `[STATE]-[DISTRICT]-[AREA]-[YEAR]-[CODE4]` format (e.g., `MH-NAN-VIS-2026-A7K2`) with crypto-safe unambiguous suffix.
- **Versioned Policy Engine (`V1`–`V4`):** Atomic snapshot loading and validation from `data/`, rejecting duplicate keys, broken department/field references, and unsafe auto-close rules (`invalid_V3` fixtures), with open-case re-evaluation and `PolicyActivationLog`.
- **pgvector RAG & Duplicate Suggestions:** 768-dim Gemini embeddings (`gemini-embedding-2` default) over 800 `GrievanceHistory` rows and `ComplaintEmbedding` table with HNSW cosine indexes; suggests top-5 similar historical cases and open-case duplicates (default similarity `0.88`, `30`-day window, requiring same category or same area) without silently merging or deleting IDs.
- **Citizen Isolation & Security Hardening:** Verified Firebase RS256 ID tokens, HMAC-signed `HttpOnly` session cookies, live `OFFICER_ALLOWED_EMAILS` allowlist, strict owner checks (`404` on foreign access), CSRF Origin/`Sec-Fetch-Site` enforcement, unified rate limiter, binary magic-byte validation, Devanagari-aware PII redaction, soft-withdrawal for active complaints, HSTS/nonce CSP (`src/proxy.ts`), and PostgreSQL append-only triggers on `AiAuditLog` and `PolicyActivationLog`.
- **Officer Operations & Predictive SLA:** Real DB incidents (`Incident` / `IncidentComplaint`), duplicate approve/reject actions, historical turnaround vs configured SLA aggregations, breach-risk scoring, chronic recurrence detection, idempotent SLA sweep (`SLA_REMINDER` / `SLA_ESCALATION`), and demo time-offset control.
- **Officer AI Assistant (`/officer/assistant`):** Full-height ChatGPT-style responsive workspace (`360px` / `768px` / `1440px` verified) with PostgreSQL-persisted per-officer chat history (`OfficerChatSession`), streaming NDJSON replies, edit/rerun, copy/TTS/feedback/regenerate, voice input, 5 read-only tools, 3 confirmation-gated action tools (`sendMockWebhook`, `escalate`, `runSlaSweep`), and strict sensitive-case masking.
- **Transactional Email & Notifications:** Persisted `CitizenNotification` records (zero silent drops), optional real email delivery via Resend REST API (skipped on sensitive cases or unverified emails), simulated WhatsApp log rows, and optional live outbound webhook (`DEMO_WEBHOOK_URL`).
- **Observability:** Optional Langfuse OTel HTTP tracing with PII redaction and complete withholding of sensitive cases.

## Tech Stack

- **Web Framework:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `7.1.2`
- **Styling & Maps:** Tailwind CSS v4 (`@tailwindcss/postcss`), `lucide-react`, `maplibre-gl` `6.23.1`
- **Backend & Validation:** Next.js Route Handlers (`src/app/api/`), Zod `4.6.7`, `concurrently` `10.1.0`
- **Database & Vector Search:** PostgreSQL + `pgvector` (HNSW cosine indexes), Prisma `7.10.1`, `@prisma/adapter-pg`, `pg` `8.23.1`
- **AI / Voice:** Vercel AI SDK `7.1.23`, `@ai-sdk/google` `4.0.150` (`gemini-2.5-flash` / `gemini-embedding-2`), `faster-whisper` `1.2.1` + FastAPI (`stt-server/`), `msedge-tts` `2.1.1`
- **Auth, Email & Tracing:** Firebase Client SDK `13.5.1` + server-side RS256 JWKS/x509 verification, Resend REST API, Langfuse OTLP/HTTP
- **Testing & CI:** Vitest `5.1.2`, GitHub Actions (`.github/workflows/ci.yml`)

## Architecture Summary

See [Architecture_Diagram.mmd](Architecture_Diagram.mmd) (and `Architecture_Diagram.png` if rendered). Requests flow through `src/proxy.ts` security headers into thin Next.js App Router API routes (`src/app/api/`), which enforce auth (`requireAuth` / `requireOfficer`), CSRF checks, rate limits, and Zod validation before delegating to `src/backend/services/`. Services coordinate PostgreSQL/Prisma + `pgvector`, deterministic policy guards, optional Gemini calls (with PII redaction and fail-closed sensitive withholding), local Whisper STT, Edge TTS, Resend email, and Langfuse OTel export.

## Setup Summary

Detailed steps are in [../06_Setup_Instructions/Installation_Guide.md](../06_Setup_Instructions/Installation_Guide.md), [../06_Setup_Instructions/Requirements.txt](../06_Setup_Instructions/Requirements.txt), and [../06_Setup_Instructions/Environment_Configuration.md](../06_Setup_Instructions/Environment_Configuration.md).

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

## Incomplete Features & Known Limitations (Honest Status)

- **Cloud file/photo object storage is not implemented:** Complaint photos are validated and previewed/analyzed as metadata or transient request payloads, without persistent S3 / Firebase Storage / GCS upload buckets.
- **WhatsApp delivery is simulated:** `SimulatedNotificationLog` records masked WhatsApp message logs (`SIMULATED_SENT`) — no live WhatsApp Business API integration exists.
- **Outbound department webhooks are mock-by-default:** `MockWebhookDelivery` logs simulated webhook payloads unless an operator explicitly sets `DEMO_WEBHOOK_URL` to a live n8n/Zapier/webhook.site endpoint.
- **Profile page (`/profile`) is a frontend prototype:** `PersonalInfoSection.tsx` provides preview edit/save UI without a database-backed profile mutation API.
- **Officer settings (`/officer/settings`) & sidebar label:** Officer settings still display a prototype banner (`MockDataBanner`), and fallback officer identity text shows placeholder/mock copy when display details are absent.
- **Rate limiting is in-memory per Node.js instance:** `src/backend/security/rateLimit.ts` resets on restart and is not shared across multiple serverless instances (Redis/Upstash is intentionally deferred). Also `NEXTCIV_RATE_LIMIT_WINDOW_SEC` and `NEXTCIV_RATE_LIMIT_CHAT_MAX` appear in `.env.example`, whereas runtime code currently reads constants from `src/backend/config/temporaryIntakePolicy.ts`.
- **Single-stage vs multi-stage policy docs drift:** `PROJECT_STRUCTURE.md` and `src/backend/README.md` still reflect earlier Phase 1 placeholder text; use `01_Source_Code/README.md` and this folder for current structure.
- **Evidence photo analysis is not sent into conversational intake chat:** The guided intake LLM only knows how many files are attached and explicitly states it cannot inspect attached images inside the chat loop.
- **CI does not run PostgreSQL integration tests or Playwright E2E:** `.github/workflows/ci.yml` covers install, `prisma validate`, `prisma generate`, `tsc --noEmit`, unit tests (`vitest`), and `npm audit --audit-level=high`. Live database/HTTP/browser checks were run locally.
- **Some visual states remain untested:** On `/officer/assistant`, dark mode was visually verified at `360px`, `768px`, and `1440px`, but light-mode screenshots, open mobile drawer screenshot, populated history row hover states, and a full multi-message scroll capture were not re-captured in the latest pass.
- **Demo/prototype datasets:** All `data/` CSVs (categories, departments, 800 history rows, 8,000 `policy_cases.csv` per snapshot, contacts, and mock webhook IDs) are synthetic HackFusion 4.0 Nanded district demo data.
- **Temporary intake rules file:** `src/backend/config/temporaryIntakePolicy.ts` retains hardcoded emergency/sensitive keyword rules alongside the database-backed `V1`–`V4` policy engine.

## External Credentials Required

Configure these in `.env.local` (never commit values; see [../06_Setup_Instructions/Environment_Configuration.md](../06_Setup_Instructions/Environment_Configuration.md)):

| Credential / Service | Required? | Purpose |
|---|---|---|
| PostgreSQL + `pgvector` (`DATABASE_URL`) | **Yes** | Primary relational database, session storage, audit logs, and 768-dim cosine RAG search. |
| Firebase Project (`NEXT_PUBLIC_FIREBASE_*`, optional `FIREBASE_PROJECT_ID`) | **Yes** | Citizen & officer authentication (Email/Password + Google sign-in) and server RS256 token verification. |
| `SESSION_COOKIE_SECRET` (64 hex chars) | **Yes (prod)** | HMAC-SHA256 signing secret for the `HttpOnly` `nextciv_session` cookie (fail-closed in production). |
| `OFFICER_ALLOWED_EMAILS` | **Yes (for `/officer`)** | Server-side allowlist of verified email addresses granted `OFFICER` role (empty = fail-closed). |
| Google Gemini API Key (`GOOGLE_GENERATIVE_AI_API_KEY`) | **Yes (for AI/RAG)** | Conversational intake, 768-dim embeddings, Officer AI suggestions, and Officer AI Assistant (intake falls back to manual mode and complaint save falls back to human review if missing/quota-hit). |
| Resend API Key (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`) | Optional | Real transactional email updates for verified non-sensitive cases (gracefully skips when unset). |
| Langfuse Keys (`LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_PROJECT_ID`, `LANGFUSE_BASE_URL`) | Optional | OTel HTTP tracing of redacted AI/RAG/tool calls. |
| Outbound Webhook URL (`DEMO_WEBHOOK_URL`) | Optional | Sends non-PII webhook JSON to n8n/Zapier/webhook.site (otherwise logged as simulated). |
| Remote Whisper Key (`WHISPER_API_KEY`) | Optional | Only needed if pointing `WHISPER_BASE_URL` at a hosted OpenAI-compatible STT API instead of local `stt-server/`. |
| Edge Neural TTS | None | No API key required (falls back to browser `speechSynthesis` if unreachable). |
