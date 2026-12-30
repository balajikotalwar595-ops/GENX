import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { secureJson, verifyCsrfOrigin } from "@/backend/security/apiGuard";

export type UserRole = "CITIZEN" | "OFFICER";

export interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  role: UserRole;
  source: "bearer" | "cookie";
}

export const SESSION_COOKIE_NAME = "nextciv_session";
export const SESSION_COOKIE_MAX_AGE_SEC = 60 * 60 * 24; // 24 hours
const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const CLOCK_SKEW_SEC = 30;

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

const g = globalThis as unknown as {
  __nextcivFirebaseCertCache?: CertCache;
  __nextcivDevSessionSecret?: string;
  __nextcivWarnedDevSecret?: boolean;
};

export function getFirebaseProjectId(): string | null {
  const id =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    "";
  return id || null;
}

/**
 * Server-side officer email allowlist (`OFFICER_ALLOWED_EMAILS`, comma-separated).
 * Fail-closed: empty or missing env var grants officer access to NOBODY.
 */
export function getOfficerAllowlist(): Set<string> {
  const raw = process.env.OFFICER_ALLOWED_EMAILS ?? "";
  const out = new Set<string>();
  for (const part of raw.split(",")) {
    const email = part.trim().toLowerCase();
    if (email && email.includes("@")) out.add(email);
  }
  return out;
}

export function isOfficerAuthorized(
  email: string | null | undefined,
  emailVerified: boolean,
): boolean {
  if (!email || !emailVerified) return false;
  return getOfficerAllowlist().has(email.trim().toLowerCase());
}

export function resolveRole(email: string | null, emailVerified: boolean): UserRole {
  return isOfficerAuthorized(email, emailVerified) ? "OFFICER" : "CITIZEN";
}

