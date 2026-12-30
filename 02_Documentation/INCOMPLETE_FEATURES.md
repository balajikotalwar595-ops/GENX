# Honest List of Incomplete, Mock, or Local-Only Features

To keep technical claims accurate for reviewers and judges, the following items are **not** production-complete in the current codebase:

| Area | Current Status | Details |
| --- | --- | --- |
| **Photo/File Storage Upload** | Metadata only / No cloud bucket | Intake accepts up to 4 JPG/PNG/WebP images for preview and magic-byte/EXIF analysis, but images are **not** uploaded to object storage (S3/GCS/Firebase Storage) and are **not** sent to the LLM for vision inspection. |
| **WhatsApp Delivery** | Simulated only | `SimulatedNotificationLog` records simulated notification payloads; there is no live WhatsApp Business API integration. |
| **Outbound Action Webhooks** | Optional / Demo endpoint | `sendMockWebhook` dispatches to `DEMO_WEBHOOK_URL` when configured, or records a local mock dispatch when unset. Sensitive cases are always withheld. |
| **Transactional Email (Resend)** | Optional / Free-tier gated | Sends live email only when `RESEND_API_KEY` and `RESEND_FROM_EMAIL` are configured, the recipient's `emailVerified` is `true`, and the case is non-sensitive; otherwise skipped or fails gracefully. |
| **Rate Limiting** | Single-instance in-memory | `src/backend/security/rateLimit.ts` uses an in-memory `Map` per Node process (not backed by Redis/Upstash). Sufficient for local/single-node demos, not multi-region serverless scaling. |
| **Voice STT Server** | Local CPU sidecar | `01_Source_Code/Backend/stt-server/` runs `faster-whisper` (`small`, CPU `int8`) locally on `127.0.0.1:8001` with no API key. It is not hosted as a separate cloud GPU service. |
| **Edge Neural TTS** | Unofficial package dependency | Uses `msedge-tts` server-side with browser `speechSynthesis` as fallback if the upstream Microsoft Edge endpoint rate-limits or is unavailable. |
| **Langfuse Observability** | Optional OTel export | Disabled when `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` are unset; trace URLs require `LANGFUSE_PROJECT_ID`. |
| **Officer Portal Static/Illustrative Sections** | Mixed DB + mock UI labels | Core grievance queues, incidents, policies, SLA sweeps, notifications, audit logs, and assistant history read PostgreSQL; certain prototype profile/sidebar labels remain marked as mock in the UI (`Officer Desk (Mock)`). |
| **Automated UI / Browser E2E Suite** | Unit/integration tests only | Vitest covers 19 security, policy, SLA, masking, and session-ownership tests. There is no Playwright/Cypress CI suite yet. |
| **Demo Screenshots & Slide Deck** | Placeholders | `03_Demo/Screenshots/` and `05_Presentation/` contain README guides only — screenshots and presentation slides must be added manually before final submission. |
| **Rate Limit Env Vars** | Declared in `.env.example` only | `NEXTCIV_RATE_LIMIT_WINDOW_SEC` and `NEXTCIV_RATE_LIMIT_CHAT_MAX` appear as comments/placeholders in `.env.example`, while active limits are currently defined per route and in `temporaryIntakePolicy.ts`. |
