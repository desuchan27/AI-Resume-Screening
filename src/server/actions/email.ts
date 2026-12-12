"use server";

import { getResendClient } from "@/server/services/resend";

import { db } from "@/db/drizzle";
import { emailLogs } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { requireRole } from "@/server/auth/guards";

interface SendEmailResponse {
  success: boolean;
  error?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Resend's response data; typed when email moves to a service in SEC-04
  data?: any;
}

export async function sendApplicantEmail(
  email: string,
  subject: string,
  message: string
): Promise<SendEmailResponse> {
  await requireRole("ADMIN");

  try {
    const resend = getResendClient();
    if (!resend) {
      return { success: false, error: "Missing Resend API Key" };
    }

    const { getApplicantEmailHTML } = await import("@/lib/email-templates/applicant-layout");

    const htmlContent = getApplicantEmailHTML(
      "", // Recipient name is embedded in the message usually, or we could extract it if we changed the potential caller signature
      subject,
      message
    );

    const { data, error } = await resend.emails.send({
      from: "Recruitment <recruitment@ai-resume-screening-project.me>",
      to: [email],
      subject: subject,
      html: htmlContent,
    });

    if (error) {
      console.error("Resend error:", error);
      return { success: false, error: error.message };
    }

    try {
      await db.insert(emailLogs).values({
        id: crypto.randomUUID(),
        recipientEmail: email,
        subject: subject,
        message: message,
        status: "SENT",
      });
    } catch (logError) {
      console.error("Failed to log email to database:", logError);
      // A logging failure doesn't fail the send.
    }

    return { success: true, data };
  } catch (error) {
    console.error("Server action error:", error);
    return { success: false, error: "Failed to send email internal server error" };
  }
}

export async function sendAdminInvitationEmail(
  email: string,
  firstName: string,
  lastName: string,
  inviteLink: string
): Promise<SendEmailResponse> {
  try {
    const resend = getResendClient();
    if (!resend) {
      return { success: false, error: "Missing Resend API Key" };
    }

    const { getAdminInvitationEmailHTML } = await import("@/lib/email-templates/admin-invitation");
    
    const htmlContent = getAdminInvitationEmailHTML(
      firstName,
      lastName,
      inviteLink,
      "24 hours"
    );

    const { data, error } = await resend.emails.send({
      from: "Recruitment <recruitment@ai-resume-screening-project.me>",
      to: [email],
      subject: "Admin Invitation - Set Your Password",
      html: htmlContent,
    });

    if (error) {
      console.error("Resend error:", error);
      return { success: false, error: error.message };
    }

    try {
      await db.insert(emailLogs).values({
        id: crypto.randomUUID(),
        recipientEmail: email,
        subject: "Admin Invitation - Set Your Password",
        message: `Invitation sent to ${firstName} ${lastName}`,
        status: "SENT",
      });
    } catch (logError) {
      console.error("Failed to log email to database:", logError);
    }

    return { success: true, data };
  } catch (error) {
    console.error("Server action error:", error);
    return { success: false, error: "Failed to send invitation email" };
  }
}

export async function getApplicantEmails(email: string) {
    await requireRole("ADMIN");

    try {
        const logs = await db.select()
            .from(emailLogs)
            .where(eq(emailLogs.recipientEmail, email))
            .orderBy(desc(emailLogs.sentAt));
        
        return { success: true, logs };
    } catch (error) {
        console.error("Failed to fetch email logs:", error);
        return { success: false, logs: [] };
    }
}

export async function sendApplicationConfirmationEmail(
  email: string,
  jobTitle: string,
  applicantData: any // Using any to avoid complex type imports here, or we can import ApplicantData if needed
): Promise<SendEmailResponse> {
    try {
        const resend = getResendClient();
        if (!resend) {
            return { success: false, error: "Missing Resend API Key" };
        }

        const { getApplicationConfirmationEmailHTML } = await import("@/lib/email-templates/application-confirmation");
        const htmlContent = getApplicationConfirmationEmailHTML(jobTitle, applicantData);
        const subject = `Application Received - ${jobTitle}`;

        const { data, error } = await resend.emails.send({
            from: "Recruitment <recruitment@ai-resume-screening-project.me>",
            to: [email],
            subject: subject,
            html: htmlContent,
        });

        if (error) {
            console.error("Resend error:", error);
            return { success: false, error: error.message };
        }

        try {
            await db.insert(emailLogs).values({
                id: crypto.randomUUID(),
                recipientEmail: email,
                subject: subject,
                message: "Application Confirmation Email",
                status: "SENT",
            });
        } catch (logError) {
             console.error("Failed to log email:", logError);
        }

        return { success: true, data };
    } catch (error) {
        console.error("Failed to send confirmation email:", error);
        return { success: false, error: "Failed to send confirmation email" };
    }
}
