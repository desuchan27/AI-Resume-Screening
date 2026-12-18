import "server-only";
import { env } from "@/env";

// Links in emails are built from BETTER_AUTH_URL, never from the request, so a forged Host header can't redirect them.
export function appUrl(path: string): string {
  return new URL(path, env.BETTER_AUTH_URL).toString();
}
