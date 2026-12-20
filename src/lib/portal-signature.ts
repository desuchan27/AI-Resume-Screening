import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Keep this file identical in ai-resume-screening and job-screening-portal.

export const SIGNATURE_MAX_AGE_SECONDS = 300;

export const PORTAL_HEADERS = {
  timestamp: "x-portal-timestamp",
  signature: "x-portal-signature",
  applicantIp: "x-applicant-ip",
  applicantSession: "x-applicant-session",
} as const;

export type SignedRequest = {
  method: string;
  /** Path and query exactly as sent, e.g. `/api/public/v1/jobs?page=2`. */
  path: string;
  body: string;
  applicantIp?: string | null;
  applicantSession?: string | null;
};

// Newline-separated because none of the parts can contain a newline, while an IP or a session ID can
// contain the "." a dotted format would use, which would let parts be shifted between headers.
function canonicalString(request: SignedRequest, timestamp: string): string {
  const bodyHash = createHash("sha256").update(request.body).digest("hex");
  return [
    timestamp,
    request.method.toUpperCase(),
    request.path,
    bodyHash,
    request.applicantIp ?? "",
    request.applicantSession ?? "",
  ].join("\n");
}

function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function signRequest(
  request: SignedRequest,
  secret: string,
  now = Date.now(),
): Record<string, string> {
  const timestamp = String(Math.floor(now / 1000));
  const headers: Record<string, string> = {
    [PORTAL_HEADERS.timestamp]: timestamp,
    [PORTAL_HEADERS.signature]: hmac(secret, canonicalString(request, timestamp)),
  };
  if (request.applicantIp) headers[PORTAL_HEADERS.applicantIp] = request.applicantIp;
  if (request.applicantSession) headers[PORTAL_HEADERS.applicantSession] = request.applicantSession;
  return headers;
}

export function verifyRequest(
  request: SignedRequest & { timestamp: string | null; signature: string | null },
  secret: string,
  now = Date.now(),
): boolean {
  const { timestamp, signature } = request;
  if (!timestamp || !/^\d{1,12}$/.test(timestamp)) return false;
  if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > SIGNATURE_MAX_AGE_SECONDS)
    return false;

  const expected = Buffer.from(hmac(secret, canonicalString(request, timestamp)), "hex");
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
