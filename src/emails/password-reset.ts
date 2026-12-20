import { html } from "@/lib/email/html";
import {
  button,
  emailLayout,
  linkFallback,
  NOTE_STYLE,
  PARAGRAPH_STYLE,
  type Email,
} from "@/emails/layout";

export function buildPasswordResetEmail(input: {
  firstName: string;
  lastName: string;
  resetLink: string;
  expiresIn: string;
}): Email {
  const body = html`
    <p style="${PARAGRAPH_STYLE}">Hello <strong>${input.firstName} ${input.lastName}</strong>,</p>
    <p style="${PARAGRAPH_STYLE}">We received a request to reset the password for your <strong>AI Resume Screening</strong> admin account. Click the button below to set a new password.</p>
    ${button(input.resetLink, "Reset Your Password")}
    <p style="${NOTE_STYLE}"><strong>Important:</strong> This link expires in ${input.expiresIn}. After that, you'll need to request a new one.</p>
    ${linkFallback(input.resetLink)}`;

  return {
    subject: "Password Reset Request",
    html: emailLayout({
      heading: "Password Reset Request",
      body,
      footnote:
        "If you didn't request this password reset, you can safely ignore this email. Your password will not be changed.",
    }),
  };
}
