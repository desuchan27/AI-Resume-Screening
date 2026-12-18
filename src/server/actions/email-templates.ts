"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { findUnknownPlaceholders, MESSAGE_PLACEHOLDERS } from "@/lib/email/render-message";
import { applicationStatus, noInput } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { findEmailTemplate, listEmailTemplates, saveEmailTemplate } from "@/server/data/email-templates";

export const getEmailTemplate = defineAction({
  name: "getEmailTemplate",
  access: "ADMIN",
  input: z.object({ status: applicationStatus }),
  handler: ({ status }) => findEmailTemplate(status),
});

export const getAllEmailTemplates = defineAction({
  name: "getAllEmailTemplates",
  access: "ADMIN",
  input: noInput,
  handler: () => listEmailTemplates(),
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
    await saveEmailTemplate(status, subject, message);
    revalidatePath("/settings/email-management");
  },
});
