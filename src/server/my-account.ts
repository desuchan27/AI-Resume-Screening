"use server";
import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { eq } from "drizzle-orm";

// Get current user's account info
export const getCurrentUser = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      return { success: false, message: "Not authenticated" };
    }

    const currentUser = await db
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

    if (!currentUser[0]) {
      return { success: false, message: "User not found" };
    }

    return { success: true, user: currentUser[0] };
  } catch (error) {
    console.error("Error fetching current user:", error);
    return { success: false, message: "Failed to fetch user info" };
  }
};

// Update current user's account info
export const updateMyAccount = async (data: {
  firstName: string;
  middleInitial?: string;
  lastName: string;
  email: string;
}) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      return { success: false, message: "Not authenticated" };
    }

    const name = `${data.firstName} ${
      data.middleInitial ? data.middleInitial + "." : ""
    } ${data.lastName}`;

    await db
      .update(user)
      .set({
        firstName: data.firstName,
        middleInitial: data.middleInitial || null,
        lastName: data.lastName,
        email: data.email,
        name,
      })
      .where(eq(user.id, session.user.id));

    return { success: true, message: "Account updated successfully" };
  } catch (error) {
    console.error("Error updating account:", error);
    return { success: false, message: "Failed to update account" };
  }
};

// Change current user's password
export const changeMyPassword = async (
  currentPassword: string,
  newPassword: string
) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      return { success: false, message: "Not authenticated" };
    }

    // Use better-auth's changePassword API
    await auth.api.changePassword({
      body: {
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      },
      headers: await headers(),
    });

    return { success: true, message: "Password changed successfully" };
  } catch (error) {
    console.error("Error changing password:", error);
    return {
      success: false,
      message: "Failed to change password. Please check your current password.",
    };
  }
};
