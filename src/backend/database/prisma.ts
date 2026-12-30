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

export function getPgPool(): Pool {
  if (!globalForPrisma.pgPool) {
    globalForPrisma.pgPool = new Pool({
      connectionString: getConnectionString(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return globalForPrisma.pgPool;
}

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const adapter = new PrismaPg(getPgPool());
    globalForPrisma.prisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.prisma;
}

export interface DbHealthResult {
  connected: boolean;
  database: string;
  serverTime: string;
}

export async function checkDatabaseConnection(): Promise<DbHealthResult> {
  const pool = getPgPool();
  const result = await pool.query<{
    db: string;
    now: Date;
  }>("SELECT current_database() AS db, NOW() AS now");

  const row = result.rows[0];
  return {
    connected: true,
    database: row.db,
    serverTime: row.now instanceof Date ? row.now.toISOString() : String(row.now),
  };
}
