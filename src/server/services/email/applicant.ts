import "server-only";
import { buildApplicantMessageEmail } from "@/emails/applicant-message";
import { buildApplicationConfirmationEmail } from "@/emails/application-confirmation";
import { sendEmail, type SendResult } from "@/server/services/email/client";

export function sendApplicantMessage(input: { to: string; subject: string; message: string }): Promise<SendResult> {
  const email = buildApplicantMessageEmail(input);
  return sendEmail({ to: input.to, subject: email.subject, html: email.html, logMessage: input.message });
}

export function sendApplicationConfirmation(
  to: string,
  input: Parameters<typeof buildApplicationConfirmationEmail>[0],
): Promise<SendResult> {
  const email = buildApplicationConfirmationEmail(input);
  return sendEmail({ to, subject: email.subject, html: email.html, logMessage: "Application Confirmation Email" });
}
