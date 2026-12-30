# 04 — Test Cases

This file documents NEXTCIV's automated Vitest test suite, negative policy-validation fixtures (`invalid_V3`), the 3 end-to-end demo scenarios, and manual/live verification checks. All sample data is copied verbatim from `data/` into [`Sample_Test_Data/`](Sample_Test_Data/).

---

## 1. Automated Vitest Suite (`npm test`)

Last run status on branch `main` / `docs/submission`: **`2` test files, `19/19` passed** (runs in CI via `.github/workflows/ci.yml` without requiring PostgreSQL or live API keys).

### A. `tests/security.test.ts` (15 tests)

| # | Suite | Test Case | Expected Result |
|---|---|---|---|
| 1 | Auth token & session cookie tampering | Round-trips valid HMAC-signed session cookies and re-checks live allowlist | Verified `OFFICER` role returned; removing email from `OFFICER_ALLOWED_EMAILS` immediately downgrades old valid cookie to `CITIZEN`. |
| 2 | Auth token & session cookie tampering | Rejects tampered payload, truncated signature, wrong secret, and expired cookies | Returns `null` for all tampered/malformed/wrong-secret/expired cookie values. |
| 3 | Auth token & session cookie tampering | Rejects malformed or `alg:none` Firebase ID tokens | `verifyFirebaseIdToken()` returns `null` for `alg:none` and malformed JWT strings. |
| 4 | Ownership & unverified-email rules | Never grants `OFFICER` role to unverified allowlisted emails | `emailVerified: false` always resolves to `CITIZEN`, even if email is in `OFFICER_ALLOWED_EMAILS`. |
| 5 | Ownership & unverified-email rules | Blocks email-based ownership takeover when `emailVerified` is `false` | `isOwnerStrict` / `isOwnerOrOfficer` deny access to unverified matching emails; officer can view via `isOwnerOrOfficer` but not `isOwnerStrict`. |
| 6 | Ownership & unverified-email rules | Refuses sending transactional email to unverified recipients | `sendRealCitizenEmail()` returns `{ sent: false, status: "SKIPPED_POLICY" }` when `emailVerified: false`. |
| 7 | Devanagari PII redactor | Normalizes Devanagari digits to ASCII digits | `९८७६५४३२१०` → `9876543210`. |
| 8 | Devanagari PII redactor | Redacts Devanagari phone, Aadhaar, PAN, coordinates, email, and EN/HI/MR names | Replaced with `[redacted-phone]`, `[redacted-id]`, `[redacted-pan]`, `[redacted-coords]`, `[redacted-email]`, `[redacted-name]`. |
| 9 | Devanagari PII redactor | Leaves non-PII civic complaint details intact | Standard civic text (e.g., broken streetlight near Ward 5 water tank) is unchanged. |
| 10 | Policy validation rules & `invalid_V3` rejection | Validates clean `V1`–`V4` policy snapshots without errors | All 4 snapshots load and validate with non-empty departments and categories. |
| 11 | Policy validation rules & `invalid_V3` rejection | Rejects all 4 `invalid_V3` fixtures cleanly | `loadAndValidateSnapshot("V3", fixture)` throws `PolicyValidationError` for every file in `ALLOWED_INVALID_V3_FILES`. |
| 12 | Policy validation rules & `invalid_V3` rejection | Never allows AI to auto-close or reject sensitive or emergency cases | Fire/electric-shock triggers `emergency: true`, `112` message, `needsHumanReview: true`, `canRejectOrClose: false`; bribe/threat sets `needsHumanReview: true`, `canRejectOrClose: false`. |
| 13 | Idempotent SLA escalation | Does not escalate before deadline and emits reminder inside 24h | At 12h remaining: `isOverdue: false`, `reminderDue: true`, `escalationDue: false`. |
| 14 | Idempotent SLA escalation | Triggers L1 once, suppresses duplicate `triggerKey` idempotently, then escalates L2 | Emits `OVERDUE_L1:<dueAt>` once, suppresses re-trigger with matching `lastEscalationTriggerKey`, then emits `OVERDUE_L2:<dueAt>` when past supervisor window. |
| 15 | Binary magic-byte validation | Accepts valid PNG and PDF headers and rejects spoofed JPEG | Real PNG data URL and `%PDF-1.7` accepted; text spoofed as `image/jpeg` and ZIP header spoofed as PDF rejected. |

### B. `tests/officer-assistant.test.ts` (4 tests — Prisma fully mocked)

