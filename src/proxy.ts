import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "nextciv_session";

/**
 * Optimistic redirect for unauthenticated `/officer` requests.
 * Full cryptographic signature verification and OFFICER_ALLOWED_EMAILS enforcement
 * run inside `src/app/officer/layout.tsx` and every `/api/officer/*` route handler.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/officer")) {
    const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
    if (!hasSessionCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", "officer");
      loginUrl.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(loginUrl);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/officer/:path*"],
};
