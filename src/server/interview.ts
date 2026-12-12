"use server";

import { db } from "@/db/drizzle";
import { interviews, jobApplication } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/auth/guards";

export type CreateInterviewData = {
  jobApplicationId: string;
  date: Date;
  location: string;
  notes?: string;
  allDay?: boolean;
  emailData?: {
    subject: string;
    message: string;
  };
};

export async function createInterview(data: CreateInterviewData) {
  await requireRole("ADMIN");

  try {
    const { jobApplicationId, date, location, notes, allDay, emailData } = data;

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

    // --- Send Interview Invitation Email ---
    try {
      // 1. Fetch applicant details with job title
      const applicant = await db.query.jobApplication.findFirst({
        where: eq(jobApplication.id, jobApplicationId),
        columns: {
          firstName: true,
          lastName: true,
          email: true,
        },
        with: {
            posting: {
                columns: {
                    title: true
                }
            }
        }
      });

      if (applicant && applicant.email) {
        let subject = "";
        let message = "";
        const jobTitle = applicant.posting?.title || "Job Application";

        // If custom email data is provided, use it directly (placeholders already handled or text edited by user)
        if (emailData) {
            subject = emailData.subject;
            message = emailData.message;
        } else {
            // ... OTHERWISE use the default template logic ...
            // 2. Fetch email template
            const { getEmailTemplate } = await import("@/server/actions/email-templates");
            const { template } = await getEmailTemplate("INTERVIEW");
    
            if (template) {
              subject = template.subject;
              message = template.message;
              
              // 3. Format Date/Time
              const dateStr = date.toLocaleDateString("en-US", { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              });
              
              const timeStr = allDay 
                ? "All Day" 
                : date.toLocaleTimeString("en-US", { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  });
    
              // 4. Replace placeholders
              subject = subject.replace(/{jobTitle}/g, jobTitle);
              message = message
                .replace(/{name}/g, `${applicant.firstName} ${applicant.lastName}`)
                .replace(/{jobTitle}/g, jobTitle)
                .replace(/{date}/g, dateStr)
                .replace(/{time}/g, timeStr)
                .replace(/{location}/g, location);
    
              // Handle optional notes
              if (notes) {
                message = message.replace(/{notes}/g, `Note: ${notes}`);
              } else {
                message = message.replace(/{notes}/g, ""); // Remove placeholder if no notes
              }
            }
        }

        // 5. Send Email if we have content
        if (subject && message) {
            const { sendApplicantEmail } = await import("@/server/actions/email");
            
            // Final placeholder check (in case user used {name} in custom message)
            
            message = message.replace(/{name}/g, `${applicant.firstName} ${applicant.lastName}`);
            
            const dateStr = date.toLocaleDateString("en-US", { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            const timeStr = allDay ? "All Day" : date.toLocaleTimeString("en-US", { hour: '2-digit', minute: '2-digit' });
            
            // Replace all placeholders including jobTitle in the final pass
            subject = subject.replace(/{jobTitle}/g, jobTitle);
            message = message
                .replace(/{jobTitle}/g, jobTitle)
                .replace(/{date}/g, dateStr)
                .replace(/{time}/g, timeStr)
                .replace(/{location}/g, location)
                .replace(/{notes}/g, notes ? `Note: ${notes}` : "");

            await sendApplicantEmail(applicant.email, subject, message);
        }
      }
    } catch (emailError) {
      console.error("Failed to send interview email:", emailError);
      // We don't fail the interview creation if email fails, but we log it.
    }
    // ---------------------------------------

    revalidatePath("/recruitment");
    revalidatePath("/history");
    
    return { success: true };
  } catch (error) {
    console.error("Error creating interview:", error);
    return { success: false, error: "Failed to schedule interview" };
  }
}

export async function getInterviewByApplicationId(applicationId: string) {
  await requireRole("ADMIN");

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
  await requireRole("ADMIN");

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
