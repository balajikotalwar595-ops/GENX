# `src/backend/` — Future Server-Side Modules (Placeholder)

> **Status:** Organizational placeholder only. **No** Firebase Admin, Prisma, PostgreSQL, AI SDK, or API endpoint code is implemented yet.

All server-side backend modules for NEXTCIV will live under `src/backend/` and remain strictly server-only (protected with `import "server-only"` once dependencies are installed).

## Directory Responsibilities

| Directory | Intended Responsibility |
|---|---|
| `auth/` | Firebase Admin ID token / session cookie verification, current-user resolution, and role-based access control (`CITIZEN`, `OFFICER`, `ADMIN`) plus department scoping. |
| `database/` | Prisma Client singleton, PostgreSQL connection pooling configuration, transaction helpers, and future `pgvector` support. |
| `repositories/` | Typed persistence queries over Prisma models (`grievances`, `incidents`, `relations`, `assignments`, `evidence`, `verifications`, `notifications`, `auditLogs`). |
| `services/` | Core domain logic and orchestration: atomic ticket numbers, grievance status transition rules, incident clustering, verification quorum, notifications, and server-side AI classification/suggestions. |
| `validators/` | Zod schemas for validating incoming API payloads/queries and pure DTO mappers translating database records into frontend-safe response shapes. |

## Relationship to `src/app/api/`

Next.js App Router API Route Handlers live in **`src/app/api/**/route.ts`** (not inside `src/backend/`).

Each Route Handler should stay thin and follow this flow:

1. Parse and validate request input using schemas from `src/backend/validators/`.
2. Authenticate and authorize the caller via `src/backend/auth/`.
3. Delegate business logic to reusable server-side services in `src/backend/services/` (which coordinate `repositories/` and `database/`).
4. Return standardized JSON responses without leaking internal errors, secrets, or unredacted PII.
