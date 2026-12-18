import "server-only";
import { buildApplicantMessageEmail } from "@/emails/applicant-message";
import { buildApplicationConfirmationEmail } from "@/emails/application-confirmation";
import { buildVerificationCodeEmail } from "@/emails/verification-code";
import { isEmailConfigured, sendEmail, type SendResult } from "@/server/services/email/client";
import { env } from "@/env";
import { logger } from "@/lib/logger";

export function sendApplicantMessage(input: {
  to: string;
  subject: string;
  message: string;
}): Promise<SendResult> {
  const email = buildApplicantMessageEmail(input);
  return sendEmail({
    to: input.to,
    subject: email.subject,
    html: email.html,
    logMessage: input.message,
  });
}

export function sendApplicationConfirmation(
  to: string,
  input: Parameters<typeof buildApplicationConfirmationEmail>[0],
): Promise<SendResult> {
  const email = buildApplicationConfirmationEmail(input);
  return sendEmail({
    to,
    subject: email.subject,
    html: email.html,
    logMessage: "Application Confirmation Email",
  });
}

export async function sendVerificationCode(
  to: string,
  input: Parameters<typeof buildVerificationCodeEmail>[0],
): Promise<boolean> {
  // Locally, without email configured, the code is printed so the application flow can still be tested.
  if (!isEmailConfigured() && env.NODE_ENV !== "production") {
    logger.devOnly(`[email verification] email is off; code for ${to}: ${input.code}`);
    return true;
  }
  const email = buildVerificationCodeEmail(input);
  const result = await sendEmail({
    to,
    subject: email.subject,
    html: email.html,
    logMessage: "Email verification code",
  });
  return result.ok;
}
