# Demo Guide (`03_Demo/`)

Recommended 3-scenario walkthrough for HackFusion evaluation:

1. **Routine Civic Complaint (End-to-End Intake → RAG → SLA → Action)**
   - Sign in as a Citizen, visit `/complaints/new`, submit via AI intake or manual form in English, Hindi, or Marathi (using voice via `01_Source_Code/Backend/stt-server/` or text).
   - Confirm the unified anonymous ticket ID (`[STATE]-[DISTRICT]-[AREA]-[YEAR]-[CODE4]`), active policy assignment, and top-5 historical RAG matches.
   - Sign in as an allowlisted Officer, open `/officer/grievances/[id]`, inspect AI suggestions, run agent actions (`assignDepartment`, `checkSla`, `sendMockWebhook`), and verify the immutable `AiAuditLog` trail.
2. **Sensitive / Identity-Hiding Case (Fail-Closed Policy Guard)**
   - Submit a harassment/bribe/corruption complaint (`C017` / `sensitive=true` / `identityHiding=true`).
   - Confirm mandatory `needsHumanReview`, `112` emergency message for emergency keywords, and verify sensitive text is masked in officer tools, LLM prompts, emails, and webhooks.
3. **Duplicate Detection & Grouping (Zero Silent Drops)**
   - Submit two similar water-supply complaints in the same taluka within `DUPLICATE_TIME_WINDOW_DAYS`.
   - In `/officer/grievances/[id]` or `/officer/incidents`, approve the duplicate suggestion to link both complaints under one `Incident` (`INC-2026-xxxx`) while keeping every citizen's individual unified ID and persisted notifications intact.

## Screenshots

Store demo screenshots inside [`Screenshots/`](Screenshots/README.md). No screenshots have been fabricated or bundled in this branch.
