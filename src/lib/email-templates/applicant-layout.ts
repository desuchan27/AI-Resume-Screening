
export function getApplicantEmailHTML(
  recipientName: string,
  subject: string,
  messageBody: string,
  ctaLink?: string,
  ctaText?: string
): string {
  // Convert newlines to breaks if the message doesn't contain HTML tags
  const formattedMessage = messageBody.includes("<")
    ? messageBody
    : messageBody
        .split("\n")
        .map((line) => `<p style="margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;">${line}</p>`)
        .join("");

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
            <td align="center" style="padding: 40px 0;">
              <table role="presentation" style="width: 600px; max-width: 100%; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
                <!-- Header -->
                <tr>
                  <td style="padding: 40px 40px 24px; text-align: center; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); border-radius: 8px 8px 0 0;">
                    <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600; line-height: 1.2;">
                      ${subject}
                    </h1>
                  </td>
                </tr>
                
                <!-- Body -->
                <tr>
                  <td style="padding: 40px;">
                    <!-- Greeting is often included in the message body by default in previous templates, 
                         but let's ensure we control the styling of the content -->
                    
                    <div style="font-size: 16px; line-height: 24px; color: #3f3f46;">
                      ${formattedMessage}
                    </div>
                    
                    ${
                      ctaLink && ctaText
                        ? `
                    <!-- CTA Button -->
                    <table role="presentation" style="width: 100%; margin: 32px 0;">
                      <tr>
                        <td align="center">
                          <a href="${ctaLink}" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">
                            ${ctaText}
                          </a>
                        </td>
                      </tr>
                    </table>
                    `
                        : ""
                    }
                    
                    <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #e4e4e7;">
                      <p style="margin: 0; font-size: 12px; line-height: 18px; color: #a1a1aa;">
                        You received this email because you applied for a position through our recruitment system.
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
