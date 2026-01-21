"use server";
import { headers } from "next/headers";

import { db } from "@/db/drizzle";
import { user, account } from "@/db/schema";
import { auth } from "@/lib/auth";

import { eq } from "drizzle-orm";

export const createAdmin = async (
  email: string,
  password: string,
  firstName: string,
  middleInitial: string,
  lastName: string,
) => {
  try {
    // check for existing superadmins
    const superAdmins = await db
      .select()
      .from(user)
      .where(eq(user.role, "SUPERADMIN"));

    // Determine role
    const role = superAdmins.length === 0 ? "SUPERADMIN" : "ADMIN";

    // If creating a regular admin, check authorization
    if (role === "ADMIN") {
      const session = await auth.api.getSession({ headers: await headers() });
      if (!session || session.user.role !== "SUPERADMIN") {
        return { success: false, message: "Unauthorized" };
      }
    }

    // Check if email already exists
    const existingUser = await db
      .select()
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existingUser.length > 0) {
      return { success: false, message: "Email already exists" };
    }

    const name = `${firstName} ${
      middleInitial ? middleInitial + "." : ""
    } ${lastName}`;

    // Use better-auth's signUpEmail WITHOUT headers to avoid session switching
    // This creates the user with proper password hashing but doesn't log them in
    await auth.api.signUpEmail({
      body: {
        email,
        password,
        firstName,
        middleInitial: middleInitial || "",
        lastName,
        name,
      },
      // NOT passing headers here prevents auto-login
    });

    // Update the role after creation
    await db
      .update(user)
      .set({ role })
      .where(eq(user.email, email));

    return { success: true };
  } catch (error) {
    console.error("Error creating admin:", error);
    return { success: false, message: "Something went wrong." };
  }
};

export const signIn = async (email: string, password: string) => {
  try {
    await auth.api.signInEmail({
      body: {
        email,
        password,
      },
    });
    return { success: true };
  } catch (error) {
    console.error("Sign in error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Sign in failed. Please check your credentials.",
    };
  }
};

// Get all admins (SUPERADMIN only)
export const getAllAdmins = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session || session.user.role !== "SUPERADMIN") {
      return { success: false, message: "Unauthorized" };
    }

    const admins = await db
      .select({
        id: user.id,
        name: user.name,
        firstName: user.firstName,
        middleInitial: user.middleInitial,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      })
      .from(user);

    return { success: true, admins };
  } catch (error) {
    console.error("Error fetching admins:", error);
    return { success: false, message: "Failed to fetch admins" };
  }
};

// Update admin (SUPERADMIN only)
export const updateAdmin = async (
  id: string,
  data: {
    firstName: string;
    middleInitial?: string;
    lastName: string;
    email: string;
    role: "ADMIN" | "SUPERADMIN";
    password?: string;
  }
) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session || session.user.role !== "SUPERADMIN") {
      return { success: false, message: "Unauthorized" };
    }

    // Check if trying to demote the last SUPERADMIN
    if (data.role === "ADMIN") {
      const currentUser = await db
        .select()
        .from(user)
        .where(eq(user.id, id))
        .limit(1);

      if (currentUser[0]?.role === "SUPERADMIN") {
        const superAdminCount = await db
          .select()
          .from(user)
          .where(eq(user.role, "SUPERADMIN"));

        if (superAdminCount.length <= 1) {
          return {
            success: false,
            message: "Cannot demote the last SUPERADMIN",
          };
        }
      }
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
        role: data.role,
        name,
      })
      .where(eq(user.id, id));

    // Update password if provided
    if (data.password) {
      const crypto_module = await import("crypto");
      const salt = crypto_module.randomBytes(16).toString("hex");
      const hashedPassword = crypto_module
        .pbkdf2Sync(data.password, salt, 10000, 64, "sha256")
        .toString("hex");
      const storedPassword = `${salt}:${hashedPassword}`;

      await db
        .update(account)
        .set({ password: storedPassword })
        .where(eq(account.userId, id));
    }

    return { success: true, message: "Admin updated successfully" };
  } catch (error) {
    console.error("Error updating admin:", error);
    return { success: false, message: "Failed to update admin" };
  }
};

// Delete admin (SUPERADMIN only)
export const deleteAdmin = async (id: string) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session || session.user.role !== "SUPERADMIN") {
      return { success: false, message: "Unauthorized" };
    }

    // Prevent deleting yourself
    if (session.user.id === id) {
      return { success: false, message: "Cannot delete your own account" };
    }

    // Check if trying to delete the last SUPERADMIN
    const targetUser = await db
      .select()
      .from(user)
      .where(eq(user.id, id))
      .limit(1);

    if (targetUser[0]?.role === "SUPERADMIN") {
      const superAdminCount = await db
        .select()
        .from(user)
        .where(eq(user.role, "SUPERADMIN"));

      if (superAdminCount.length <= 1) {
        return {
          success: false,
          message: "Cannot delete the last SUPERADMIN",
        };
      }
    }

    await db.delete(user).where(eq(user.id, id));

    return { success: true, message: "Admin deleted successfully" };
  } catch (error) {
    console.error("Error deleting admin:", error);
    return { success: false, message: "Failed to delete admin" };
  }
};

