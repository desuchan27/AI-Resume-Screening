"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { interviews, jobApplication } from "@/db/schema";
import { applicationStatus, id, pathname } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { GeminiNotConfiguredError } from "@/server/services/gemini";
import { analyzeStoredApplication, ScreeningError } from "@/server/services/screening";

// Applications in the open hiring round only: archived ones have a batch.
export const updateApplicationStatus = defineAction({
  name: "updateApplicationStatus",
  access: "ADMIN",
  input: z.object({
    applicationId: id,
    status: applicationStatus,
    revalidatePath: pathname.optional(),
  }),
  handler: async ({ applicationId, status, revalidatePath: path }) => {
    const [currentApp] = await db
      .select({ status: jobApplication.status })
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId))
      .limit(1);
    if (!currentApp) throw new ActionError("NOT_FOUND", "Application not found.");

    // Leaving INTERVIEW cancels the scheduled interview.
    if (currentApp.status === "INTERVIEW" && status !== "INTERVIEW") {
      await db.delete(interviews).where(eq(interviews.jobApplicationId, applicationId));
    }

    const [updatedApplication] = await db
      .update(jobApplication)
      .set({ status })
      .where(eq(jobApplication.id, applicationId))
      .returning();

    if (path) revalidatePath(path);
    return updatedApplication;
  },
});

export const reAnalyzeApplication = defineAction({
  name: "reAnalyzeApplication",
  access: "ADMIN",
  input: z.object({ applicationId: id, revalidatePath: pathname.optional() }),
  handler: async ({ applicationId, revalidatePath: path }) => {
    try {
      await analyzeStoredApplication(applicationId);
    } catch (error) {
      if (error instanceof ScreeningError || error instanceof GeminiNotConfiguredError) {
        throw new ActionError("UNAVAILABLE", error.message);
      }
      throw error;
    }
    if (path) revalidatePath(path);
  },
});
