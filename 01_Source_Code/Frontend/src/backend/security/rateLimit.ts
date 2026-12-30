import { INTAKE_LIMITS } from "@/backend/config/temporaryIntakePolicy";

/**
 * Single unified in-memory sliding-window rate limiter for all NEXTCIV API routes.
 * Note: Per-instance memory limiter (suitable for local/single-node deployments).
 * For multi-instance horizontal scaling, back this helper with Redis/Upstash.
 */

interface BucketEntry {
  timestamps: number[];
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __nextcivUnifiedRateLimitBuckets?: Map<string, BucketEntry>;
};

const buckets =
  globalForRateLimit.__nextcivUnifiedRateLimitBuckets ??
  (globalForRateLimit.__nextcivUnifiedRateLimitBuckets = new Map<string, BucketEntry>());

const MAX_BUCKETS = 2000;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export function isTrustedProxyEnabled(): boolean {
  return (
    process.env.TRUST_PROXY === "true" ||
    process.env.TRUST_PROXY === "1" ||
    Boolean(process.env.VERCEL)
  );
}

/**
 * Resolves a client IP bucket key WITHOUT trusting client-spoofable leftmost X-Forwarded-For values.
 * Only inspects proxy headers when TRUST_PROXY=true/1 or VERCEL is set, and reads the RIGHTMOST
 * proxy-appended hop rather than index 0.
 */
export function getClientIp(request: Request): string {
  if (!isTrustedProxyEnabled()) {
    return "local";
  }

  const vercelForwarded = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const hops = vercelForwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      return hops[hops.length - 1]!.slice(0, 64);
    }
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      return hops[hops.length - 1]!.slice(0, 64);
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 64);
  }

  return "local";
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function pruneExpired(now: number, maxWindowMs: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets.entries()) {
    const fresh = entry.timestamps.filter((ts) => now - ts < maxWindowMs);
    if (fresh.length === 0) buckets.delete(key);
    else entry.timestamps = fresh;
  }
  // Hard cap against key-cardinality exhaustion
  if (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) {
      buckets.delete(oldestKey);
    }
  }
}

export function checkRateLimit(
  routeKey: string,
  subjectKey: string,
  options?: { maxRequests?: number; windowSeconds?: number; windowMs?: number },
): RateLimitResult {
  const windowMs =
    options?.windowMs ??
    (options?.windowSeconds ??
      readPositiveIntEnv("NEXTCIV_RATE_LIMIT_WINDOW_SEC", INTAKE_LIMITS.rateLimitWindowSeconds)) *
      1000;
  const limit =
    options?.maxRequests ??
    readPositiveIntEnv("NEXTCIV_RATE_LIMIT_CHAT_MAX", INTAKE_LIMITS.rateLimitChatMaxRequests);

  const now = Date.now();
  pruneExpired(now, Math.max(windowMs, 60_000));

  const key = `${routeKey}:${subjectKey}`;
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

export function resetRateLimitBucketsForTests(): void {
  buckets.clear();
}
