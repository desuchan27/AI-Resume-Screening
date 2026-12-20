import { type NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Only checks that a session cookie exists, to redirect logged-out visitors early. It is not a security
// boundary: any cookie value passes. Server actions enforce access with src/server/auth/guards.ts.
export async function proxy(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);

  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|getting-started|reset-password|setup-password|api|_next/static|_next/image|favicon.ico).*)",
  ],
};
