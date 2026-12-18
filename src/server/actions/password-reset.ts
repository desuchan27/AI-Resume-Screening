"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { email } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { appUrl } from "@/server/app-url";
import { enforceLimit } from "@/server/services/rate-limit";
import { logger } from "@/lib/logger";

export const requestPasswordReset = defineAction({
  name: "requestPasswordReset",
  access: "public",
  input: z.object({ email }),
  handler: async ({ email: address }) => {
    // Server actions call auth.api directly, which skips better-auth's HTTP rate limit.
    await enforceLimit("reset-email", address);
    try {
      await auth.api.requestPasswordReset({
        body: { email: address, redirectTo: appUrl("/reset-password") },
        headers: await headers(),
      });
    } catch (error) {
      // Same answer either way, so the form can't be used to find out which emails have accounts.
      logger.warn("auth.password_reset_request_failed", { error });
    }
  },
});

export const resetPassword = defineAction({
  name: "resetPassword",
  access: "public",
  input: z.object({
    token: z.string().min(1).max(500),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
      .max(200),
  }),
  handler: async ({ token, newPassword }) => {
    try {
      await auth.api.resetPassword({ body: { token, newPassword }, headers: await headers() });
    } catch (error) {
      logger.warn("auth.password_reset_failed", { error });
      throw new ActionError(
        "INVALID_TOKEN",
        "Failed to reset password. The link may be invalid or expired.",
      );
    }
  },
});
