import { getApplicantEmailHTML } from "@/lib/email-templates/applicant-layout";

export function EmailPreview({ subject, message }: { subject: string; message: string }) {
  // We use the same layout logic but rendered client-side or just use dangerouslySetInnerHTML with the string
  // For true fidelity, we might want to share the exact HTML generation logic.
  // The server-side 'getApplicantEmailHTML' returns a full string. 
  // We can try to reuse it if it imports cleanly, OR just replicate the visual structure.
  // The previous implementation in EmailManagementForm was good.
  
  // Basic formatter for newlines if not already HTML
  const formattedMessage = message.includes("<")
    ? message
    : message
        .split("\n")
        .map((line) => `<p style="margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;">${line}</p>`)
        .join("");

    // Use a simplified version of the layout for preview to match what we had
    const html = `
    <div style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #ffffff; height: 100%; border-radius: 8px;">
      <table role="presentation" style="width: 100%; height: 100%; border-collapse: collapse;">
        <tr>
          <td align="center" valign="top" style="padding: 0;">
            <table role="presentation" style="width: 100%; height: 100%; max-width: 100%; background-color: #ffffff; border-radius: 8px; overflow: hidden;">
              <!-- Header -->
              <tr>
                <td style="padding: 30px 30px 20px; text-align: center; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); height: 80px;">
                  <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 600; line-height: 1.2;">
                    ${subject || "No Subject"}
                  </h1>
                </td>
              </tr>
              
              <!-- Body -->
              <tr>
                <td style="padding: 30px; vertical-align: top;">
                  <div style="font-size: 14px; line-height: 22px; color: #3f3f46;">
                    ${formattedMessage || "<span style='color: #9ca3af; font-style: italic;'>Your message will appear here...</span>"}
                  </div>
                  
                  <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e4e4e7;">
                    <p style="margin: 0; font-size: 11px; line-height: 16px; color: #a1a1aa;">
                      You received this email because you applied for a position through our recruitment system.
                    </p>
                  </div>
                </td>
              </tr>
              
              <!-- Footer -->
              <tr>
                <td style="padding: 16px 30px; background-color: #f4f4f5; height: 50px;">
                  <p style="margin: 0; font-size: 11px; line-height: 16px; color: #71717a; text-align: center;">
                    © ${new Date().getFullYear()} Recruitment Team. All rights reserved.
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;

  return (
    <div 
        className="w-full h-full rounded-lg overflow-hidden border border-slate-200"
        dangerouslySetInnerHTML={{ __html: html }} 
    />
  );
}
