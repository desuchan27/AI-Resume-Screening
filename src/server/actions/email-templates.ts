"use server";

import { db } from "@/db/drizzle";
import { emailTemplate, applicationStatusEnum } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/auth/guards";

// Type definition for the status enum values
type ApplicationStatus = typeof applicationStatusEnum.enumValues[number];

// Default templates to initialize if none exist
const DEFAULT_TEMPLATES: Record<string, { subject: string; message: string }> = {
  QUALIFIED: {
    subject: "Update on your Job Application for {jobTitle} - Qualified",
    message: `Dear {name},

We are pleased to inform you that your application for the {jobTitle} position has been reviewed, and you have met our initial qualifications!

We would like to proceed with your application. Our team will be in touch shortly with the next steps.

Best regards,
The Recruitment Team`,
  },
  UNQUALIFIED: {
    subject: "Update on your Job Application - {jobTitle}",
    message: `Dear {name},

Thank you for your interest in the {jobTitle} position at our company.

After careful review of your application, we regret to inform you that we will not be moving forward with your candidacy for this role at this time.

We appreciate the time you took to apply and wish you the best in your job search.

Sincerely,
The Recruitment Team`,
  },
  WAITLISTED: {
    subject: "Update on your Job Application for {jobTitle} - Waitlisted",
    message: `Dear {name},

Thank you for your application for the {jobTitle} position.

We were impressed with your qualifications, but we are currently reviewing other candidates. We have placed your application on our waitlist and will contact you if a position becomes available that matches your skills.

Thank you for your patience.

Best regards,
The Recruitment Team`,
  },
  INTERVIEW: {
    subject: "Invitation to Interview - {jobTitle}",
    message: `Dear {name},

We are excited to invite you to an interview for the {jobTitle} position!

We were impressed by your application and would like to get to know you better. We have scheduled an interview for you:

Date: {date}
Time: {time}
Location: {location}

{notes}

Please let us know if this time works for you.

We look forward to meeting you.

Best regards,
The Recruitment Team`,
  },
  PENDING: {
    subject: "Regarding your Job Application for {jobTitle}",
    message: `Dear {name},

This is regarding your application for the {jobTitle} position.

(Type your message here)

Best regards,
The Recruitment Team`,
  },
};

export async function getEmailTemplate(status: ApplicationStatus) {
  await requireRole("ADMIN");

  try {
    const template = await db.query.emailTemplate.findFirst({
      where: eq(emailTemplate.status, status),
    });

    if (template) {
      return { success: true, template };
    }

    // If no template exists yet, return the default one (but don't save it effectively until they edit it, 
    // OR arguably we should seed the DB. Let's return default structure).
    const defaultTmpl = DEFAULT_TEMPLATES[status];
    if (defaultTmpl) {
       return { 
         success: true, 
         template: { 
           id: "default", 
           status, 
           ...defaultTmpl, 
           updatedAt: new Date() 
         } 
       };
    }

    return { success: false, error: "Template not found" };
  } catch (error) {
    console.error("Error fetching email template:", error);
    return { success: false, error: "Failed to fetch template" };
  }
}

export async function getAllEmailTemplates() {
    await requireRole("ADMIN");

    try {
        const templates = await db.query.emailTemplate.findMany();
        
        // Merge with defaults for any missing statuses
        const allStatuses = applicationStatusEnum.enumValues;
        
        const result = allStatuses.map(status => {
            const existing = templates.find(t => t.status === status);
            if (existing) return existing;
            
            // Return default structure if not in DB
            const def = DEFAULT_TEMPLATES[status];
            return {
                id: `default-${status}`,
                status,
                subject: def?.subject || "",
                message: def?.message || "",
                updatedAt: new Date()
            };
        });

        return { success: true, templates: result };
    } catch (error) {
        console.error("Error fetching all templates:", error);
        return { success: false, error: "Failed to fetch templates" };
    }
}

export async function updateEmailTemplate(status: ApplicationStatus, subject: string, message: string) {
  await requireRole("SUPERADMIN");

  try {
    const existing = await db.query.emailTemplate.findFirst({
      where: eq(emailTemplate.status, status),
    });

    if (existing) {
      await db.update(emailTemplate)
        .set({ subject, message })
        .where(eq(emailTemplate.status, status));
    } else {
      await db.insert(emailTemplate).values({
        id: crypto.randomUUID(),
        status,
        subject,
        message,
      });
    }

    revalidatePath("/settings/email-management");
    return { success: true };
  } catch (error) {
    console.error("Error updating email template:", error);
    return { success: false, error: "Failed to update template" };
  }
}
