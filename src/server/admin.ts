"use server";

import { z } from "zod";
import { auth } from "@/lib/auth";
import { adminProfileSchema, firstOwnerSchema } from "@/schemas/account";
import { id, noInput } from "@/schemas/common";
import { ActionError, defineAction } from "@/server/actions/define-action";
import { enforceLimit } from "@/server/services/rate-limit";
import { countJobsCreatedBy, listAdminAccounts } from "@/server/data/admin-accounts";
import {
  completeAccountSetup,
  createAdminAccount,
  createFirstOwner,
  deleteAdminAccount,
  getSetupLinkProfile,
  resendSetupLink,
  sendPasswordResetLink,
  updateAdminAccount,
} from "@/server/services/admin-accounts";

const token = z.string().min(1).max(500);
const targetId = z.object({ id });

export const createFirstOwnerAction = defineAction({
  name: "createFirstOwnerAction",
  access: "public",
  input: firstOwnerSchema,
  handler: (input) => createFirstOwner(input),
});

export const getSetupLink = defineAction({
  name: "getSetupLink",
  access: "public",
  input: z.object({ token }),
  handler: ({ token }) => getSetupLinkProfile(token),
});

export const completeSetup = defineAction({
  name: "completeSetup",
  access: "public",
  input: z.object({ token, password: z.string().max(200) }),
  handler: ({ token, password }) => completeAccountSetup(token, password),
});

export const signIn = defineAction({
  name: "signIn",
  access: "public",
  input: z.object({ email: z.string().trim().max(254), password: z.string().max(200) }),
  handler: async ({ email, password }) => {
    // Server actions call auth.api directly, which skips better-auth's HTTP rate limit.
    await enforceLimit("sign-in-email", email);
    try {
      await auth.api.signInEmail({ body: { email, password } });
    } catch (error) {
      console.error("Sign in error:", error);
      throw new ActionError("INVALID_CREDENTIALS", "Invalid email or password.");
    }
  },
});

export const getAllAdmins = defineAction({
  name: "getAllAdmins",
  access: "SUPERADMIN",
  input: noInput,
  handler: async (_, { session }) => ({
    admins: await listAdminAccounts(),
    me: { id: session.user.id, role: session.user.role as string },
  }),
});

export const createAdmin = defineAction({
  name: "createAdmin",
  access: "SUPERADMIN",
  input: adminProfileSchema,
  handler: (input, { session }) => createAdminAccount({ id: session.user.id, role: session.user.role as string }, input),
});

export const updateAdmin = defineAction({
  name: "updateAdmin",
  access: { canManage: "id" },
  input: adminProfileSchema.extend({ id }),
  handler: ({ id: _, ...input }, { session, target }) =>
    updateAdminAccount({ id: session.user.id, role: session.user.role as string }, target, input),
});

export const resendAdminSetupLink = defineAction({
  name: "resendAdminSetupLink",
  access: { canManage: "id" },
  input: targetId,
  handler: ({ id }, { session }) => resendSetupLink({ id: session.user.id, role: session.user.role as string }, id),
});

export const sendAdminResetLink = defineAction({
  name: "sendAdminResetLink",
  access: { canManage: "id" },
  input: targetId,
  handler: (_, { target }) => sendPasswordResetLink(target),
});

export const getAdminJobCount = defineAction({
  name: "getAdminJobCount",
  access: { canManage: "id" },
  input: targetId,
  handler: ({ id }) => countJobsCreatedBy(id),
});

export const deleteAdmin = defineAction({
  name: "deleteAdmin",
  access: { canManage: "id" },
  input: targetId,
  handler: ({ id }) => deleteAdminAccount(id),
});