function getSessionSecret(): string | null {
  const configured = process.env.SESSION_COOKIE_SECRET?.trim() ?? "";
  if (configured.length >= 32) return configured;

  // Fail closed in production if secret is missing or too short.
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  if (!g.__nextcivDevSessionSecret) {
    g.__nextcivDevSessionSecret = crypto.randomBytes(32).toString("hex");
    if (!g.__nextcivWarnedDevSecret) {
      g.__nextcivWarnedDevSecret = true;
      console.warn(
        "[auth] SESSION_COOKIE_SECRET is unset; using ephemeral in-memory dev secret. Set SESSION_COOKIE_SECRET (>=32 chars) for persistent/production sessions.",
      );
    }
  }
  return g.__nextcivDevSessionSecret;
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

function parseCacheMaxAgeSec(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const m = /max-age=(\d+)/i.exec(cacheControl);
  if (!m) return 300;
  const sec = Number(m[1]);
  if (!Number.isFinite(sec)) return 300;
  return Math.max(60, Math.min(21600, sec));
}

async function fetchFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && g.__nextcivFirebaseCertCache && g.__nextcivFirebaseCertCache.expiresAtMs > now) {
    return g.__nextcivFirebaseCertCache.certs;
  }
  const res = await fetch(FIREBASE_CERTS_URL, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error(`FIREBASE_CERTS_HTTP_${res.status}`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const maxAgeSec = parseCacheMaxAgeSec(res.headers.get("cache-control"));
  g.__nextcivFirebaseCertCache = {
    certs,
    expiresAtMs: now + maxAgeSec * 1000,
  };
  return certs;
}

export interface VerifyTokenOptions {
  projectId?: string;
  nowSec?: number;
  getCerts?: (forceRefresh: boolean) => Promise<Record<string, string>>;
}

/**
 * Cryptographically verifies a Firebase ID token (RS256) per Firebase docs:
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  options: VerifyTokenOptions = {},
): Promise<VerifiedUser | null> {
  const token = idToken.trim();
  const projectId = options.projectId ?? getFirebaseProjectId();
  if (!token || !projectId) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) return null;

  let header: { alg?: unknown; kid?: unknown };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString("utf8")) as {
      alg?: unknown;
      kid?: unknown;
    };
    payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return null;
  }

  const getCerts = options.getCerts ?? fetchFirebasePublicCerts;
  let certs: Record<string, string>;
  try {
    certs = await getCerts(false);
    if (!certs[header.kid]) {
      certs = await getCerts(true);
    }
  } catch {
    return null;
  }

  const certPem = certs[header.kid];
  if (!certPem) return null;

  let validSignature = false;
  try {
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const publicKey = new crypto.X509Certificate(certPem).publicKey;
    validSignature = verifier.verify(publicKey, base64UrlDecode(signatureB64));
  } catch {
    return null;
  }
  if (!validSignature) return null;

  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.google.com/${projectId}`;
  const exp = typeof payload.exp === "number" ? payload.exp : NaN;
  const iat = typeof payload.iat === "number" ? payload.iat : NaN;
  const authTime = typeof payload.auth_time === "number" ? payload.auth_time : NaN;
  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";

  if (!Number.isFinite(exp) || exp <= nowSec) return null;
  if (!Number.isFinite(iat) || iat > nowSec + CLOCK_SKEW_SEC) return null;
  if (Number.isFinite(authTime) && authTime > nowSec + CLOCK_SKEW_SEC) return null;
  if (payload.aud !== projectId) return null;
  if (payload.iss !== expectedIss) return null;
  if (!sub || sub.length > 128) return null;

  const email =
    typeof payload.email === "string" && payload.email.trim()
      ? payload.email.trim().toLowerCase()
      : null;
  const emailVerified = payload.email_verified === true;
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim().slice(0, 120)
      : null;

  return {
    uid: sub,
    email,
    emailVerified,
    name,
    role: resolveRole(email, emailVerified),
    source: "bearer",
  };
}

interface SessionCookiePayload {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  iat: number;
  exp: number;
}

function signPayload(payloadB64: string, secret: string): Buffer {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest();
}

export function createSessionCookieValue(
  user: Pick<VerifiedUser, "uid" | "email" | "emailVerified" | "name">,
): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionCookiePayload = {
    uid: user.uid,
    email: user.email ? user.email.toLowerCase() : null,
    emailVerified: Boolean(user.emailVerified),
    name: user.name ?? null,
    iat: nowSec,
    exp: nowSec + SESSION_COOKIE_MAX_AGE_SEC,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = signPayload(payloadB64, secret).toString("base64url");
  return `${payloadB64}.${sigB64}`;
}

export function verifySessionCookieValue(
  rawCookie: string | null | undefined,
  nowSec = Math.floor(Date.now() / 1000),
): VerifiedUser | null {
  if (!rawCookie) return null;
  const secret = getSessionSecret();
  if (!secret) return null;

  const dotIdx = rawCookie.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== rawCookie.lastIndexOf(".")) return null;
  const payloadB64 = rawCookie.slice(0, dotIdx);
  const sigB64 = rawCookie.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = signPayload(payloadB64, secret);
  let actualSig: Buffer;
  try {
    actualSig = base64UrlDecode(sigB64);
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

  let payload: Partial<SessionCookiePayload>;
  try {
    payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8")) as Partial<SessionCookiePayload>;
  } catch {
    return null;
  }

  if (typeof payload.uid !== "string" || !payload.uid.trim() || payload.uid.length > 128) {
    return null;
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;

  const email =
    typeof payload.email === "string" && payload.email.trim()
      ? payload.email.trim().toLowerCase()
      : null;
  const emailVerified = payload.emailVerified === true;
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim().slice(0, 120)
      : null;

  // Live allowlist re-check on every request so removing an email revokes officer access immediately.
  return {
    uid: payload.uid.trim(),
    email,
    emailVerified,
    name,
    role: resolveRole(email, emailVerified),
    source: "cookie",
  };
}

function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

export async function getVerifiedSession(request: Request): Promise<VerifiedUser | null> {
  const authHeader = request.headers.get("authorization") ?? "";
  if (/^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    // If a Bearer header is explicitly supplied, never silently fall back to cookies on failure.
    return verifyFirebaseIdToken(token);
  }
  const cookieVal = readCookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  return verifySessionCookieValue(cookieVal);
}

export async function getVerifiedServerSession(): Promise<VerifiedUser | null> {
  const store = await cookies();
  const cookieVal = store.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionCookieValue(cookieVal);
}

export async function requireAuth(
  request: Request,
): Promise<{ ok: true; user: VerifiedUser } | { ok: false; response: NextResponse }> {
  const user = await getVerifiedSession(request);
  if (!user) {
    return {
      ok: false,
      response: secureJson({ error: "Authentication required. Please sign in." }, 401),
    };
  }
  const csrfBlocked = verifyCsrfOrigin(request, {
    allowMissingHeaders: user.source === "bearer",
  });
  if (csrfBlocked) {
    return { ok: false, response: csrfBlocked };
  }
  return { ok: true, user };
}

export async function requireOfficer(
  request: Request,
): Promise<{ ok: true; user: VerifiedUser } | { ok: false; response: NextResponse }> {
  const user = await getVerifiedSession(request);
  if (!user) {
    return {
      ok: false,
      response: secureJson({ error: "Authentication required. Please sign in." }, 401),
    };
  }
  const csrfBlocked = verifyCsrfOrigin(request, {
    allowMissingHeaders: user.source === "bearer",
  });
  if (csrfBlocked) {
    return { ok: false, response: csrfBlocked };
  }
  if (user.role !== "OFFICER") {
    return {
      ok: false,
      response: secureJson(
        { error: "Forbidden. Officer access requires a verified allowlisted officer account." },
        403,
      ),
    };
  }
  return { ok: true, user };
}

export function isOwnerOrOfficer(
  user: VerifiedUser,
  ownerUid: string | null | undefined,
  ownerEmail: string | null | undefined,
): boolean {
  if (user.role === "OFFICER") return true;
  if (ownerUid && ownerUid.trim() === user.uid) return true;
  if (
    ownerEmail &&
    user.email &&
    user.emailVerified &&
    ownerEmail.trim().toLowerCase() === user.email.toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function isOwnerStrict(
  user: VerifiedUser,
  ownerUid: string | null | undefined,
  ownerEmail: string | null | undefined,
): boolean {
  if (ownerUid && ownerUid.trim() === user.uid) return true;
  if (
    ownerEmail &&
    user.email &&
    user.emailVerified &&
    ownerEmail.trim().toLowerCase() === user.email.toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim().toLowerCase() === "https";
  return request.url.startsWith("https://");
}

export function attachSessionCookie(
  response: NextResponse,
  cookieValue: string,
  request: Request,
): void {
  response.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE_SEC,
    secure: process.env.NODE_ENV === "production" || isHttpsRequest(request),
  });
}

export function clearSessionCookie(response: NextResponse, request: Request): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production" || isHttpsRequest(request),
  });
}
