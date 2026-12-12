"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { appUrl } from "@/server/app-url";

interface PasswordResetResponse {
  success: boolean;
  message?: string;
  error?: string;
}

export async function requestPasswordReset(
  email: string
): Promise<PasswordResetResponse> {
  try {
    await auth.api.requestPasswordReset({
      body: {
        email,
        redirectTo: appUrl("/reset-password"),
      },
      headers: await headers(),
    });

    return {
      success: true,
      message: "If an account exists with that email, a password reset link has been sent.",
    };
  } catch (error) {
    console.error("Password reset request error:", error);
    // Same answer either way, so the form can't be used to find out which emails have accounts.
    return {
      success: true,
      message: "If an account exists with that email, a password reset link has been sent.",
    };
  }
}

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