import { html } from "@/lib/email/html";
import {
  button,
  emailLayout,
  linkFallback,
  NOTE_STYLE,
  PARAGRAPH_STYLE,
  type Email,
} from "@/emails/layout";

export function buildAccountSetupEmail(input: {
  firstName: string;
  lastName: string;
  setupLink: string;
  expiresIn: string;
}): Email {
  const body = html`
    <p style="${PARAGRAPH_STYLE}">Hello <strong>${input.firstName} ${input.lastName}</strong>,</p>
    <p style="${PARAGRAPH_STYLE}">An admin account has been created for you on <strong>AI Resume Screening</strong>. To start using it, set your password with the button below.</p>
    ${button(input.setupLink, "Set Your Password")}
    <p style="${NOTE_STYLE}"><strong>Important:</strong> This link expires in ${input.expiresIn} and works once. If it expires, ask the person who created your account to send a new one.</p>
    ${linkFallback(input.setupLink)}`;

  return {
    subject: "Set up your AI Resume Screening account",
    html: emailLayout({
      heading: "Set Up Your Account",
      body,
      footnote: "If you didn't expect this email, you can safely ignore it.",
    }),
  };
}
