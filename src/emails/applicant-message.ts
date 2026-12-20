import { renderMessageHtml } from "@/lib/email/render-message";
import { APPLICANT_FOOTNOTE, emailLayout, type Email } from "@/emails/layout";

// The one renderer for admin-written messages: the preview and the sent email both call it.
export function buildApplicantMessageEmail(input: { subject: string; message: string }): Email {
  return {
    subject: input.subject,
    html: emailLayout({
      heading: input.subject,
      body: renderMessageHtml(input.message),
      footnote: APPLICANT_FOOTNOTE,
    }),
  };
}
