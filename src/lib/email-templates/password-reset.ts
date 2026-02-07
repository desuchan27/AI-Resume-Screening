export function getPasswordResetEmailHTML(
  firstName: string,
  lastName: string,
  resetLink: string,
  expiresIn: string
): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Password Reset Request</title>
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
                      Password Reset Request
                    </h1>
                  </td>
                </tr>
                
                <!-- Body -->
                <tr>
                  <td style="padding: 40px;">
                    <p style="margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;">
                      Hello <strong>${firstName} ${lastName}</strong>,
                    </p>
                    
                    <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #3f3f46;">
                      We received a request to reset your password for your <strong>MJHS AI Resume Screening</strong> admin account. Click the button below to set a new password.
                    </p>
                    
                    <!-- CTA Button -->
                    <table role="presentation" style="width: 100%; margin: 32px 0;">
                      <tr>
                        <td align="center">
                          <a href="${resetLink}" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">
                            Reset Your Password
                          </a>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 24px 0 0; font-size: 14px; line-height: 20px; color: #71717a;">
                      <strong>Important:</strong> This password reset link will expire in ${expiresIn}. If you don't reset your password within this time, you'll need to request a new link.
                    </p>
                    
                    <p style="margin: 16px 0 0; font-size: 14px; line-height: 20px; color: #71717a;">
                      If the button doesn't work, copy and paste this link into your browser:
                      <br>
                      <a href="${resetLink}" style="color: #8fa31e; word-break: break-all;">${resetLink}</a>
                    </p>
                    
                    <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #e4e4e7;">
                      <p style="margin: 0; font-size: 12px; line-height: 18px; color: #a1a1aa;">
                        If you didn't request this password reset, you can safely ignore this email. Your password will not be changed.
                      </p>
                    </div>
                  </td>
                </tr>
                
                <!-- Footer -->
                <tr>
                  <td style="padding: 24px 40px; background-color: #f4f4f5; border-radius: 0 0 8px 8px;">
                    <p style="margin: 0; font-size: 12px; line-height: 18px; color: #71717a; text-align: center;">
                      © ${new Date().getFullYear()} MJHS Recruitment Team. All rights reserved.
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
