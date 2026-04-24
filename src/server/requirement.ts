"use server";

import { headers } from "next/headers";
import { db } from "@/db/drizzle";
import { jobRequirement } from "@/db/schema";
import { auth } from "@/lib/auth";
import { eq } from "drizzle-orm";

/**
 * Get all job requirements
 */
export const getAllRequirements = async () => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can view requirements");
    }

    const requirements = await db
      .select()
      .from(jobRequirement)
      .orderBy(jobRequirement.order);

    return { success: true, requirements };
  } catch (error) {
    console.error("Error fetching requirements:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch requirements. Please try again.",
    };
  }
};

/**
 * Create a new requirement
 */
export const createRequirement = async (
  jobPostingId: string,
  name: string,
  isMandatory: boolean = true,
  acceptsMultiple: boolean = false,
  fileType: "image" | "pdf" = "pdf"
) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can create requirements");
    }

    if (!name.trim()) {
      throw new Error("Requirement name is required");
    }

    // Get all global requirement templates, ordered by order field
    const requirements = await db
      .select()
      .from(jobRequirement)
      .orderBy(jobRequirement.order);
    
    const maxOrder = requirements.length > 0
      ? Math.max(...requirements.map(r => r.order || 0))
      : 0;

    const [newRequirement] = await db
      .insert(jobRequirement)
      .values({
        id: crypto.randomUUID(),
        jobPostingId,
        name: name.trim(),
        isMandatory,
        acceptsMultiple,
        fileType,
        order: maxOrder + 1,
      })
      .returning();

    return { success: true, requirement: newRequirement };
  } catch (error) {
    console.error("Error creating requirement:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to create requirement. Please try again.",
    };
  }
};

/**
 * Update an existing requirement
 */
export const updateRequirement = async (
  id: string,
  name: string,
  isMandatory: boolean,
  acceptsMultiple: boolean,
  fileType?: "image" | "pdf"
) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can update requirements");
    }

    if (!name.trim()) {
      throw new Error("Requirement name is required");
    }

    const [updatedRequirement] = await db
      .update(jobRequirement)
      .set({
        name: name.trim(),
        isMandatory,
        acceptsMultiple,
        ...(fileType && { fileType }),
      })
      .where(eq(jobRequirement.id, id))
      .returning();

    if (!updatedRequirement) {
      throw new Error("Requirement not found");
    }

    return { success: true, requirement: updatedRequirement };
  } catch (error) {
    console.error("Error updating requirement:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update requirement. Please try again.",
    };
  }
};

/**
 * Delete a requirement
 */
export const deleteRequirement = async (id: string) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can delete requirements");
    }

    await db.delete(jobRequirement).where(eq(jobRequirement.id, id));

    return { success: true, message: "Requirement deleted successfully" };
  } catch (error) {
    console.error("Error deleting requirement:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to delete requirement. Please try again.",
    };
  }
};

/**
 * Update the order of requirements after drag and drop
 */
export const updateRequirementsOrder = async (
  requirementIds: string[]
) => {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session) {
      throw new Error("Unauthorized: You must be logged in");
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERADMIN") {
      throw new Error("Unauthorized: Only admins can update requirements");
    }

    // Update each requirement's order based on its position in the array
    await Promise.all(
      requirementIds.map((id, index) =>
        db
          .update(jobRequirement)
          .set({ order: index })
          .where(eq(jobRequirement.id, id))
      )
    );

    return { success: true, message: "Order updated successfully" };
  } catch (error) {
    console.error("Error updating order:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update order. Please try again.",
    };
  }
};
