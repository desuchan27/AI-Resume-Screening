import "server-only";
import { Resend } from "resend";
import { db } from "@/db/drizzle";
import { emailLogs } from "@/db/schema";
import { env } from "@/env";

export type SendResult = { ok: true } | { ok: false; reason: "NOT_CONFIGURED" | "DELIVERY_FAILED" };

let client: Resend | null = null;

// Created on first use: the Resend constructor throws without a key, and without one the app should still run.
function getConfig(): { resend: Resend; from: string } | null {
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;
  if (!apiKey || !from) {
    return null;
  }
  client ??= new Resend(apiKey);
  return { resend: client, from };
}

export function isEmailConfigured(): boolean {
  return getConfig() !== null;
}

// The only place that calls Resend. Every attempt that reaches Resend is logged, failed ones included.
export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  logMessage: string;
}): Promise<SendResult> {
  const config = getConfig();
  if (!config) {
    console.error("Email is not configured: set RESEND_API_KEY and EMAIL_FROM.");
    return { ok: false, reason: "NOT_CONFIGURED" };
  }

  let delivered = false;
  try {
    const { error } = await config.resend.emails.send({
      from: config.from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
    });
    if (error) {
      console.error("Resend error:", error);
    } else {
      delivered = true;
    }
  } catch (error) {
    console.error("Failed to send email:", error);
  }

  try {
    await db.insert(emailLogs).values({
      id: crypto.randomUUID(),
      recipientEmail: input.to,
      subject: input.subject,
      message: input.logMessage,
      status: delivered ? "SENT" : "FAILED",
    });
  } catch (error) {
    console.error("Failed to log email:", error);
  }

  return delivered ? { ok: true } : { ok: false, reason: "DELIVERY_FAILED" };
}
