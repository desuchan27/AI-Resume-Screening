"use server";

import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { noInput } from "@/schemas/common";
import { changePasswordSchema, myAccountSchema } from "@/schemas/account";
import { ActionError, defineAction } from "@/server/actions/define-action";

function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string } })?.cause;
  return (error as { code?: string })?.code === "23505" || cause?.code === "23505";
}

export const getCurrentUser = defineAction({
  name: "getCurrentUser",
  access: "session",
  input: noInput,
  handler: async (_, { session }) => {
    const [currentUser] = await db
      .select({
        id: user.id,
        name: user.name,
        firstName: user.firstName,
        middleInitial: user.middleInitial,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
      })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);
    if (!currentUser) throw new ActionError("NOT_FOUND", "User not found.");
    return currentUser;
  },
});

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
        throw new ActionError("CONFLICT", "Another account already uses this email.", { email: ["Already in use."] });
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
      console.error("Error changing password:", error);
      throw new ActionError("INVALID_PASSWORD", "Failed to change password. Please check your current password.");
    }
  },
});
