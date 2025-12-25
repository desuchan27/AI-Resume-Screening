import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

export async function middleware(request: NextRequest) {
    const sessionCookie = getSessionCookie(request);

    if (!sessionCookie) {
        return NextResponse.redirect(new URL("/login", request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        "/admin/:path*", // Protect /admin and all sub-routes
        "/((?!login|getting-started|reset-password|api|_next/static|_next/image|favicon.ico).*)", // Protect all routes except login, getting-started, reset-password, and Next.js internals
    ],
};