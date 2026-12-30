import { NextResponse } from "next/server";
import {
  checkRateLimit as evaluateSlidingRateLimit,
  getClientIp,
  isTrustedProxyEnabled,
} from "@/backend/security/rateLimit";

export { getClientIp };

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Unified sliding-window rate limiter wrapper returning a 429 NextResponse when exceeded.
 * Pass `subjectKey` (e.g. `uid:${user.uid}`) on authenticated routes for per-account quotas.
 */
export function checkRateLimit(
  request: Request,
  scope: string,
  maxRequests: number,
  windowMs: number,
  subjectKey?: string,
): NextResponse | null {
  const subject = subjectKey?.trim() || getClientIp(request);
  const res = evaluateSlidingRateLimit(scope, subject, {
    maxRequests,
    windowMs,
  });

  if (!res.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(res.retryAfterSeconds),
          "X-RateLimit-Limit": String(res.limit),
          "X-RateLimit-Remaining": "0",
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  }

  return null;
}

function resolveExpectedRequestHost(request: Request): string | null {
  if (isTrustedProxyEnabled()) {
    const fwdHost = request.headers.get("x-forwarded-host");
    if (fwdHost) {
      const parts = fwdHost
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 0) return parts[0]!.toLowerCase();
    }
  }
  const hostHeader = request.headers.get("host")?.trim();
  if (hostHeader) return hostHeader.toLowerCase();
  try {
    return new URL(request.url).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Verifies Origin / Referer and Sec-Fetch-Site on state-changing requests to block CSRF
 * across cross-site and sibling-subdomain origins.
 */
export function verifyCsrfOrigin(
  request: Request,
  options?: { allowMissingHeaders?: boolean },
): NextResponse | null {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method)) return null;

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return secureJson({ error: "Forbidden. Cross-origin request blocked." }, 403);
  }

  const expectedHost = resolveExpectedRequestHost(request);
  if (!expectedHost) {
    return secureJson({ error: "Forbidden. Unable to verify request host." }, 403);
  }

  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    if (origin.toLowerCase() === "null") {
      return secureJson({ error: "Forbidden. Null origin blocked." }, 403);
    }
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== expectedHost) {
        return secureJson({ error: "Forbidden. Origin mismatch." }, 403);
      }
      return null;
    } catch {
      return secureJson({ error: "Forbidden. Malformed Origin header." }, 403);
    }
  }

  const referer = request.headers.get("referer")?.trim();
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (refererHost !== expectedHost) {
        return secureJson({ error: "Forbidden. Referer origin mismatch." }, 403);
      }
      return null;
    } catch {
      return secureJson({ error: "Forbidden. Malformed Referer header." }, 403);
    }
  }

  if (secFetchSite === "same-origin" || options?.allowMissingHeaders) {
    return null;
  }

  return secureJson(
    { error: "Forbidden. Missing same-origin verification headers." },
    403,
  );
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
