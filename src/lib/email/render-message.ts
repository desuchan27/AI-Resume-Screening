export const MESSAGE_PLACEHOLDERS = ["name", "jobTitle", "date", "time", "location", "notes"] as const;

const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
const PARAGRAPH_STYLE = "margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function findUnknownPlaceholders(text: string): string[] {
  const known = new Set<string>(MESSAGE_PLACEHOLDERS);
  const names = [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]);
  return [...new Set(names.filter((name) => !known.has(name)))];
}

// Runs on already-escaped text, so a URL can't carry markup; it stops at an escaped quote or angle bracket.
function linkify(escaped: string): string {
  return escaped.replace(/https:\/\/(?:(?!&quot;|&#39;|&lt;|&gt;)\S)+/g, (match) => {
    const trailing = match.match(/[.,;:!?)]+$/)?.[0] ?? "";
    const url = match.slice(0, match.length - trailing.length);
    return `<a href="${url}" style="color: #6d7d17;">${url}</a>${trailing}`;
  });
}

// Plain text in, HTML out: everything is escaped first, so the only markup is what this function adds.
export function renderMessageHtml(message: string): string {
  return escapeHtml(message.replace(/\r\n/g, "\n").trim())
    .split(/\n{2,}/)
    .map((paragraph) => `<p style="${PARAGRAPH_STYLE}">${linkify(paragraph).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

// trustedBodyHtml must be built by code, never taken from user input; the subject is escaped here.
export function applicantEmailLayout(input: { subject: string; trustedBodyHtml: string }): string {
  const subject = escapeHtml(input.subject);
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${subject}</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
        <table role="presentation" style="width: 100%; border-collapse: collapse;">
          <tr>
            <td class="email-outer" align="center" style="padding: 40px 0;">
              <table class="email-card" role="presentation" style="width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
                <tr>
                  <td class="email-header" style="padding: 40px 40px 24px; text-align: center; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); border-radius: 8px 8px 0 0;">
                    <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600; line-height: 1.2;">
                      ${subject}
                    </h1>
                  </td>
                </tr>
                <tr>
                  <td class="email-content" style="padding: 40px;">
                    <div style="font-size: 16px; line-height: 24px; color: #3f3f46;">
                      ${input.trustedBodyHtml}
                    </div>
                    <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #e4e4e7;">
                      <p style="margin: 0; font-size: 12px; line-height: 18px; color: #a1a1aa;">
                        You received this email because you applied for a position through our recruitment system.
                      </p>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td class="email-footer" style="padding: 24px 40px; background-color: #f4f4f5; border-radius: 0 0 8px 8px;">
                    <p style="margin: 0; font-size: 12px; line-height: 18px; color: #71717a; text-align: center;">
                      © ${new Date().getFullYear()} Recruitment Team. All rights reserved.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

// The one renderer for admin-written messages: the preview and the sent email both call it.
export function renderApplicantEmail(input: { subject: string; message: string }): string {
  return applicantEmailLayout({ subject: input.subject, trustedBodyHtml: renderMessageHtml(input.message) });
}
