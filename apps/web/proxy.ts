import { NextResponse, type NextRequest } from "next/server"

/**
 * Route protection (Next.js 16 proxy, formerly middleware).
 *
 * Pragmatic by design: HISAB360 is a client-side, offline-first app, so
 * this only checks for the PRESENCE of the Better Auth session cookie and
 * redirects to /login without one. The real session is always verified
 * server-side by the API routes (lib/auth + /api/data). When the backend
 * is not configured on this deployment (no MONGODB_URI), protection is
 * skipped entirely so the app keeps working in local-only mode.
 */
const SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
]

export function proxy(request: NextRequest) {
  if (!process.env.MONGODB_URI) {
    return NextResponse.next()
  }
  const hasSessionCookie = SESSION_COOKIE_NAMES.some((name) =>
    Boolean(request.cookies.get(name)?.value),
  )
  if (hasSessionCookie) {
    return NextResponse.next()
  }
  const loginUrl = new URL("/login", request.url)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: ["/", "/shamiti/:path*", "/trading/:path*", "/ledger/:path*", "/settings/:path*"],
}
