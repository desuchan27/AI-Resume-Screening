"use server";

import { db } from "@/db/drizzle";
import { emailLogs, jobApplication } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { requireRole } from "@/server/auth/guards";
import { sendApplicantMessage as deliverApplicantMessage } from "@/server/services/email/applicant";

const MAX_SUBJECT_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 10_000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type MessageResult = { ok: true } | { ok: false; code: string; message: string };

// The caller names an application, never an address: the recipient is looked up here, so an admin session can only
// email people who applied.
export async function sendApplicantMessage(raw: {
  applicationId: string;
  subject: string;
  message: string;
}): Promise<MessageResult> {
  await requireRole("ADMIN");

  const applicationId = typeof raw?.applicationId === "string" ? raw.applicationId : "";
  const subject = typeof raw?.subject === "string" ? raw.subject.trim() : "";
  const message = typeof raw?.message === "string" ? raw.message.trim() : "";
  if (!applicationId || !subject || !message) {
    return { ok: false, code: "INVALID_INPUT", message: "A subject and a message are required." };
  }
  if (subject.length > MAX_SUBJECT_LENGTH || message.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: `The subject can be at most ${MAX_SUBJECT_LENGTH} characters and the message ${MAX_MESSAGE_LENGTH}.`,
    };
  }

  try {
    const [application] = await db
      .select({ email: jobApplication.email })
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId))
      .limit(1);
    if (!application) {
      return { ok: false, code: "NOT_FOUND", message: "Application not found." };
    }
    if (!EMAIL_PATTERN.test(application.email ?? "")) {
      return { ok: false, code: "NO_EMAIL", message: "This applicant has no email address on file." };
    }

    const result = await deliverApplicantMessage({ to: application.email, subject, message });
    if (!result.ok) {
      return result.reason === "NOT_CONFIGURED"
        ? { ok: false, code: "EMAIL_OFF", message: "Email isn't configured on this server." }
        : { ok: false, code: "DELIVERY_FAILED", message: "The email couldn't be sent. Try again later." };
    }
    return { ok: true };
  } catch (error) {
    console.error("Failed to send applicant message:", error);
    return { ok: false, code: "INTERNAL", message: "The email couldn't be sent." };
  }
}

export async function getApplicantEmails(email: string) {
    await requireRole("ADMIN");

    try {
        const logs = await db.select()
            .from(emailLogs)
            .where(eq(emailLogs.recipientEmail, email))
            .orderBy(desc(emailLogs.sentAt));

        return { success: true, logs };
    } catch (error) {
        console.error("Failed to fetch email logs:", error);
        return { success: false, logs: [] };
    }
}
