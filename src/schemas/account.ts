import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { ROLES } from "@/lib/roles";
import { email } from "@/schemas/common";

const personName = z.string().trim().min(1, "Required.").max(100);
const middleInitial = z.string().trim().max(2).optional();

export const myAccountSchema = z.object({
  firstName: personName,
  middleInitial,
  lastName: personName,
  email,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(200),
  newPassword: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
    .max(200),
});

export const adminProfileSchema = z.object({
  email,
  firstName: personName,
  middleInitial: z
    .string()
    .trim()
    .max(2)
    .nullish()
    .transform((value) => value || null),
  lastName: personName,
  role: z.enum(ROLES),
});

export const firstOwnerSchema = adminProfileSchema.omit({ role: true }).extend({
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
    .max(200),
});
