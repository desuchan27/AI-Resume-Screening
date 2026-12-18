"use server";

import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { emailLogs, jobApplication } from "@/db/schema";
import { email, id } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { sendApplicantMessage as deliverApplicantMessage } from "@/server/services/email/applicant";

// The caller names an application, never an address: the recipient is looked up here, so an admin session can only
// email people who applied.
export const sendApplicantMessage = defineAction({
  name: "sendApplicantMessage",
  access: "ADMIN",
  input: z.object({
    applicationId: id,
    subject: z.string().trim().min(1, "A subject is required.").max(200),
    message: z.string().trim().min(1, "A message is required.").max(10_000),
  }),
  handler: async ({ applicationId, subject, message }) => {
    const [application] = await db
      .select({ email: jobApplication.email })
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId))
      .limit(1);
    if (!application) throw new ActionError("NOT_FOUND", "Application not found.");
    if (!email.safeParse(application.email).success) {
      throw new ActionError("NO_EMAIL", "This applicant has no email address on file.");
    }

    const result = await deliverApplicantMessage({ to: application.email, subject, message });
    if (!result.ok) {
      throw result.reason === "NOT_CONFIGURED"
        ? new ActionError("EMAIL_OFF", "Email isn't configured on this server.")
        : new ActionError("DELIVERY_FAILED", "The email couldn't be sent. Try again later.");
    }
  },
});

export const getApplicantEmails = defineAction({
  name: "getApplicantEmails",
  access: "ADMIN",
  input: z.object({ email: z.string().trim().max(254) }),
  handler: ({ email: recipient }) =>
    db.select().from(emailLogs).where(eq(emailLogs.recipientEmail, recipient)).orderBy(desc(emailLogs.sentAt)),
});
