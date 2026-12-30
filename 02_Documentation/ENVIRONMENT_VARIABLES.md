# Environment Variables Reference

Configure these inside `01_Source_Code/Frontend/.env.local` (starting from `01_Source_Code/Frontend/.env.example`) and optionally inside the shell running `01_Source_Code/Backend/stt-server/`. **Never commit `.env`, `.env.local`, or secret values.**

## Database & Runtime

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Server / CLI | Yes | PostgreSQL connection string (`pgvector` extension required) used by Prisma 7, `pg`, and loader scripts. |
| `NODE_ENV` | Runtime | Auto | Controls fail-closed `SESSION_COOKIE_SECRET` enforcement and `Secure` cookie flags in `production`. |
| `VERCEL` | Runtime | Auto | Signals Vercel proxy environment for client IP extraction. |
| `TRUST_PROXY` | Server | No | Set to `"true"` only behind a trusted reverse proxy that appends client IPs to `X-Forwarded-For` (reads rightmost hop). |

## Authentication & Security

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Client | Yes (Auth) | Firebase web app API key. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Client | Yes (Auth) | Firebase Authentication domain. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Client & Server fallback | Yes (Auth) | Firebase project ID (also fallback for RS256 ID token verification). |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Client | Auth config | Firebase project storage bucket identifier. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Client | Auth config | Firebase messaging sender ID. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Client | Auth config | Firebase web app ID. |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Client | Optional | Firebase analytics measurement ID. |
| `FIREBASE_PROJECT_ID` | Server | Optional | Overrides `NEXT_PUBLIC_FIREBASE_PROJECT_ID` when verifying Firebase RS256 ID tokens on the server. |
| `OFFICER_ALLOWED_EMAILS` | Server | Yes (Officer Portal) | Comma-separated allowlist of verified officer emails. Empty = fail-closed (no officer access). |
| `SESSION_COOKIE_SECRET` | Server | Yes in `production` | Random 64-character hex secret used to HMAC-SHA256 sign `nextciv_session` HttpOnly cookies (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). |

## AI, Embeddings & Duplicate Detection

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Server / CLI | Yes (AI/RAG) | Gemini API key for chat intake, officer suggestions, officer assistant, and `pgvector` embeddings. |
| `GEMINI_MODEL` | Server | Recommended | Chat/reasoning model identifier (default example: `gemini-2.5-flash`). |
| `GEMINI_EMBEDDING_MODEL` | Server / CLI | Recommended | Embedding model producing 768-dimension vectors (default: `gemini-embedding-2`). |
| `DUPLICATE_MIN_SIMILARITY` | Server | Optional | Cosine similarity threshold for suggesting duplicates (default: `0.88`). Suggest-only; never auto-merges. |
| `DUPLICATE_TIME_WINDOW_DAYS` | Server | Optional | Maximum age window in days for duplicate candidate matching (default: `30`). |

## Speech-to-Text (`01_Source_Code/Backend/stt-server`)

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `WHISPER_BASE_URL` | Frontend Server | Optional (Voice) | Base URL of OpenAI-compatible STT endpoint (default: `http://127.0.0.1:8001/v1`). |
| `WHISPER_MODEL` | Both | Optional | Whisper model name (`small` default; loaded CPU `int8`). |
| `WHISPER_API_KEY` | Frontend Server | Optional | Not required for local `faster-whisper`; used only if pointing to an authenticated OpenAI-compatible STT host. |
| `STT_LOG_LEVEL` | STT Server | Optional | Python logging level (`INFO` default). |
| `STT_MAX_AUDIO_BYTES` | STT Server | Optional | Upload size limit in bytes (default: `5242880` = 5 MB). |
| `STT_MAX_AUDIO_SECONDS` | STT Server | Optional | Max audio duration in seconds (default: `65`). |

## Optional Integrations (Email, Webhooks, Observability)

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `RESEND_API_KEY` | Server | Optional | Resend API key for real transactional emails on verified, non-sensitive updates. Fails gracefully when unset. |
| `RESEND_FROM_EMAIL` | Server | Optional | Verified sender address (example: `NEXTCIV <onboarding@resend.dev>`). |
| `DEMO_WEBHOOK_URL` | Server | Optional | Target HTTPS endpoint (n8n / Zapier / webhook.site) for non-PII outbound tool webhooks. Always skipped for sensitive cases. |
| `LANGFUSE_PUBLIC_KEY` | Server | Optional | Langfuse public key for OTel tracing. |
| `LANGFUSE_SECRET_KEY` | Server | Optional | Langfuse secret key for OTel tracing. |
| `LANGFUSE_PROJECT_ID` | Server | Optional | Langfuse project ID used to build trace links. |
| `LANGFUSE_BASE_URL` | Server | Optional | Langfuse ingestion base URL (default: `https://cloud.langfuse.com`). |
| `LANGFUSE_HOST` | Server | Optional | Alternate Langfuse host alias checked if `LANGFUSE_BASE_URL` is unset. |

## Present in `.env.example` as Legacy Placeholders

| Variable | Notes |
| --- | --- |
| `NEXTCIV_RATE_LIMIT_WINDOW_SEC` | Listed in `.env.example` for reference; active sliding-window limits are configured directly in route calls and `temporaryIntakePolicy.ts`. |
| `NEXTCIV_RATE_LIMIT_CHAT_MAX` | Listed in `.env.example` for reference; not dynamically read by `rateLimit.ts`. |
