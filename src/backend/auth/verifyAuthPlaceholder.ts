/**
 * Firebase Admin verification placeholder for API routes.
 *
 * TODO (Auth Phase):
 * - Install `firebase-admin` and configure server-side credentials.
 * - Verify `Authorization: Bearer <idToken>` (or HttpOnly session cookie).
 * - Resolve authenticated user UID and database role (`CITIZEN` / `OFFICER` / `ADMIN`).
 * - Never trust unverified client-decoded tokens or client-sent roles.
 */

export interface AuthContextPlaceholder {
  authenticated: false;
  uid: null;
  role: "anonymous";
  bearerHeaderPresent: boolean;
  todo: true;
}

export async function resolveOptionalAuth(request: Request): Promise<AuthContextPlaceholder> {
  const header = request.headers.get("authorization") ?? "";
  const bearerHeaderPresent = /^Bearer\s+\S+/i.test(header);

  // Deliberately does NOT decode or trust any unverified token.
  return {
    authenticated: false,
    uid: null,
    role: "anonymous",
    bearerHeaderPresent,
    todo: true,
  };
}
