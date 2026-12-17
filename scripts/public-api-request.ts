// Sends one signed request to the public API, the way the portal does, and prints the response.
//
//   npm run api:request -- GET jobs
//   npm run api:request -- POST applications/prefill '{"jobId":"...","documents":[...]}'
//
// Paths are relative to /api/public/v1 (no leading slash: Git Bash rewrites "/..." arguments into
// Windows paths). Reads PORTAL_API_SECRET and NEXT_PUBLIC_APP_URL from .env.local; PUBLIC_API_URL
// overrides the base URL.
import { signRequest } from "../src/lib/portal-signature";

async function main() {
  const [method = "GET", route = "jobs", body = ""] = process.argv.slice(2);
  const path = `/api/public/v1/${route.replace(/^\/+/, "")}`;
  const baseUrl =
    process.env.PUBLIC_API_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const secret = process.env.PORTAL_API_SECRET;
  if (!secret) throw new Error("Set PORTAL_API_SECRET in .env.local.");

  const upperMethod = method.toUpperCase();
  const res = await fetch(baseUrl + path, {
    method: upperMethod,
    body: body || undefined,
    headers: {
      "content-type": "application/json",
      ...signRequest({ method: upperMethod, path, body }, secret),
    },
  });

  console.log(`${res.status} ${res.statusText}`);
  const text = await res.text();
  try {
    console.log(JSON.stringify(JSON.parse(text), null, 2));
  } catch {
    console.log(text);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
