import { NextResponse } from "next/server";

interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  nextcivRateBuckets?: Map<string, RateBucket>;
};

const buckets =
  globalForRateLimit.nextcivRateBuckets ??
  (globalForRateLimit.nextcivRateBuckets = new Map<string, RateBucket>());

const MAX_BUCKET_ENTRIES = 2000;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

/**
 * Lightweight in-memory sliding-window rate limiter to protect PostgreSQL APIs from abuse/flooding.
 */
export function checkRateLimit(
  request: Request,
  scope: string,
  maxRequests: number,
  windowMs: number,
): NextResponse | null {
  const now = Date.now();
  const key = `${scope}:${getClientIp(request)}`;

  // Prune expired entries if map grows large
  if (buckets.size > MAX_BUCKET_ENTRIES) {
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }

  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (current.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  }

  current.count += 1;
  return null;
}

/**
 * Safely parses a JSON request body with a strict byte-size limit.
 */
export async function safeParseJson(
  request: Request,
  maxBytes = 64 * 1024,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      response: secureJson({ error: "Request payload is too large." }, 413),
    };
  }

  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > maxBytes) {
      return {
        ok: false,
        response: secureJson({ error: "Request payload is too large." }, 413),
      };
    }
    if (!raw.trim()) {
      return {
        ok: false,
        response: secureJson({ error: "Request body is required." }, 400),
      };
    }
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return {
      ok: false,
      response: secureJson({ error: "Malformed JSON request body." }, 400),
    };
  }
}

/**
 * Safely decodes and validates route ID parameters (`MH-NAN-VIS-2026-A7K2`, `NXC-...`, or legacy `TKT-...`).
 * Prevents malformed URI crashes and oversized/unsafe lookup strings.
 */
export function sanitizeRouteId(raw: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw).trim();
  } catch {
    return null;
  }
  if (decoded.length === 0 || decoded.length > 64) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(decoded)) return null;
  return decoded;
}

/** Strips unsafe ASCII control characters from user text while preserving newlines and tabs. */
export function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/** Returns JSON with strict no-store cache headers so sensitive grievance data isn't cached. */
export function secureJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
