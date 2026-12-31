import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

if (typeof window !== "undefined") {
  throw new Error("PostgreSQL / Prisma module must only be imported on the server.");
}

const globalForPrisma = globalThis as unknown as {
  pgPool?: Pool;
  prisma?: PrismaClient;
};

function getConnectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add your PostgreSQL connection string in .env (see .env.example).",
    );
  }
  return url;
}

function getPgPoolMax(): number {
  const raw = Number.parseInt(process.env.PG_POOL_MAX ?? "", 10);
  if (Number.isFinite(raw) && raw >= 2 && raw <= 50) return raw;
  return 15;
}

export function getPgPool(): Pool {
  if (!globalForPrisma.pgPool) {
    globalForPrisma.pgPool = new Pool({
      connectionString: getConnectionString(),
      max: getPgPoolMax(),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return globalForPrisma.pgPool;
}

function hasCurrentModelDelegates(client: PrismaClient): boolean {
  const candidate = client as unknown as Record<string, unknown>;
  const required = [
    "complaint",
    "complaintEvidence",
    "complaintTimeline",
    "policyVersion",
    "policyDepartment",
    "policyField",
    "policyCategory",
    "policyLocalRule",
    "policyActivationLog",
    "grievanceHistory",
    "complaintPolicyState",
    "complaintPolicyDecision",
    "aiChatSession",
    "officerChatSession",
    "complaintEmbedding",
    "complaintSimilarCase",
    "duplicateSuggestion",
    "aiAuditLog",
    "incident",
    "incidentComplaint",
    "mockWebhookDelivery",
    "citizenNotification",
    "simulatedNotificationLog",
  ];
  return required.every(
    (name) => typeof candidate[name] === "object" && candidate[name] !== null,
  );
}

export function getPrisma(): PrismaClient {
  const existing = globalForPrisma.prisma;
  // Guard against stale PrismaClient singletons kept on globalThis during next dev HMR
  // after schema changes / `prisma generate`.
  if (existing && hasCurrentModelDelegates(existing)) {
    return existing;
  }
  const adapter = new PrismaPg(getPgPool());
  const client = new PrismaClient({ adapter });
  globalForPrisma.prisma = client;
  return client;
}

export interface DbHealthResult {
  connected: boolean;
  serverTime: string;
}

export async function checkDatabaseConnection(): Promise<DbHealthResult> {
  const pool = getPgPool();
  const result = await pool.query<{
    now: Date;
  }>("SELECT NOW() AS now");

  const row = result.rows[0];
  return {
    connected: true,
    serverTime: row.now instanceof Date ? row.now.toISOString() : String(row.now),
  };
}
