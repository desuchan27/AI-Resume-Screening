"use server";
import { headers } from "next/headers";
import crypto from "crypto";

import { db } from "@/db/drizzle";
import { user, account, adminInvitation } from "@/db/schema";
import { auth } from "@/lib/auth";
import { sendAdminInvitationEmail } from "@/server/actions/email";

import { eq, and } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";


// Invite admin (SUPERADMIN only)
export const inviteAdmin = async (
  email: string,
  firstName: string,
  middleInitial: string,
  lastName: string,
  role: "ADMIN" | "SUPERADMIN"
) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    
    // Only SUPERADMIN can invite
    if (!session || session.user.role !== "SUPERADMIN") {
      return { success: false, message: "Unauthorized. Only SUPERADMIN can invite admins." };
    }

    // Check if email already exists in user table
    const existingUser = await db
      .select()
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existingUser.length > 0) {
      return { success: false, message: "Email already exists" };
    }

    // Check if there's already a pending invitation for this email
    const existingInvitation = await db
      .select()
      .from(adminInvitation)
      .where(eq(adminInvitation.email, email))
      .limit(1);

    if (existingInvitation.length > 0) {
      return { success: false, message: "An invitation has already been sent to this email" };
    }

    // Generate secure token
    const token = crypto.randomBytes(32).toString("hex");
    
    // Set expiration to 24 hours from now
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    // Create invitation record
    await db.insert(adminInvitation).values({
      id: uuidv4(),
      email,
      token,
      role,
      invitedBy: session.user.id,
      firstName,
      middleInitial: middleInitial || null,
      lastName,
      expiresAt,
    });

    // Send invitation email
    const inviteLink = `${process.env.NEXT_PUBLIC_APP_URL || 'https://ai-resume-screening-amber.vercel.app'}/setup-password/${token}`;
    const emailResult = await sendAdminInvitationEmail(
      email,
      firstName,
      lastName,
      inviteLink
    );

    if (!emailResult.success) {
      // If email fails, delete the invitation
      await db.delete(adminInvitation).where(eq(adminInvitation.token, token));
      return { success: false, message: "Failed to send invitation email" };
    }

    return { success: true, message: `Invitation sent to ${email}` };
  } catch (error) {
    console.error("Error inviting admin:", error);
    return { success: false, message: "Something went wrong." };
  }
};

// Get invitation by token
export const getInvitation = async (token: string) => {
  try {
    const invitation = await db
      .select()
      .from(adminInvitation)
      .where(eq(adminInvitation.token, token))
      .limit(1);

    if (invitation.length === 0) {
      return { success: false, message: "Invalid invitation token" };
    }

    const inv = invitation[0];

    // Check if expired
    if (new Date() > inv.expiresAt) {
      // Clean up expired invitation
      await db.delete(adminInvitation).where(eq(adminInvitation.token, token));
      return { success: false, message: "This invitation has expired" };
    }

    return {
      success: true,
      invitation: inv,
    };
  } catch (error) {
    console.error("Error getting invitation:", error);
    return { success: false, message: "Failed to retrieve invitation" };
  }
};

// Accept invitation and create admin account
export const acceptInvitation = async (token: string, password: string) => {
  try {
    // Get and validate invitation
    const invitationResult = await getInvitation(token);
    
    if (!invitationResult.success || !invitationResult.invitation) {
      return { success: false, message: invitationResult.message };
    }

    const invitation = invitationResult.invitation;

    // Check if email already exists (in case user was created between invitation and acceptance)
    const existingUser = await db
      .select()
      .from(user)
      .where(eq(user.email, invitation.email))
      .limit(1);

    if (existingUser.length > 0) {
      // Clean up invitation
      await db.delete(adminInvitation).where(eq(adminInvitation.token, token));
      return { success: false, message: "An account with this email already exists" };
    }

    const name = `${invitation.firstName} ${
      invitation.middleInitial ? invitation.middleInitial + "." : ""
    } ${invitation.lastName}`;

    // Create user account using better-auth
    await auth.api.signUpEmail({
      body: {
        email: invitation.email,
        password,
        firstName: invitation.firstName,
        middleInitial: invitation.middleInitial || "",
        lastName: invitation.lastName,
        name,
      },
    });

    // Update the user with role and mark email as verified
    await db
      .update(user)
      .set({ 
        role: invitation.role,
        emailVerified: true,
      })
      .where(eq(user.email, invitation.email));

    // Delete the invitation
    await db.delete(adminInvitation).where(eq(adminInvitation.token, token));

    return { success: true, message: "Account created successfully" };
  } catch (error) {
    console.error("Error accepting invitation:", error);
    return { success: false, message: "Failed to create account" };
  }
};

// Get all pending invitations (SUPERADMIN only)
export const getPendingInvitations = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    
    // Only SUPERADMIN can view pending invitations
    if (!session || session.user.role !== "SUPERADMIN") {
      return { success: false, message: "Unauthorized" };
    }

    const invitations = await db
      .select({
        id: adminInvitation.id,
        email: adminInvitation.email,
        firstName: adminInvitation.firstName,
        middleInitial: adminInvitation.middleInitial,
        lastName: adminInvitation.lastName,
        role: adminInvitation.role,
        expiresAt: adminInvitation.expiresAt,
        createdAt: adminInvitation.createdAt,
      })
      .from(adminInvitation)
      .orderBy(adminInvitation.createdAt);

    // Filter out expired invitations and clean them up
    const now = new Date();
    const validInvitations = [];
    
    for (const inv of invitations) {
      if (now > inv.expiresAt) {
        // Delete expired invitation
        await db.delete(adminInvitation).where(eq(adminInvitation.id, inv.id));
      } else {
        validInvitations.push(inv);
      }
    }

    return { success: true, invitations: validInvitations };
  } catch (error) {
    console.error("Error getting pending invitations:", error);
    return { success: false, message: "Failed to retrieve invitations" };
  }
};

// Cancel/delete an invitation (SUPERADMIN only)
export const cancelInvitation = async (invitationId: string) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    
    // Only SUPERADMIN can cancel invitations
    if (!session || session.user.role !== "SUPERADMIN") {
      return { success: false, message: "Unauthorized" };
    }

    // Delete the invitation
    await db.delete(adminInvitation).where(eq(adminInvitation.id, invitationId));

    return { success: true, message: "Invitation cancelled successfully" };
  } catch (error) {
    console.error("Error cancelling invitation:", error);
    return { success: false, message: "Failed to cancel invitation" };
  }
};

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

