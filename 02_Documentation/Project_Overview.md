# NEXTCIV — Project Overview

## Problem Statement

Municipal grievance portals frequently suffer from three systemic failures:
1. **High intake friction:** Citizens struggle to categorize informal, mixed-language (English/Hindi/Marathi) complaints or choose the right department.
2. **Unsafe automation & silent drops:** Naive AI triage risks leaking sensitive reports (e.g., harassment or bribery), auto-closing protected complaints, or silently merging duplicate reports so individual citizens lose tracking visibility.
3. **Reactive SLA handling:** Supervisors discover overdue bottlenecks only after deadlines breach, without historical turnaround context or cross-complaint incident visibility.

## Solution

NEXTCIV (**Community Impact Intelligence Platform**) addresses these gaps with a policy-first, human-in-the-loop architecture:

1. **Multilingual Voice + Text Intake (`/complaints/new`)**
   - Supports English (`en`), Hindi (`hi`), and Marathi (`mr`) via guided single-question chat or direct manual form entry sharing one state.
   - Local `faster-whisper` transcription (`task="transcribe"`, Devanagari output preserved) lets citizens review and edit transcripts before sending.
   - Deterministic rule-based emergency detection immediately instructs citizens to call **`112`** in their language for fire, electric shock, injury, or violence without relying solely on the LLM.
   - Citizens always review and confirm the draft before ticket creation.

2. **Source-of-Truth Versioned Policy Engine (`V1`–`V4`)**
   - Policy snapshots (`department_directory.csv`, `grievance_category_master.csv`, `local_rules.csv`, `fields.csv`) are validated atomically before activation.
   - Sensitive, `identity_hiding`, or `auto_resolution_allowed=False` categories (e.g., `C017`) always require human review and cannot be auto-closed or masked-bypassed by either the LLM or a bad policy file.
   - Re-evaluating open cases on policy activation preserves original submission dates, unified ticket IDs, and prior decision logs.

3. **Case Memory RAG & Non-Destructive Duplicate Grouping**
   - 800 synthetic historical grievances are embedded (768-dim `gemini-embedding-2`) into PostgreSQL `pgvector` with HNSW cosine indexes.
   - Each new complaint retrieves top-5 similar historical precedents and checks open complaints within a configurable similarity threshold (`0.88`) and time window (`30` days), requiring **same category or same area** in addition to cosine similarity.
   - Duplicate suggestions are never silently merged; officers explicitly approve or reject links into real `Incident` / `IncidentComplaint` records while every citizen keeps their own unified ticket ID (`[STATE]-[DISTRICT]-[AREA]-[YEAR]-[CODE4]`) and receives individual `CitizenNotification` updates.

4. **Predictive SLA & Policy-Guarded Officer Action**
   - Real SQL aggregations over `GrievanceHistory` compute average actual turnaround vs configured SLA days and historical breach rates per department and category.
   - Open cases receive `LOW` / `MEDIUM` / `HIGH` breach risk scores and chronic recurrence hotspot detection (`>= 3` reports per taluka + category).
   - Officers can trigger idempotent SLA sweeps (`SLA_REMINDER` within 24h, `L1`/`L2` `SLA_ESCALATION` with per-deadline trigger keys), real Resend emails (for verified non-sensitive citizens), optional outbound webhooks (`DEMO_WEBHOOK_URL`), and confirmation-gated tools inside the persistent **Officer AI Assistant** (`/officer/assistant`).

5. **Security, Privacy & Immutable Auditing**
   - Server-side Firebase RS256 ID token verification + HMAC-signed `HttpOnly` session cookies + live `OFFICER_ALLOWED_EMAILS` allowlist.
   - Strict owner isolation (`404` on foreign access to complaints, chats, notifications), CSRF checks, magic-byte file verification, Devanagari-aware PII redaction (phones, Aadhaar, PAN, GPS, names), and PostgreSQL append-only triggers blocking `UPDATE`/`DELETE` on `AiAuditLog` and `PolicyActivationLog`.

## Key User Flows

### Citizen
1. Sign in via Firebase Auth (Email/Password or Google) at `/login`.
2. Open `/complaints/new`, speak or type in `en` / `hi` / `mr` (or switch to Manual form), optionally attach photo metadata and click-triggered GPS, review the draft, and submit.
3. Receive a unified privacy-safe ID (e.g., `MH-NAN-VIS-2026-A7K2`), track status at `/track`, receive persisted updates at `/notifications`, and soft-withdraw if needed.

### Officer
1. Sign in with a verified email listed in `OFFICER_ALLOWED_EMAILS`.
2. Review KPIs, hotspots, predictive SLA bottlenecks, and department performance on `/officer`.
3. Open a case (`/officer/grievances/[id]`) to view policy routing, due date, human-review flags, collapsible similar-complaints accordion, duplicate approval/rejection, AI suggestion (cited IDs only), agent actions with Email status pill, and demo time-offset SLA control.
4. Activate new policy versions (`V1`–`V4`) or test rejecting `invalid_V3` files on `/officer/policies` while keeping the active version untouched.
5. Chat with `/officer/assistant` for case summaries, RAG history lookup, overdue/duplicate queries, and confirmation-gated action tools with persisted per-officer chat history.

## Scope Honesty

This project is a HackFusion 4.0 full-stack prototype using synthetic Nanded district data (`data/`). Cloud photo blob storage, live WhatsApp API integration, citizen profile backend persistence, and distributed Redis rate limiting are not yet implemented; see [README.md](README.md#incomplete-features--known-limitations-honest-status) for the full list.