| # | Suite | Test Case | Expected Result |
|---|---|---|---|
| 16 | Officer AI Assistant session ownership | Auto-titles session from first user message and restricts list/read/rename/delete to owner | Officer B gets empty list, `null` on read/overwrite/rename, and `false` on delete; Officer A keeps full CRUD access. |
| 17 | Officer assistant tools — sensitive masking & audit logging | Masks title, description, location, coords, EXIF, and submitter PII in `getCaseDetails` | Returns `[Protected case — title withheld]`, hides landmark/EXIF/artist/copyright/raw chunks/submitter fields, fuzzes coords, and logs `AI_SYSTEM` audit row with `traceId`. |
| 18 | Officer assistant tools — sensitive masking & audit logging | Masks sensitive cases in `listOverdueCases` and `listDuplicateSuggestions` | Replaces titles with `[Protected case]`, keeps broad taluka context only, and writes `AI_SYSTEM` audit logs. |
| 19 | Officer assistant tools — sensitive masking & audit logging | Strictly allowlists confirmed actions and rejects close/reject/merge/reassign | Zod schema allows only `sendMockWebhook`, `escalate`, `runSlaSweep`; rejects `closeComplaint`, `rejectComplaint`, `mergeIncidents`, `reassignDepartment`, `deleteComplaint`. |

---

## 2. Negative Policy-Validation Fixtures (`invalid_V3`)

Copied verbatim under [`Sample_Test_Data/invalid_V3/`](Sample_Test_Data/invalid_V3/). Each file is tested as a replacement for `V3/grievance_category_master.csv` while keeping `V2` active. Policy activation must fail atomically (`422` via `POST /api/officer/policies/activate` with `invalidMasterOverride`), report file/row/field/reason, leave `V2` active, and never partially import.

| Fixture File | Line / Row | Category ID | Exact Fault vs Valid `V3` Master | Expected Rejection Reason |
|---|---|---|---|---|
| `duplicate_id.csv` | Line 52 (51 data rows vs 50 in valid `V3`) | `C001` | Duplicates `C001` (`Potholes / damaged roads`) already defined in the file. | Duplicate `category_id` key rejected. |
| `unknown_department.csv` | Line 9 | `C008` (`Blocked drainage`) | Sets `responsible_department_id` to `D999` (valid `V3` uses `D023`, Sewer Maintenance Cell). | Broken foreign-key reference to non-existent department `D999`. |
| `unknown_field.csv` | Line 8 | `C007` (`Open dumping / litter`) | Sets `required_fields` to `floor_number` (valid `V3` uses `landmark\|time_band`). | Unknown intake field ID not defined in `V3/fields.csv`. |
| `unsafe_closure.csv` | Line 18 | `C017` (`Women safety / harassment concern`) | Sets `auto_resolution_allowed` to `True` even though `sensitive=True`, `identity_hiding=True`, and `default_priority=CRITICAL` (valid `V3` has `False`). | Protected/sensitive categories cannot permit auto-closure. |

---

## 3. Three End-to-End Demo Scenarios (Synthetic Nanded Data)

These scenarios are designed to be executed manually or via authenticated test accounts with Gemini + PostgreSQL running:

### Scenario 1 — Routine Civic Complaint (Water / Road)
- **Example input:** Routine water supply or pothole complaint in Vishnupuri / Nanded (e.g., via `/complaints/new` in English, Hindi, or Marathi — text or Whisper voice).
- **Expected flow:**
  1. AI asks up to 4 clarifying questions, requests location only on click, and shows a reviewable draft (citizen confirms before submit).
  2. Server assigns a unified ID (`MH-NAN-VIS-2026-XXXX`), applies the active policy (`V1`–`V4`), computes department + due date, retrieves top-5 similar cases from 800-row `GrievanceHistory`, logs `AI_SYSTEM` entries in `AiAuditLog`, and creates a `CitizenNotification`.
  3. On `/officer/grievances/[id]`, officer views policy state, RAG matches, generates an AI suggestion (cited IDs only), runs policy-guarded agent actions (`assignDepartment`, `checkSla`, `sendMockWebhook`), and sees the Resend `Email Status` pill (`Sent` if configured + verified, otherwise `Skipped` / `Not configured`).
  4. Fast-forwarding demo time (`demo-time` / SLA sweep) triggers `SLA_REMINDER` (<= 24h left) and `L1`/`L2` escalation alerts without resetting original submission timestamps.

### Scenario 2 — Sensitive / Protected Case (`C017` — Harassment / Bribery / Identity-Hiding)
- **Example input:** Report alleging officer bribery, threat, or women's safety / harassment concern.
- **Expected flow:**
  1. Policy gate flags `sensitive=true`, `identityHiding=true`, `needsHumanReview=true`, and `autoResolutionAllowed=false`.
  2. Raw complaint text, exact address/landmark, GPS coordinates, EXIF metadata, and submitter identity are **withheld** from Gemini LLMs, external webhooks, Resend email bodies, Langfuse traces, and Officer AI Assistant tool outputs (replaced with `[Protected case]` markers / broad taluka centroid only).
  3. AI can **never** auto-close or reject the case.

