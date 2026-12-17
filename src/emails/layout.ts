import { html, safeUrl, type SafeHtml } from "@/lib/email/html";

export type Email = { subject: string; html: string };

export const PARAGRAPH_STYLE =
  "margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;";
export const NOTE_STYLE = "margin: 16px 0 0; font-size: 14px; line-height: 20px; color: #71717a;";
const BRAND_GRADIENT = "linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%)";
export const APPLICANT_FOOTNOTE =
  "You received this email because you applied for a position through our recruitment system.";

export function linkFallback(url: string): SafeHtml {
  const href = safeUrl(url);
  return html`<p style="${NOTE_STYLE}">If the button doesn't work, copy and paste this link into your browser:<br><a href="${href}" style="color: #8fa31e; word-break: break-all;">${href}</a></p>`;
}

export function button(url: string, label: string): SafeHtml {
  const href = safeUrl(url);
  return html`
    <table role="presentation" style="width: 100%; margin: 32px 0;">
      <tr>
        <td align="center">
          <a href="${href}" style="display: inline-block; padding: 14px 32px; background: ${BRAND_GRADIENT}; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">${label}</a>
        </td>
      </tr>
    </table>`;
}

// The class names let the admin preview tighten spacing without changing what is sent.
export function emailLayout(input: { heading: string; body: SafeHtml; footnote: string }): string {
  return String(html`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${input.heading}</title>
  </head>
  <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
      <tr>
        <td class="email-outer" align="center" style="padding: 40px 0;">
          <table class="email-card" role="presentation" style="width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
            <tr>
              <td class="email-header" style="padding: 40px 40px 24px; text-align: center; background: ${BRAND_GRADIENT}; border-radius: 8px 8px 0 0;">
                <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600; line-height: 1.2;">${input.heading}</h1>
              </td>
            </tr>
            <tr>
              <td class="email-content" style="padding: 40px;">
                <div style="font-size: 16px; line-height: 24px; color: #3f3f46;">${input.body}</div>
                <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #e4e4e7;">
                  <p style="margin: 0; font-size: 12px; line-height: 18px; color: #a1a1aa;">${input.footnote}</p>
                </div>
              </td>
            </tr>
            <tr>
              <td class="email-footer" style="padding: 24px 40px; background-color: #f4f4f5; border-radius: 0 0 8px 8px;">
                <p style="margin: 0; font-size: 12px; line-height: 18px; color: #71717a; text-align: center;">© ${new Date().getFullYear()} Recruitment Team. All rights reserved.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`);
}
