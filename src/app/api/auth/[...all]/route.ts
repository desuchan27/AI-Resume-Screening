import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handler = toNextJsHandler(auth);

// disableSignUp already refuses these; the 404 keeps the endpoint closed even if that flag is ever turned back on.
function isSignUpRequest(request: Request): boolean {
  return new URL(request.url).pathname.startsWith("/api/auth/sign-up");
}

export async function GET(request: Request) {
  if (isSignUpRequest(request)) {
    return new Response(null, { status: 404 });
  }
  return handler.GET(request);
}

export async function POST(request: Request) {
  if (isSignUpRequest(request)) {
    return new Response(null, { status: 404 });
  }
  return handler.POST(request);
}
