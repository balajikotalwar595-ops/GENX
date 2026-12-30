# Database Artifacts (`01_Source_Code/Database`)

NEXTCIV is built as a **single Next.js App Router project**, so Prisma schema files, SQL migrations, seeding/loading scripts, and versioned policy CSV datasets intentionally remain inside `01_Source_Code/Frontend/`:

| Asset | Exact Path |
| --- | --- |
| Prisma 7 configuration | [`01_Source_Code/Frontend/prisma7.config.ts`](../Frontend/prisma7.config.ts) |
| Prisma schema (PostgreSQL + `pgvector`) | [`01_Source_Code/Frontend/prisma/schema.prisma`](../Frontend/prisma/schema.prisma) |
| SQL migrations (10 additive migrations) | [`01_Source_Code/Frontend/prisma/migrations/`](../Frontend/prisma/migrations/) |
| Policy & history CSV datasets (`V1`–`V4`, `invalid_V3`) | [`01_Source_Code/Frontend/data/`](../Frontend/data/) |
| Policy CSV loader script (idempotent) | [`01_Source_Code/Frontend/scripts/load-policy.mjs`](../Frontend/scripts/load-policy.mjs) |
| Embedding loader script (768-dim `pgvector`) | [`01_Source_Code/Frontend/scripts/embed-grievance-history.mjs`](../Frontend/scripts/embed-grievance-history.mjs) |
| Prisma client singleton (`@prisma/adapter-pg`) | [`01_Source_Code/Frontend/src/backend/database/prisma.ts`](../Frontend/src/backend/database/prisma.ts) |

Keeping `prisma/` and `data/` inside `01_Source_Code/Frontend/` ensures relative paths in `prisma7.config.ts`, `prisma/schema.prisma` (`output = "../src/generated/prisma"`), `policyActivationService.ts` (`path.resolve(process.cwd(), "data")`), Vitest tests, and CI continue working without duplicating files or breaking Next.js bundling.

## Database Commands (Run From `01_Source_Code/Frontend`)

```bash
cd 01_Source_Code/Frontend
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```

> **Safety rule:** Never run `prisma migrate reset` or drop tables on a database containing embedded `GrievanceHistory` vectors or append-only `AiAuditLog` / `PolicyActivationLog` records (enforced by database trigger `trg_aiauditlog_append_only` / policy activation append-only trigger).

## Applied Additive Migrations

1. `20261230061301_init` — initial complaint schema
2. `20261230072500_add_versioned_policy_and_pgvector` — versioned policies (`V1`–`V4`), `GrievanceHistory`, `pgvector` extension
3. `20261230090734_add_ai_chat_session` — citizen intake chat sessions
4. `20261230094500_add_complaint_intake_intelligence` — `ComplaintEmbedding`, duplicate suggestions, audit logs
5. `20261230140000_add_incidents_webhooks_and_sla_demo` — `Incident` / `IncidentComplaint`, mock webhook & SLA demo fields
6. `20261230193000_add_evidence_metadata` — safe EXIF/evidence metadata columns
7. `20261230234000_add_citizen_notifications_and_simulated_outbox` — `CitizenNotification`, `SimulatedNotificationLog`
8. `20261231013000_add_complaint_soft_withdraw` — `withdrawnAt` soft-withdraw column
9. `20261231030000_add_security_p3_indexes_and_audit_triggers` — HNSW cosine vector indexes and append-only audit triggers
10. `20261231040000_add_officer_chat_session` — persistent `OfficerChatSession` history table
