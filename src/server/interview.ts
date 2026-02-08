"use server";

import { db } from "@/db/drizzle";
import { interviews, jobApplication } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export type CreateInterviewData = {
  jobApplicationId: string;
  date: Date;
  location: string;
  notes?: string;
  allDay?: boolean;
};

export async function createInterview(data: CreateInterviewData) {
  try {
    const { jobApplicationId, date, location, notes, allDay } = data;

    // Create the interview
    await db.insert(interviews).values({
      id: crypto.randomUUID(),
      jobApplicationId,
      date,
      location,
      notes,
      allDay: allDay || false,
    });

    // Update application status to INTERVIEW
    await db
      .update(jobApplication)
      .set({ status: "INTERVIEW" })
      .where(eq(jobApplication.id, jobApplicationId));

    revalidatePath("/recruitment");
    revalidatePath("/history");
    
    return { success: true };
  } catch (error) {
    console.error("Error creating interview:", error);
    return { success: false, error: "Failed to schedule interview" };
  }
}

export async function getInterviewByApplicationId(applicationId: string) {
  try {
    const interview = await db.query.interviews.findFirst({
      where: eq(interviews.jobApplicationId, applicationId),
      orderBy: [desc(interviews.createdAt)], // Get latest if multiple
    });

    return { success: true, interview };
  } catch (error) {
    console.error("Error fetching interview:", error);
    return { success: false, error: "Failed to fetch interview details" };
  }
}

export async function updateInterview(id: string, data: Partial<CreateInterviewData>) {
  try {
    await db
      .update(interviews)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(interviews.id, id));

    revalidatePath("/recruitment");
    revalidatePath("/history");

    return { success: true };
  } catch (error) {
    console.error("Error updating interview:", error);
    return { success: false, error: "Failed to update interview" };
  }
}
