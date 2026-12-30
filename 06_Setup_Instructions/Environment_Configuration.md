# NEXTCIV — Environment Configuration

Every environment variable referenced in the NEXTCIV codebase or `.env.example` is documented below **without any secret values**. Put real values only in `.env.local` (gitignored); never commit `.env` or `.env.local`.

---

## 1. Database (Prisma 7 / PostgreSQL + `pgvector`)

| Variable | Required | Default / Format | Where Used | Purpose |
|---|---|---|---|---|
| `DATABASE_URL` | **Yes** | PostgreSQL connection URI | `prisma7.config.ts`, `src/backend/database/prisma.ts`, `scripts/load-policy.mjs`, `scripts/embed-grievance-history.mjs` | Primary database connection string (`pgvector` extension required). |

## 2. Firebase Authentication & Server Security

| Variable | Required | Default / Format | Where Used | Purpose |
|---|---|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | **Yes** | Firebase web app key (public client config) | `src/lib/firebase.ts` | Initializes Firebase Client SDK. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | **Yes** | `<project>.firebaseapp.com` | `src/lib/firebase.ts` | Firebase Auth domain for Email/Password and Google sign-in. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | **Yes** | Firebase project ID | `src/lib/firebase.ts`, `src/backend/auth/firebaseAuth.ts` | Client init and default `aud`/`iss` project ID for RS256 ID token verification. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | **Yes** (client config) | `<project>.appspot.com` | `src/lib/firebase.ts` | Standard Firebase web config field (cloud photo uploads are not implemented yet). |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | **Yes** (client config) | Numeric sender ID | `src/lib/firebase.ts` | Standard Firebase web config field. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | **Yes** (client config) | Firebase app ID | `src/lib/firebase.ts` | Standard Firebase web config field. |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Optional | Analytics measurement ID | `src/lib/firebase.ts` | Optional Firebase Analytics identifier. |
| `FIREBASE_PROJECT_ID` | Optional | Falls back to `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `src/backend/auth/firebaseAuth.ts` | Explicit server-side override for RS256 Firebase ID token verification. |
| `OFFICER_ALLOWED_EMAILS` | **Yes** (for `/officer`) | Comma-separated email list (empty = fail-closed) | `src/backend/auth/firebaseAuth.ts` | Grants `OFFICER` role on verified emails; re-checked live on every request. |
| `SESSION_COOKIE_SECRET` | **Yes** (prod) | Random 64-character hex string (`>= 32` chars) | `src/backend/auth/firebaseAuth.ts` | HMAC-SHA256 secret signing the `HttpOnly` `nextciv_session` cookie. Required in `production`; dev uses an ephemeral in-memory secret if unset. |
| `TRUST_PROXY` | Optional | `false` (`true` or `1` enables proxy IP parsing) | `src/backend/security/rateLimit.ts` | Enables reading rightmost `X-Forwarded-For` / `X-Forwarded-Host` only behind a trusted reverse proxy. |
| `VERCEL` | Platform-set | Set automatically by Vercel | `src/backend/security/rateLimit.ts` | Automatically enables trusted proxy IP resolution on Vercel deployments. |
| `NODE_ENV` | Runtime-set | `development` / `production` / `test` | `src/backend/auth/firebaseAuth.ts`, `src/proxy.ts` | Controls fail-closed `SESSION_COOKIE_SECRET`, `Secure` cookie flag, and HSTS header behavior. |

## 3. Google Gemini AI & `pgvector` RAG

| Variable | Required | Default / Format | Where Used | Purpose |
|---|---|---|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` | **Yes** (for AI/RAG) | Gemini API key (server-side only) | `src/app/api/intake/chat/route.ts`, `src/app/api/evidence/analyze/route.ts`, `src/app/api/officer/assistant/route.ts`, `src/backend/services/*`, `scripts/embed-grievance-history.mjs` | Server-side key for Gemini chat, suggestions, assistant, evidence analysis, and 768-dim embeddings. |
| `GEMINI_MODEL` | Optional | Example: `gemini-2.5-flash` | `src/app/api/intake/chat/route.ts`, `src/app/api/evidence/analyze/route.ts`, `src/app/api/officer/assistant/route.ts`, `src/backend/services/officerAgentService.ts`, `src/backend/services/officerSuggestionService.ts` | Selects the Gemini chat/generation model used by intake, officer suggestions, and assistant. |
| `GEMINI_EMBEDDING_MODEL` | Optional | `gemini-embedding-2` | `src/backend/services/ragEmbedding.ts`, `scripts/embed-grievance-history.mjs` | Selects the 768-dim embedding model (`gemini-embedding-2` default; `gemini-embedding-001` also handled with `taskType` + L2 normalization). |
| `DUPLICATE_MIN_SIMILARITY` | Optional | `0.88` (valid range `(0, 1]`) | `src/backend/services/complaintIntelligenceService.ts` | Cosine similarity threshold for suggesting open-case duplicates (combined with same category or same area). |
| `DUPLICATE_TIME_WINDOW_DAYS` | Optional | `30` (integer `1..365`) | `src/backend/services/complaintIntelligenceService.ts` | Lookback window in days when searching open complaints for duplicate suggestions. |

