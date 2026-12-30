import {
  attachSessionCookie,
  clearSessionCookie,
  createSessionCookieValue,
  getVerifiedSession,
  verifyFirebaseIdToken,
} from "@/backend/auth/firebaseAuth";
import { checkRateLimit, secureJson, verifyCsrfOrigin } from "@/backend/security/apiGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "auth-session-get", 120, 60_000);
  if (limited) return limited;

  const user = await getVerifiedSession(request);
  if (!user) {
    return secureJson({ authenticated: false, user: null }, 200);
  }
  return secureJson(
    {
      authenticated: true,
      user: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.name,
        role: user.role,
      },
    },
    200,
  );
}

/**
 * Exchanges a cryptographically verified Firebase ID token (Authorization: Bearer <idToken>)
 * for an HttpOnly HMAC-SHA256-signed session cookie (`nextciv_session`).
 */
export async function POST(request: Request) {
  const limited = checkRateLimit(request, "auth-session-post", 30, 60_000);
  if (limited) return limited;

  const csrfBlocked = verifyCsrfOrigin(request, { allowMissingHeaders: true });
  if (csrfBlocked) return csrfBlocked;

  const authHeader = request.headers.get("authorization") ?? "";
  if (!/^Bearer\s+\S+/i.test(authHeader)) {
    return secureJson({ error: "Missing Bearer Firebase ID token." }, 401);
  }

  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    return secureJson({ error: "Invalid or expired Firebase ID token." }, 401);
  }

  const cookieValue = createSessionCookieValue(user);
  if (!cookieValue) {
    return secureJson(
      { error: "Server session signing secret is not configured." },
      503,
    );
  }

  const response = secureJson(
    {
      authenticated: true,
      user: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.name,
        role: user.role,
      },
    },
    200,
  );
  attachSessionCookie(response, cookieValue, request);
  return response;
}

export async function DELETE(request: Request) {
  const csrfBlocked = verifyCsrfOrigin(request);
  if (csrfBlocked) return csrfBlocked;

  const response = secureJson({ authenticated: false }, 200);
  clearSessionCookie(response, request);
  return response;
}
