// Password gate. Runs on every request and either passes through or
// bounces to /login. Edge-runtime safe (no Node crypto), so we do the
// HMAC check in plain Web Crypto — see lib/session.ts.

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Let login, the login API, and Next internals through unchecked.
  // /api/upload is excluded via the matcher below (see note there).
  if (
    pathname === "/login" ||
    pathname.startsWith("/api/login") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt"
  ) {
    return NextResponse.next();
  }

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  const ok = await verifySession(cookie);
  if (ok) return NextResponse.next();

  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    // Run on everything except static assets and /api/upload.
    // We exclude /api/upload because middleware buffers request bodies
    // (10MB cap by default) which breaks photo/video uploads. The route
    // handler authenticates itself via the same hayley_session cookie.
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|api/upload|.*\\..*).*)",
  ],
};
