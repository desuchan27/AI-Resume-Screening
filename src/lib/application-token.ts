import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const VERIFICATION_CODE_MINUTES = 10;
export const VERIFICATION_TOKEN_MINUTES = 15;
export const MAX_CODE_ATTEMPTS = 5;

export type VerifiedEmail = { email: string; jobId: string };

function hmac(secret: string, value: string): Buffer {
  return createHmac("sha256", secret).update(value).digest();
}

export function generateVerificationCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

// Keyed with the server secret, so a leaked table of hashes can't be brute-forced over the
// million possible codes without it.
export function hashVerificationCode(code: string, secret: string): string {
  return hmac(secret, `email-code:${code}`).toString("hex");
}

export function codeMatches(code: string, storedHash: string, secret: string): boolean {
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashVerificationCode(code, secret), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Stateless proof that the email was verified for this job: base64url(payload).base64url(hmac).
export function signApplicationToken(
  verified: VerifiedEmail,
  secret: string,
  now = Date.now(),
): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: verified.email,
      jobId: verified.jobId,
      exp: now + VERIFICATION_TOKEN_MINUTES * 60_000,
    }),
  ).toString("base64url");
  return `${payload}.${hmac(secret, `application-token:${payload}`).toString("base64url")}`;
}

export function verifyApplicationToken(
  token: string,
  secret: string,
  now = Date.now(),
): VerifiedEmail | null {
  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length > 0) return null;

  const expected = hmac(secret, `application-token:${payload}`);
  const actual = Buffer.from(signature, "base64url");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof data.email !== "string" ||
      typeof data.jobId !== "string" ||
      typeof data.exp !== "number"
    )
      return null;
    if (data.exp < now) return null;
    return { email: data.email, jobId: data.jobId };
  } catch {
    return null;
  }
}
