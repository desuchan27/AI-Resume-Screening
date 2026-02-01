"use server";

import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

interface SendEmailResponse {
  success: boolean;
  error?: string;
  data?: any;
}

export async function sendApplicantEmail(
  email: string,
  subject: string,
  message: string
): Promise<SendEmailResponse> {
  try {
    if (!process.env.RESEND_API_KEY) {
      return { success: false, error: "Missing Resend API Key" };
    }

    const { data, error } = await resend.emails.send({
      from: "Acme Recruitment <onboarding@resend.dev>",
      to: [email],
      subject: subject,
      // Convert newlines to breaks for simple formatting
      html: `
        <div style="font-family: sans-serif; font-size: 16px; line-height: 1.5; color: #333;">
          ${message.split('\n').map(line => `<p style="margin: 0 0 1em;">${line}</p>`).join('')}
        </div>
      `,
    });

    if (error) {
      console.error("Resend error:", error);
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Server action error:", error);
    return { success: false, error: "Failed to send email internal server error" };
  }
}