## 4. Transactional Email & Outbound Webhooks

| Variable | Required | Default / Format | Where Used | Purpose |
|---|---|---|---|---|
| `RESEND_API_KEY` | Optional | Resend REST API key | `src/backend/services/emailService.ts` | Sends real email updates for verified, non-sensitive complaints. Fails gracefully (`NOT_CONFIGURED`) if unset. |
| `RESEND_FROM_EMAIL` | Optional | `NEXTCIV <onboarding@resend.dev>` | `src/backend/services/emailService.ts` | Verified sender address passed to Resend. |
| `DEMO_WEBHOOK_URL` | Optional | HTTPS endpoint URL (e.g., n8n / Zapier / webhook.site) | `src/backend/services/notificationOutboxService.ts` | Dispatches live non-PII outbound webhooks (skipped on sensitive cases). Logged as simulated if unset. |

## 5. Observability (Langfuse OTel HTTP)

| Variable | Required | Default / Format | Where Used | Purpose |
|---|---|---|---|---|
| `LANGFUSE_PUBLIC_KEY` | Optional | Langfuse public key | `src/backend/observability/langfuse.ts` | Auth pair for OTel trace export (redacted; sensitive cases fully withheld). |
| `LANGFUSE_SECRET_KEY` | Optional | Langfuse secret key | `src/backend/observability/langfuse.ts` | Secret key enabling Langfuse export (disabled when unset). |
| `LANGFUSE_PROJECT_ID` | Optional | Langfuse project ID | `src/backend/observability/langfuse.ts` | Optional Langfuse v4 ingestion & deep trace link support. |
| `LANGFUSE_BASE_URL` | Optional | `https://cloud.langfuse.com` | `src/backend/observability/langfuse.ts` | Langfuse server base URL. |
| `LANGFUSE_HOST` | Optional | Fallback alias for `LANGFUSE_BASE_URL` | `src/backend/observability/langfuse.ts` | Legacy alias supported if `LANGFUSE_BASE_URL` is unset. |

## 6. Speech-to-Text (`stt-server/` & `/api/intake/stt`)

| Variable | Required | Default / Format | Where Used | Purpose |
|---|---|---|---|---|
| `WHISPER_BASE_URL` | Optional | `http://127.0.0.1:8001/v1` | `src/app/api/intake/stt/route.ts` | OpenAI-compatible transcription API base URL (points to local `stt-server/` by default). |
| `WHISPER_MODEL` | Optional | `small` | `src/app/api/intake/stt/route.ts`, `stt-server/app.py` | Whisper model name sent to STT and loaded by `faster-whisper`. |
| `WHISPER_API_KEY` | Optional | Unset (not required for local server) | `src/app/api/intake/stt/route.ts` | Optional Bearer token if using a hosted OpenAI-compatible STT provider. |
| `STT_LOG_LEVEL` | Optional | Python service default | `stt-server/app.py` | Controls log verbosity for the local FastAPI `faster-whisper` server. |
| `STT_MAX_AUDIO_BYTES` | Optional | `5 MB` default | `stt-server/app.py` | Maximum uploaded audio payload size accepted by `stt-server/`. |
| `STT_MAX_AUDIO_SECONDS` | Optional | `60` seconds default | `stt-server/app.py` | Maximum audio duration accepted by `stt-server/`. |

## 7. `.env.example` Placeholders Not Currently Read at Runtime

| Variable | Note |
|---|---|
| `NEXTCIV_RATE_LIMIT_WINDOW_SEC` | Listed in `.env.example`, but `src/backend/security/rateLimit.ts` currently uses fixed defaults from `src/backend/config/temporaryIntakePolicy.ts` (`60` seconds). |
| `NEXTCIV_RATE_LIMIT_CHAT_MAX` | Listed in `.env.example`, but `src/backend/security/rateLimit.ts` currently uses `INTAKE_LIMITS.rateLimitChatMaxRequests` (`20`). |

> Edge Neural TTS (`msedge-tts`) requires **no** environment variables or API keys.
