import { z } from "zod";

export const id = z.string().trim().min(1).max(64);
export const email = z.email().trim().toLowerCase().max(254);
export const shortText = z.string().trim().min(1).max(200);
export const optionalShortText = z.string().trim().max(200);
export const longText = z.string().trim().max(10_000);
export const ids = z.array(id).max(500);
export const pathname = z
  .string()
  .max(300)
  .regex(/^\/[A-Za-z0-9/_\-[\]]*$/, "Must be an app path.");

export const applicationStatus = z.enum(["PENDING", "QUALIFIED", "UNQUALIFIED", "WAITLISTED", "INTERVIEW"]);
export const jobStatus = z.enum(["DRAFT", "ACTIVE", "CLOSED", "ARCHIVED"]);

export const noInput = z.object({}).strict().default({});
