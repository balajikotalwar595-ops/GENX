# Test Cases (`04_Test_Cases/`)

## Automated Vitest Suite (`01_Source_Code/Frontend/tests/`)

Run from `01_Source_Code/Frontend/`:

```bash
cd 01_Source_Code/Frontend
npm test
```

Current automated coverage: **2 test files, 19 tests** (all executed in CI on `push`/`pull_request`).

### `tests/security.test.ts` (15 tests)
- **Auth token & session cookie tampering:**
  - Round-trips valid HMAC-SHA256 signed `nextciv_session` cookies and re-checks the live `OFFICER_ALLOWED_EMAILS` allowlist.
  - Rejects tampered payloads, truncated signatures, wrong secrets, and expired cookies.
  - Rejects malformed or `alg:none` Firebase ID tokens.
- **Ownership & unverified-email rules:**
  - Never grants `OFFICER` role to unverified allowlisted emails.
  - Blocks email-based ownership takeover when `emailVerified` is `false`.
  - Refuses sending transactional email to unverified recipients.
- **Devanagari PII redactor:**
  - Normalizes Devanagari digits to ASCII digits.
  - Redacts Devanagari phone numbers, Aadhaar, PAN, coordinates, email, and EN/HI/MR self-introduction names.
  - Leaves non-PII civic complaint details intact.
- **Policy validation rules & `invalid_V3` rejection:**
  - Validates clean `V1`–`V4` policy snapshots without errors.
  - Rejects all 4 `invalid_V3` fixtures (`duplicate_id.csv`, `unknown_department.csv`, `unknown_field.csv`, `unsafe_closure.csv`) with `PolicyValidationError`.
  - Never allows AI to auto-close or reject sensitive or emergency cases (`112` message enforced).
- **Idempotent SLA escalation:**
  - Does not escalate before deadline and emits `SLA_REMINDER` inside 24h.
  - Triggers `L1` once, suppresses duplicate `triggerKey` idempotently, then escalates to `L2`.
- **Binary magic-byte validation:**
  - Accepts valid PNG/PDF headers and rejects spoofed JPEG bytes.

### `tests/officer-assistant.test.ts` (4 tests)
- **Officer AI Assistant session ownership:**
  - Auto-titles sessions from the first user message and restricts list/read/rename/delete strictly to the owning officer (`null` / HTTP `404` for foreign officers).
- **Officer assistant tools — sensitive masking & audit logging:**
  - Masks title, description, location, coordinates, EXIF, and submitter PII in `getCaseDetails`.
  - Masks sensitive cases in `listOverdueCases` and `listDuplicateSuggestions`.
  - Strictly allowlists confirmation-gated actions (`sendMockWebhook`, `escalate`, `runSlaSweep`) and rejects `close`/`reject`/`merge`/`reassign`.

## Manual / Smoke Verification Cases

| ID | Area | Procedure | Expected Result |
| --- | --- | --- | --- |
| `M-01` | Health | `GET /api/health/db` | Returns `200` when PostgreSQL is reachable. |
| `M-02` | Officer Guard | Unauthenticated `GET /api/officer/overview` | Returns `401` (and `/officer` redirects to `/login`). |
| `M-03` | Cross-Officer Chat Isolation | Officer B requests `GET`/`PATCH`/`DELETE` on Officer A's session ID | Returns `404` (never `403`). |
| `M-04` | Append-Only Audit Trigger | Attempt SQL `UPDATE` or `DELETE` on `AiAuditLog` | Rejected by PostgreSQL trigger (`SQLSTATE 55000`). |
| `M-05` | Dual Startup | `npm run dev` from `01_Source_Code/Frontend/` | Starts both `[web]` and `[stt]` (or prints clear venv hint while keeping `[web]` running). |
| `M-06` | i18n Parity | Compare flattened keys of `en.json`, `hi.json`, `mr.json` | Identical key sets across all three locales (`1036` keys each). |
