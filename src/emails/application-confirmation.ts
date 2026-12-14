import { html } from "@/lib/email/html";
import { APPLICANT_FOOTNOTE, emailLayout, PARAGRAPH_STYLE, type Email } from "./layout";

const MANILA_DATE_TIME = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

// Deliberately short: answers and file links aren't echoed back, so applicant input can't shape an
// email sent from the organisation's domain, and personal data isn't repeated in inboxes.
export function buildApplicationConfirmationEmail(input: {
  firstName: string;
  jobTitle: string;
  submittedAt: Date;
  documentNames: string[];
}): Email {
  const documents =
    input.documentNames.length > 0
      ? html`
        <p style="${PARAGRAPH_STYLE}">We received these documents:</p>
        <ul style="margin: 0 0 16px; padding-left: 20px;">${input.documentNames.map((name) => html`<li>${name}</li>`)}</ul>`
      : null;

  const body = html`
    <p style="${PARAGRAPH_STYLE}">Dear ${input.firstName},</p>
    <p style="${PARAGRAPH_STYLE}">We received your application for the <strong>${input.jobTitle}</strong> position on ${MANILA_DATE_TIME.format(input.submittedAt)} (Philippine time).</p>
    ${documents}
    <p style="${PARAGRAPH_STYLE}">Your answers to the application form were received as well. We will review your application and get back to you soon.</p>`;

  const subject = `Application Received - ${input.jobTitle}`;
  return { subject, html: emailLayout({ heading: subject, body, footnote: APPLICANT_FOOTNOTE }) };
}
