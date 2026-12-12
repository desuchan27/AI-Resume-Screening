function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// The creator types the name, so it is escaped before it goes into the HTML.
export function getAccountSetupEmailHTML(
  firstName: string,
  lastName: string,
  setupLink: string,
  expiresIn: string
): string {
  const name = escapeHtml(`${firstName} ${lastName}`);
  const link = escapeHtml(setupLink);
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Set up your account</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
        <table role="presentation" style="width: 100%; border-collapse: collapse;">
          <tr>
            <td align="center" style="padding: 40px 0;">
              <table role="presentation" style="width: 600px; max-width: 100%; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
                <!-- Header -->
                <tr>
                  <td style="padding: 40px 40px 24px; text-align: center; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); border-radius: 8px 8px 0 0;">
                    <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">
                      Set Up Your Account
                    </h1>
                  </td>
                </tr>
                
                <!-- Body -->
                <tr>
                  <td style="padding: 40px;">
                    <p style="margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;">
                      Hello <strong>${name}</strong>,
                    </p>
                    
                    <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #3f3f46;">
                      An admin account has been created for you on <strong>AI Resume Screening</strong>. To start using it, set your password with the button below.
                    </p>
                    
                    <!-- CTA Button -->
                    <table role="presentation" style="width: 100%; margin: 32px 0;">
                      <tr>
                        <td align="center">
                          <a href="${link}" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">
                            Set Your Password
                          </a>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 24px 0 0; font-size: 14px; line-height: 20px; color: #71717a;">
                      <strong>Important:</strong> This link expires in ${expiresIn} and works once. If it expires, ask the person who created your account to send a new one.
                    </p>
                    
                    <p style="margin: 16px 0 0; font-size: 14px; line-height: 20px; color: #71717a;">
                      If the button doesn't work, copy and paste this link into your browser:
                      <br>
                      <a href="${link}" style="color: #8fa31e; word-break: break-all;">${link}</a>
                    </p>
                    
                    <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #e4e4e7;">
                      <p style="margin: 0; font-size: 12px; line-height: 18px; color: #a1a1aa;">
                        If you didn't expect this email, you can safely ignore it.
                      </p>
                    </div>
                  </td>
                </tr>
                
                <!-- Footer -->
                <tr>
                  <td style="padding: 24px 40px; background-color: #f4f4f5; border-radius: 0 0 8px 8px;">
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
