# Architecture & the 6 Core Capabilities

NEXTCIV is a **Community Impact Intelligence Platform** implemented as a single Next.js 16 (App Router) full-stack application (`01_Source_Code/Frontend/`) paired with an optional local Python `faster-whisper` Speech-to-Text microservice (`01_Source_Code/Backend/stt-server/`).

## High-Level Stack

- **Web & API:** Next.js 16.5.3 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS v4
- **Database:** PostgreSQL + `pgvector` (768-dim cosine HNSW indexes) via Prisma 7.10.1 (`@prisma/adapter-pg`)
- **Auth & Security:** Firebase client sign-in + server-side RS256 ID token verification, HMAC-SHA256 `HttpOnly` `nextciv_session` cookie, live `OFFICER_ALLOWED_EMAILS` allowlist, owner checks (`404` on foreign access), CSRF Origin/Sec-Fetch-Site verification, Devanagari-aware PII redaction, append-only audit log triggers
- **AI / Voice:** Vercel AI SDK + Google Gemini (`GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`), local `faster-whisper` OpenAI-compatible STT (`en`, `hi`, `mr`), Edge Neural TTS (`msedge-tts`) with browser `speechSynthesis` fallback
- **Maps & Email:** MapLibre GL (`maplibre-gl`) for location previews/hotspots; Resend (`RESEND_API_KEY`) for optional transactional email

---

## Mapping of the 6 Core Capabilities

### 01 — Conversational Intake (Voice + Text, Multilingual)
- **What it does:** Guided AI intake alongside manual form submission sharing one state; accepts messy informal complaints in English (`en`), Hindi (`hi`), and Marathi (`mr`), asks one clarifying question at a time (up to 4 questions with radio quick replies), supports local Whisper STT with editable transcript and Edge Neural TTS playback, handles opt-in geolocation, and enforces a citizen confirmation gate before submission.
- **Where implemented:**
  - UI: `01_Source_Code/Frontend/src/app/complaints/new/page.tsx`, `01_Source_Code/Frontend/src/components/citizen/ComplaintIntakeShell.tsx`, `SubmitComplaintForm.tsx`, `useVoiceRecorder.ts`, `useIntakeTts.ts`, `AiMessageActions.tsx`
  - APIs: `01_Source_Code/Frontend/src/app/api/intake/chat/route.ts`, `stt/route.ts`, `tts/route.ts`, `sessions/route.ts`, `sessions/[id]/route.ts`
  - Services: `01_Source_Code/Frontend/src/backend/services/intakePrompt.ts`, `intakeTools.ts`, `intakeSessionService.ts`
  - STT Backend: `01_Source_Code/Backend/stt-server/app.py` (FastAPI + `faster-whisper`, CPU `int8`, `127.0.0.1:8001`, `task="transcribe"` with Devanagari script anchors)
  - Localization: `01_Source_Code/Frontend/src/i18n/messages/{en,hi,mr}.json` (`satisfies Messages` parity), `src/i18n/policyLabels.ts`

### 02 — Safety & Policy Enforcement (Source of Truth)
- **What it does:** Enforces versioned CSV policy sheets (`V1`–`V4`) as server-side ground truth; validates and atomically activates versions while rejecting all 4 `invalid_V3` fixtures (`duplicate_id.csv`, `unknown_department.csv`, `unknown_field.csv`, `unsafe_closure.csv`); flags emergencies (`112` guidance), low confidence, and sensitive/identity-hiding cases (`sensitive=true`, `identityHiding=true`, `C017`) for mandatory human review. Sensitive cases are masked from LLMs/webhooks and AI can never auto-close, reject, or merge.
- **Where implemented:**
  - Datasets: `01_Source_Code/Frontend/data/V1..V4/` and `data/invalid_V3/`
  - CLI Loader: `01_Source_Code/Frontend/scripts/load-policy.mjs`
  - Services: `01_Source_Code/Frontend/src/backend/services/intakePolicyGate.ts`, `policyActivationService.ts`, `policyOptionsService.ts`, `agentPolicyGuard.ts`
  - Security & Privacy: `01_Source_Code/Frontend/src/backend/security/piiRedactor.ts` (Devanagari digit normalization, phone/Aadhaar/PAN/coords/email/self-intro name redaction), `sensitiveMasking.ts`, `fileMagic.ts`
  - APIs & UI: `01_Source_Code/Frontend/src/app/api/policy/options/route.ts`, `api/officer/policies/route.ts`, `api/officer/policies/activate/route.ts`, `src/app/officer/policies/page.tsx`

