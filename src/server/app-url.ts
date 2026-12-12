import "server-only";

// Links in emails are built from BETTER_AUTH_URL, never from the request, so a forged Host header can't redirect them.
export function appUrl(path: string): string {
  const base = process.env.BETTER_AUTH_URL;
  if (!base) {
    throw new Error("BETTER_AUTH_URL is not set.");
  }
  return new URL(path, base).toString();
}