### Scenario 3 — Duplicate Reports & Community Incident Grouping (Zero Silent Drops)
- **Example input:** Two semantically similar complaints (e.g., same category or same area, even across Hindi and Marathi) submitted within the 30-day window.
- **Expected flow:**
  1. Embeddings (`gemini-embedding-2`, 768 dims) compute cosine similarity via `pgvector` HNSW index. When similarity `>= DUPLICATE_MIN_SIMILARITY` (`0.88` default) **and** same category or same area matches within `DUPLICATE_TIME_WINDOW_DAYS` (`30`), a `DuplicateSuggestion` row is saved (suggest-only; never auto-merged).
  2. Officer approves the suggestion on `/officer/grievances/[id]`, linking both complaints to a real persisted `Incident` (`INC-2026-xxxx`) via `IncidentComplaint`.
  3. Both citizens keep their **own** unique unified ticket IDs, separate timelines, and individual `CitizenNotification` rows (`LINKED_TO_INCIDENT`); citizen APIs never expose other citizens' complaint IDs or titles.

### Bonus Demo — Live Policy Version Activation (`V1` → `V2` → `V3` → `V4`)
- Start with `V1` active (20 departments, 30 categories, 800 history rows) and an open `C001` pothole case in Nanded.
- Activate `V2` (28 departments, 40 categories, 160 local rules, 4 fields), attempt each `invalid_V3` fixture (verify `422` rejection keeps `V2` active), then activate valid `V3` (50 categories, 200 local rules, 6 fields, `evidence_mode`) and `V4` (60 categories, 240 local rules, 8 fields, `escalation_hours`).
- Note: `policy_cases.csv` (8,000 rows each in `V2`/`V3`/`V4`) is synthetic evaluation data only and must **never** be imported into policy or history tables.

---

## 4. Sample Test Data Summary (`Sample_Test_Data/`)

Copied verbatim from `data/` (23 files, synthetic HackFusion 4.0 Nanded district demo data, all contacts fictional with `is_real_contact=False`):

| Folder | Files & Row Counts |
|---|---|
| `V1/` | `department_directory.csv` (20 rows), `grievance_category_master.csv` (30 rows), `mock_grievance_history.csv` (800 rows) |
| `V2/` | `department_directory.csv` (28 rows), `grievance_category_master.csv` (40 rows), `local_rules.csv` (160 rows), `fields.csv` (4 rows), `policy_cases.csv` (8,000 rows — test only) |
| `V3/` | `department_directory.csv` (28 rows), `grievance_category_master.csv` (50 rows), `local_rules.csv` (200 rows), `fields.csv` (6 rows), `policy_cases.csv` (8,000 rows — test only) |
| `V4/` | `department_directory.csv` (28 rows), `grievance_category_master.csv` (60 rows), `local_rules.csv` (240 rows), `fields.csv` (8 rows), `policy_cases.csv` (8,000 rows — test only) |
| `invalid_V3/` | `duplicate_id.csv` (51 rows), `unknown_department.csv` (50 rows), `unknown_field.csv` (50 rows), `unsafe_closure.csv` (50 rows) |
| `README.txt` | Official HackFusion 4.0 Live Policy Update Lab specification |

---

## 5. Additional Live Checks Performed Manually

- **Database migrations:** 10 additive Prisma migrations applied via `npx prisma migrate deploy`, including HNSW cosine indexes and append-only triggers blocking `UPDATE`/`DELETE` on `AiAuditLog` and `PolicyActivationLog`.
- **Officer chat history CRUD & isolation:** Live HTTP + PostgreSQL probe verified `POST` create (auto-title), `GET` list/detail, `PATCH` rename, `DELETE`, and `404` rejection (never `403`) on foreign officer access, with fake probe rows deleted afterward.
- **Responsive layout check (`/officer/assistant`):** Headless Edge CDP measurements & dark-mode visual screenshots verified zero page scroll, zero horizontal overflow, hidden desktop history column + mobile `History` button below `lg`, persistent `288px` history column at `1440px`, and pinned bottom composer at `360×800`, `768×1024`, and `1440×900`.
- **Not automated in CI yet:** PostgreSQL integration tests, live Gemini/Resend/Whisper tests, light-mode visual regression screenshots, mobile drawer open screenshot, and multi-message scroll capture.
