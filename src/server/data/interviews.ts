import "server-only";
import { cache } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { interviews } from "@/db/schema";
import { requireRole } from "@/server/auth/guards";

export type ScheduledInterview = { id: string; date: Date; location: string; notes: string | null };

export const getInterviewForApplication = cache(
  async (applicationId: string): Promise<ScheduledInterview | null> => {
    await requireRole("ADMIN");
    const [interview] = await db
      .select({
        id: interviews.id,
        date: interviews.date,
        location: interviews.location,
        notes: interviews.notes,
      })
      .from(interviews)
      .where(eq(interviews.jobApplicationId, applicationId))
      .orderBy(desc(interviews.createdAt))
      .limit(1);
    return interview ?? null;
  },
);
