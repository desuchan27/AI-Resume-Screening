import "server-only";
import { renderApplicantEmail } from "@/lib/email/render-message";
import {
  getApplicationConfirmationEmailHTML,
  type ApplicantData,
} from "@/lib/email-templates/application-confirmation";
import { sendEmail, type SendResult } from "@/server/services/email/client";

export function sendApplicantMessage(input: { to: string; subject: string; message: string }): Promise<SendResult> {
  return sendEmail({
    to: input.to,
    subject: input.subject,
    html: renderApplicantEmail({ subject: input.subject, message: input.message }),
    logMessage: input.message,
  });
}

export function sendApplicationConfirmation(to: string, jobTitle: string, data: ApplicantData): Promise<SendResult> {
  return sendEmail({
    to,
    subject: `Application Received - ${jobTitle}`,
    html: getApplicationConfirmationEmailHTML(jobTitle, data),
    logMessage: "Application Confirmation Email",
  });
}
