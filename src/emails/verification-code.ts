import { html } from "@/lib/email/html";
import {
  APPLICANT_FOOTNOTE,
  emailLayout,
  NOTE_STYLE,
  PARAGRAPH_STYLE,
  type Email,
} from "@/emails/layout";

export function buildVerificationCodeEmail(input: {
  code: string;
  jobTitle: string;
  minutes: number;
}): Email {
  const body = html`
    <p style="${PARAGRAPH_STYLE}">Use this code to confirm your email address for your application to <strong>${input.jobTitle}</strong>:</p>
    <p style="margin: 24px 0; font-size: 32px; font-weight: 700; letter-spacing: 8px; text-align: center; color: #18181b;">${input.code}</p>
    <p style="${NOTE_STYLE}">The code expires in ${input.minutes} minutes. If you didn't start an application, you can ignore this email.</p>`;

  // The code stays out of the subject: subjects are kept in email_logs, which admins can read.
  return {
    subject: "Confirm your email for your application",
    html: emailLayout({ heading: "Confirm your email", body, footnote: APPLICANT_FOOTNOTE }),
  };
}
