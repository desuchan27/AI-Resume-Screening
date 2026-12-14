import { html, safeUrl } from "@/lib/email/html";
import { button, emailLayout, NOTE_STYLE, PARAGRAPH_STYLE, type Email } from "./layout";

export function buildPasswordResetEmail(input: {
  firstName: string;
  lastName: string;
  resetLink: string;
  expiresIn: string;
}): Email {
  const link = safeUrl(input.resetLink);
  const body = html`
    <p style="${PARAGRAPH_STYLE}">Hello <strong>${input.firstName} ${input.lastName}</strong>,</p>
    <p style="${PARAGRAPH_STYLE}">We received a request to reset the password for your <strong>AI Resume Screening</strong> admin account. Click the button below to set a new password.</p>
    ${button(link, "Reset Your Password")}
    <p style="${NOTE_STYLE}"><strong>Important:</strong> This link expires in ${input.expiresIn}. After that, you'll need to request a new one.</p>
    <p style="${NOTE_STYLE}">If the button doesn't work, copy and paste this link into your browser:<br><a href="${link}" style="color: #8fa31e; word-break: break-all;">${link}</a></p>`;

  return {
    subject: "Password Reset Request",
    html: emailLayout({
      heading: "Password Reset Request",
      body,
      footnote: "If you didn't request this password reset, you can safely ignore this email. Your password will not be changed.",
    }),
  };
}
