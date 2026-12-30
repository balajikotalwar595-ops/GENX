# Presentation (`05_Presentation/`)

Place your final submission slide deck (`.pptx` or `.pdf`) in this folder. No slide deck file is currently committed on this branch.

## Suggested Slide Outline

1. **Problem Statement:** Informal multilingual citizen complaints, silent duplicate drops, missed SLAs, and unsafe automated closures.
2. **NEXTCIV Solution Overview:** Citizen Portal + Officer Operations Portal + Policy-first AI intelligence.
3. **Architecture:** Next.js 16 App Router (`01_Source_Code/Frontend`), PostgreSQL + `pgvector` HNSW, Gemini via Vercel AI SDK, local `faster-whisper` STT (`01_Source_Code/Backend/stt-server`).
4. **The 6 Core Capabilities:**
   - 01 Multilingual Voice/Text Intake (`en`, `hi`, `mr`)
   - 02 Versioned CSV Policy Guard & Sensitive Case Masking
   - 03 Case Memory (`pgvector` RAG over 800 `GrievanceHistory` rows)
   - 04 Duplicate Grouping into Incidents (Zero Silent Drops)
   - 05 Predictive SLA Turnaround & Chronic Recurrence Detection
   - 06 Action Tools, Officer AI Assistant & Append-Only Audit Trail
5. **Security & Trust:** RS256 Firebase verification, HMAC `HttpOnly` sessions, `404` IDOR protection, Devanagari PII redaction, append-only PostgreSQL audit triggers.
6. **Live Demo & Future Roadmap:** Honest gaps (`02_Documentation/INCOMPLETE_FEATURES.md`) and cloud scaling plan.
