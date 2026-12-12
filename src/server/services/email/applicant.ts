import "server-only";
import { getApplicantEmailHTML } from "@/lib/email-templates/applicant-layout";
import {
  getApplicationConfirmationEmailHTML,
  type ApplicantData,
} from "@/lib/email-templates/application-confirmation";
import { sendEmail, type SendResult } from "@/server/services/email/client";

export function sendApplicantMessage(input: { to: string; subject: string; message: string }): Promise<SendResult> {
  return sendEmail({
    to: input.to,
    subject: input.subject,
    html: getApplicantEmailHTML("", input.subject, input.message),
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
