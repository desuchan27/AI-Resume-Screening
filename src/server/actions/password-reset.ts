"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db/drizzle";
import { user, emailLogs } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getResendClient } from "@/server/services/resend";
import { PASSWORD_RESET_LINK_MINUTES } from "@/lib/password-policy";

interface PasswordResetResponse {
  success: boolean;
  message?: string;
  error?: string;
}

// Send password reset email (called by better-auth)
export async function sendPasswordResetEmail(
  email: string,
  resetLink: string
): Promise<void> {
  try {
    // Get user details
    const userData = await db
      .select()
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    const resend = getResendClient();
    if (userData.length === 0 || !resend) {
      return;
    }

    const { getPasswordResetEmailHTML } = await import(
      "@/lib/email-templates/password-reset"
    );

    const htmlContent = getPasswordResetEmailHTML(
      userData[0].firstName,
      userData[0].lastName,
      resetLink,
      `${PASSWORD_RESET_LINK_MINUTES} minutes`
    );

    const { error } = await resend.emails.send({
      from: "Recruitment <recruitment@ai-resume-screening-project.me>",
      to: [email],
      subject: "Password Reset Request",
      html: htmlContent,
    });

    if (error) {
      console.error("Resend error:", error);
      return;
    }

    // Log the email
    try {
      await db.insert(emailLogs).values({
        id: crypto.randomUUID(),
        recipientEmail: email,
        subject: "Password Reset Request",
        message: `Password reset link sent to ${userData[0].firstName} ${userData[0].lastName}`,
        status: "SENT",
      });
    } catch (logError) {
      console.error("Failed to log email to database:", logError);
    }
  } catch (error) {
    console.error("Failed to send password reset email:", error);
  }
}

// Request password reset using better-auth
export async function requestPasswordReset(
  email: string
): Promise<PasswordResetResponse> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://ai-resume-screening-amber.vercel.app";
    await auth.api.requestPasswordReset({
      body: {
        email,
        redirectTo: `${baseUrl}/reset-password`,
      },
      headers: await headers(),
    });

    return {
      success: true,
      message: "If an account exists with that email, a password reset link has been sent.",
    };
  } catch (error) {
    console.error("Password reset request error:", error);
    // For security, still return success to prevent email enumeration
    return {
      success: true,
      message: "If an account exists with that email, a password reset link has been sent.",
    };
  }
}

// Reset password using better-auth
export async function resetPassword(
  token: string,
  newPassword: string
): Promise<PasswordResetResponse> {
  try {
    await auth.api.resetPassword({
      body: { token, newPassword },
      headers: await headers(),
    });

    return {
      success: true,
      message: "Your password has been reset successfully.",
    };
  } catch (error) {
    console.error("Password reset error:", error);
    return {
      success: false,
      error: "Failed to reset password. The link may be invalid or expired.",
    };
  }
}