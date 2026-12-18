"use server";

import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { interviews, jobApplication } from "@/db/schema";
import { id } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { findEmailTemplate } from "@/server/data/email-templates";
import { sendApplicantMessage } from "@/server/services/email/applicant";

const interviewFields = {
  date: z.coerce.date(),
  location: z.string().trim().min(1, "A location is required.").max(300),
  notes: z.string().trim().max(2_000).optional(),
  allDay: z.boolean().optional(),
};

function fillPlaceholders(
  text: string,
  values: { name: string; jobTitle: string; date: Date; allDay: boolean; location: string; notes?: string },
): string {
  const dateText = values.date.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const timeText = values.allDay ? "All Day" : values.date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  return text
    .replace(/{name}/g, values.name)
    .replace(/{jobTitle}/g, values.jobTitle)
    .replace(/{date}/g, dateText)
    .replace(/{time}/g, timeText)
    .replace(/{location}/g, values.location)
    .replace(/{notes}/g, values.notes ? `Note: ${values.notes}` : "");
}

export const createInterview = defineAction({
  name: "createInterview",
  access: "ADMIN",
  input: z.object({
    jobApplicationId: id,
    ...interviewFields,
    emailData: z.object({ subject: z.string().trim().min(1).max(200), message: z.string().trim().min(1).max(10_000) }).optional(),
  }),
  handler: async ({ jobApplicationId, date, location, notes, allDay = false, emailData }) => {
    const applicant = await db.query.jobApplication.findFirst({
      where: eq(jobApplication.id, jobApplicationId),
      columns: { firstName: true, lastName: true, email: true },
      with: { posting: { columns: { title: true } } },
    });
    if (!applicant) throw new ActionError("NOT_FOUND", "Application not found.");

    await db.insert(interviews).values({ id: crypto.randomUUID(), jobApplicationId, date, location, notes, allDay });
    await db.update(jobApplication).set({ status: "INTERVIEW" }).where(eq(jobApplication.id, jobApplicationId));

    // The interview stands even if the email fails; the admin can send it again from the applicant page.
    try {
      const source = emailData ?? (await findEmailTemplate("INTERVIEW"));
      const values = {
        name: `${applicant.firstName} ${applicant.lastName}`,
        jobTitle: applicant.posting?.title || "Job Application",
        date,
        allDay,
        location,
        notes,
      };
      await sendApplicantMessage({
        to: applicant.email,
        subject: fillPlaceholders(source.subject, values),
        message: fillPlaceholders(source.message, values),
      });
    } catch (error) {
      console.error("Failed to send interview email:", error);
    }

    revalidatePath("/recruitment");
    revalidatePath("/history");
  },
});

export const getInterviewByApplicationId = defineAction({
  name: "getInterviewByApplicationId",
  access: "ADMIN",
  input: z.object({ applicationId: id }),
  handler: async ({ applicationId }) => {
    const interview = await db.query.interviews.findFirst({
      where: eq(interviews.jobApplicationId, applicationId),
      orderBy: [desc(interviews.createdAt)],
    });
    return interview ?? null;
  },
});

export const updateInterview = defineAction({
  name: "updateInterview",
  access: "ADMIN",
  input: z.object({ id, ...interviewFields }),
  handler: async ({ id: interviewId, date, location, notes, allDay }) => {
    const [updated] = await db
      .update(interviews)
      .set({ date, location, notes: notes ?? null, ...(allDay !== undefined && { allDay }), updatedAt: new Date() })
      .where(eq(interviews.id, interviewId))
      .returning({ id: interviews.id });
    if (!updated) throw new ActionError("NOT_FOUND", "Interview not found.");

    revalidatePath("/recruitment");
    revalidatePath("/history");
  },
});
