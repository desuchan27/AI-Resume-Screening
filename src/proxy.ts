import { type NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { buildContentSecurityPolicy, createNonce, CSP_HEADER } from "@/lib/csp";
import { env } from "@/env";

const PUBLIC_PAGES = /^\/(login|getting-started|reset-password|setup-password)(\/|$)/;

const UPLOAD_FILE_HOSTS = ["https://*.ufs.sh", "https://utfs.io"];

const CSP_ALLOW = {
  "img-src": UPLOAD_FILE_HOSTS,
  "frame-src": UPLOAD_FILE_HOSTS,
};

export function proxy(request: NextRequest) {
  // Only checks that a session cookie exists, to redirect logged-out visitors early. It is not a security
  // boundary: any cookie value passes. Pages and actions enforce access with src/server/auth/guards.ts.
  if (!PUBLIC_PAGES.test(request.nextUrl.pathname) && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return withContentSecurityPolicy(request);
}

function withContentSecurityPolicy(request: NextRequest): NextResponse {
  const policy = buildContentSecurityPolicy({
    nonce: createNonce(),
    isDev: env.NODE_ENV === "development",
    allow: CSP_ALLOW,
  });
  // Next.js reads the nonce from the request's policy and adds it to its own scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CSP_HEADER, policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
