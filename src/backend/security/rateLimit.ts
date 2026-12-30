import { INTAKE_LIMITS } from "@/backend/config/temporaryIntakePolicy";

/**
 * Shared in-memory sliding-window rate limiter for AI intake API routes.
 * Note: Per-instance memory limiter (suitable for local/single-node testing).
 * For multi-instance production on Vercel, back this with Redis/KV/database.
 */

interface BucketEntry {
  timestamps: number[];
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __nextcivRateLimitBuckets?: Map<string, BucketEntry>;
};

const buckets =
  globalForRateLimit.__nextcivRateLimitBuckets ??
  (globalForRateLimit.__nextcivRateLimitBuckets = new Map<string, BucketEntry>());

const MAX_BUCKETS = 2000;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "local";
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function pruneExpired(now: number, windowMs: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets.entries()) {
    const fresh = entry.timestamps.filter((ts) => now - ts < windowMs);
    if (fresh.length === 0) buckets.delete(key);
    else entry.timestamps = fresh;
  }
}

export function checkRateLimit(
  routeKey: string,
  clientIp: string,
  options?: { maxRequests?: number; windowSeconds?: number },
): RateLimitResult {
  const windowSeconds =
    options?.windowSeconds ??
    readPositiveIntEnv("NEXTCIV_RATE_LIMIT_WINDOW_SEC", INTAKE_LIMITS.rateLimitWindowSeconds);
  const limit =
    options?.maxRequests ??
    readPositiveIntEnv("NEXTCIV_RATE_LIMIT_CHAT_MAX", INTAKE_LIMITS.rateLimitChatMaxRequests);

  const windowMs = windowSeconds * 1000;
  const now = Date.now();
  pruneExpired(now, windowMs);

  const key = `${routeKey}:${clientIp}`;
  const existing = buckets.get(key)?.timestamps ?? [];
  const fresh = existing.filter((ts) => now - ts < windowMs);

  if (fresh.length >= limit) {
    const oldest = fresh[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: fresh });
    return { allowed: false, limit, remaining: 0, retryAfterSeconds };
  }

  fresh.push(now);
  buckets.set(key, { timestamps: fresh });
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - fresh.length),
    retryAfterSeconds: 0,
  };
}
