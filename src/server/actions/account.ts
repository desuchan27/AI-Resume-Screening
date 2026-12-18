"use server";

import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { changePasswordSchema, myAccountSchema } from "@/schemas/account";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { logger } from "@/lib/logger";

function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string } })?.cause;
  return (error as { code?: string })?.code === "23505" || cause?.code === "23505";
}

export const updateMyAccount = defineAction({
  name: "updateMyAccount",
  access: "session",
  input: myAccountSchema,
  handler: async ({ firstName, middleInitial, lastName, email }, { session }) => {
    const name = `${firstName} ${middleInitial ? `${middleInitial}.` : ""} ${lastName}`;
    try {
      await db
        .update(user)
        .set({ firstName, middleInitial: middleInitial || null, lastName, email, name })
        .where(eq(user.id, session.user.id));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ActionError("CONFLICT", "Another account already uses this email.", {
          email: ["Already in use."],
        });
      }
      throw error;
    }
  },
});

export const changeMyPassword = defineAction({
  name: "changeMyPassword",
  access: "session",
  input: changePasswordSchema,
  handler: async ({ currentPassword, newPassword }) => {
    try {
      await auth.api.changePassword({
        body: { currentPassword, newPassword, revokeOtherSessions: false },
        headers: await headers(),
      });
    } catch (error) {
      logger.warn("auth.password_change_failed", { error });
      throw new ActionError(
        "INVALID_PASSWORD",
        "Failed to change password. Please check your current password.",
      );
    }
  },
});