### 03 — Case Memory (RAG via `pgvector`)
- **What it does:** Generates 768-dimension Gemini embeddings (`gemini-embedding-2`) for the 800 `GrievanceHistory` records and incoming complaints, indexes them with PostgreSQL HNSW cosine indexes, retrieves top-5 similar historical cases as explainable context, and supplies redacted retrieved cases to the officer AI suggestion and Officer AI Assistant (citing retrieved IDs only).
- **Where implemented:**
  - Schema & Migration: `01_Source_Code/Frontend/prisma/schema.prisma`, `prisma/migrations/20261230072500_add_versioned_policy_and_pgvector/`, `20261231030000_add_security_p3_indexes_and_audit_triggers/`
  - Embedding Script: `01_Source_Code/Frontend/scripts/embed-grievance-history.mjs`
  - Services: `01_Source_Code/Frontend/src/backend/services/ragEmbedding.ts`, `ragSearchService.ts`, `complaintIntelligenceService.ts`, `officerSuggestionService.ts`
  - APIs: `01_Source_Code/Frontend/src/app/api/rag/similar/route.ts`, `api/officer/grievances/[id]/ai-suggestion/route.ts`, `api/officer/assistant/route.ts`

### 04 — Duplicate Detection & Grouping (Zero Silent Drops)
- **What it does:** Combines cosine semantic similarity (`DUPLICATE_MIN_SIMILARITY`, default `0.88`), same category or same taluka/area requirement, and configurable time window (`DUPLICATE_TIME_WINDOW_DAYS`, default `30`) to propose duplicate candidates. Officers approve/reject links to persistent `Incident` / `IncidentComplaint` records without merging or deleting individual unified citizen IDs (`MH-NAN-VIS-2026-XXXX`). Persists citizen notifications (`CitizenNotification`) on submit, assignment, incident link, status change, and escalation.
- **Where implemented:**
  - Services: `01_Source_Code/Frontend/src/backend/services/complaintId.ts`, `complaintService.ts`, `duplicateDecisionService.ts`, `notificationOutboxService.ts`, `officerService.ts`
  - APIs: `01_Source_Code/Frontend/src/app/api/complaints/route.ts`, `api/officer/duplicates/[suggestionId]/decision/route.ts`, `api/notifications/route.ts`, `api/notifications/[id]/read/route.ts`
  - UI: `01_Source_Code/Frontend/src/app/officer/incidents/page.tsx`, `officer/incidents/[id]/page.tsx`, `src/app/notifications/page.tsx`, `src/app/track/page.tsx`

### 05 — Predictive Intelligence (Proactive SLA Breach Escalation)
- **What it does:** Computes real SQL aggregations from the 800 `GrievanceHistory` rows (average turnaround vs configured SLA days and breach rate per department and category), scores open-case breach risk (`LOW` / `MEDIUM` / `HIGH`), detects chronic recurrence hotspots (`>= 3` combined history + open complaints by taluka + category), and runs an idempotent proactive SLA sweep (`SLA_REMINDER` inside 24h, `L1`/`L2` escalations with `triggerKey` suppression).
- **Where implemented:**
  - Services: `01_Source_Code/Frontend/src/backend/services/predictiveSlaService.ts`, `agentPolicyGuard.ts`
  - APIs: `01_Source_Code/Frontend/src/app/api/officer/sla/sweep/route.ts`, `api/officer/grievances/[id]/demo-time/route.ts`
  - UI: `01_Source_Code/Frontend/src/app/officer/sla/page.tsx`, `officer/hotspots/page.tsx`, `officer/departments/page.tsx`

### 06 — Real-World Action (Tool Use, Assistant & Notifications)
- **What it does:** Provides both the grievance-level officer agent (`assignDepartment`, `checkSla`, `escalate`, `sendMockWebhook`) and the upgraded full-height Officer AI Assistant (`/officer/assistant`) with persistent PostgreSQL chat history (`OfficerChatSession`), streaming NDJSON, 5 read-only tools (`searchSimilarCases`, `getCaseDetails`, `getSlaStatus`, `listOverdueCases`, `listDuplicateSuggestions`), and 3 explicit confirmation-gated action tools (`sendMockWebhook`, `escalate`, `runSlaSweep`). Policy code (never the LLM) authorizes every action; sensitive cases remain masked. Every tool call logs as `AI_SYSTEM` to append-only `AiAuditLog` with a `traceId`. Optional real transactional email sends through Resend (`emailService.ts`) only for verified non-sensitive recipients.
- **Where implemented:**
  - Services: `01_Source_Code/Frontend/src/backend/services/officerAgentService.ts`, `officerAssistantTools.ts`, `officerChatSessionService.ts`, `emailService.ts`
  - APIs: `01_Source_Code/Frontend/src/app/api/officer/grievances/[id]/agent-actions/route.ts`, `api/officer/assistant/route.ts`, `api/officer/assistant/confirm-action/route.ts`, `api/officer/assistant/sessions/route.ts`, `sessions/[id]/route.ts`
  - UI: `01_Source_Code/Frontend/src/app/officer/assistant/page.tsx`, `src/components/officer/OfficerAssistantView.tsx`, `OfficerIntelligencePanel.tsx`
  - Observability: `01_Source_Code/Frontend/src/backend/observability/langfuse.ts`
