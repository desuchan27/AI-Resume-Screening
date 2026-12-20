import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { emailTemplate, applicationStatusEnum } from "@/db/schema";
import { requireRole } from "@/server/auth/guards";

export type ApplicationStatus = (typeof applicationStatusEnum.enumValues)[number];

export type EmailTemplateDto = {
  id: string;
  status: ApplicationStatus;
  subject: string;
  message: string;
  updatedAt: Date;
};

const DEFAULT_TEMPLATES: Record<ApplicationStatus, { subject: string; message: string }> = {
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

// Statuses without a saved template use the default; nothing is stored until an admin edits it.
function withDefault(
  status: ApplicationStatus,
  saved: EmailTemplateDto | undefined,
): EmailTemplateDto {
  return (
    saved ?? {
      id: `default-${status}`,
      status,
      ...DEFAULT_TEMPLATES[status],
      updatedAt: new Date(),
    }
  );
}

export async function findEmailTemplate(status: ApplicationStatus): Promise<EmailTemplateDto> {
  const saved = await db.query.emailTemplate.findFirst({ where: eq(emailTemplate.status, status) });
  return withDefault(status, saved);
}

async function listEmailTemplates(): Promise<EmailTemplateDto[]> {
  const saved = await db.query.emailTemplate.findMany();
  return applicationStatusEnum.enumValues.map((status) =>
    withDefault(
      status,
      saved.find((row) => row.status === status),
    ),
  );
}

// Templates are stored as plain text and escaped only when an email is rendered.
export async function saveEmailTemplate(
  status: ApplicationStatus,
  subject: string,
  message: string,
): Promise<void> {
  await db
    .insert(emailTemplate)
    .values({ id: crypto.randomUUID(), status, subject, message })
    .onConflictDoUpdate({ target: emailTemplate.status, set: { subject, message } });
}

export const getEmailTemplatesForAdmin = cache(async (): Promise<EmailTemplateDto[]> => {
  await requireRole("ADMIN");
  return listEmailTemplates();
});
