import "server-only";
import { Resend } from "resend";

let client: Resend | null = null;

// The Resend constructor throws without a key, so the client is created on first use: without RESEND_API_KEY the app runs and email is skipped.
export function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return null;
  }
  client ??= new Resend(apiKey);
  return client;
}
