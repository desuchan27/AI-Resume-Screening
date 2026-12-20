"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { findUnknownPlaceholders, MESSAGE_PLACEHOLDERS } from "@/lib/email/render-message";
import { applicationStatus } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { db } from "@/db/drizzle";
import { emailTemplate } from "@/db/schema";
import { findEmailTemplate } from "@/server/data/email-templates";

export const getEmailTemplate = defineAction({
  name: "getEmailTemplate",
  access: "ADMIN",
  input: z.object({ status: applicationStatus }),
  handler: ({ status }) => findEmailTemplate(status),
});

export const updateEmailTemplate = defineAction({
  name: "updateEmailTemplate",
  access: "ADMIN",
  input: z.object({
    status: applicationStatus,
    subject: z.string().trim().min(1, "A subject is required.").max(200),
    message: z.string().trim().min(1, "A message is required.").max(10_000),
  }),
  handler: async ({ status, subject, message }) => {
    const unknown = findUnknownPlaceholders(`${subject}\n${message}`);
    if (unknown.length > 0) {
      const available = MESSAGE_PLACEHOLDERS.map((name) => `{${name}}`).join(", ");
      throw new ActionError(
        "UNKNOWN_PLACEHOLDER",
        `Unknown placeholder ${unknown.map((name) => `{${name}}`).join(", ")}. Available: ${available}.`,
      );
    }
    // Stored as plain text; values are escaped only when an email is rendered.
    await db
      .insert(emailTemplate)
      .values({ id: crypto.randomUUID(), status, subject, message })
      .onConflictDoUpdate({ target: emailTemplate.status, set: { subject, message } });
    revalidatePath("/settings/email-management");
  },
});
