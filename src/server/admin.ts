"use server";

import { auth } from "@/lib/auth";
import { requireCanManage, requireRole } from "@/server/auth/guards";
import {
  AccountError,
  completeAccountSetup,
  createAdminAccount,
  createFirstOwner,
  deleteAdminAccount,
  getSetupLinkProfile,
  resendSetupLink,
  sendPasswordResetLink,
  updateAdminAccount,
  type AdminProfileInput,
} from "@/server/services/admin-accounts";
import { countJobsCreatedBy, listAdminAccounts } from "@/server/data/admin-accounts";

type AdminFormInput = AdminProfileInput & { role: string };

type Failure = { ok: false; code: string; message: string };
type ActionResult<T = object> = ({ ok: true } & T) | Failure;

function toFailure(error: unknown, fallback: string): Failure {
  if (error instanceof AccountError) {
    return { ok: false, code: error.code, message: error.message };
  }
  console.error(fallback, error);
  return { ok: false, code: "INTERNAL", message: fallback };
}

function formInput(input: AdminFormInput): AdminFormInput {
  return {
    email: String(input?.email ?? ""),
    firstName: String(input?.firstName ?? ""),
    middleInitial: input?.middleInitial ? String(input.middleInitial) : null,
    lastName: String(input?.lastName ?? ""),
    role: String(input?.role ?? ""),
  };
}

export const createFirstOwnerAction = async (
  email: string,
  password: string,
  firstName: string,
  middleInitial: string,
  lastName: string,
): Promise<ActionResult> => {
  try {
    await createFirstOwner({
      email: String(email),
      password: String(password),
      firstName: String(firstName),
      middleInitial: middleInitial ? String(middleInitial) : null,
      lastName: String(lastName),
    });
    return { ok: true };
  } catch (error) {
    return toFailure(error, "Something went wrong.");
  }
};

export const getSetupLink = async (token: string) => {
  try {
    return { ok: true as const, account: await getSetupLinkProfile(String(token)) };
  } catch (error) {
    return toFailure(error, "Failed to check the setup link.");
  }
};

export const completeSetup = async (token: string, password: string): Promise<ActionResult> => {
  try {
    await completeAccountSetup(String(token), String(password));
    return { ok: true };
  } catch (error) {
    return toFailure(error, "Failed to set the password.");
  }
};

export const signIn = async (email: string, password: string) => {
  try {
    await auth.api.signInEmail({
      body: {
        email,
        password,
      },
    });
    return { success: true };
  } catch (error) {
    console.error("Sign in error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Sign in failed. Please check your credentials.",
    };
  }
};

export const getAllAdmins = async () => {
  const session = await requireRole("SUPERADMIN");

  try {
    const admins = await listAdminAccounts();
    return { ok: true as const, admins, me: { id: session.user.id, role: session.user.role as string } };
  } catch (error) {
    return toFailure(error, "Failed to fetch admins");
  }
};

export const createAdmin = async (input: AdminFormInput): Promise<ActionResult<{ emailSent: boolean }>> => {
  const session = await requireRole("SUPERADMIN");

  try {
    const { emailSent } = await createAdminAccount(
      { id: session.user.id, role: session.user.role as string },
      formInput(input),
    );
    return { ok: true, emailSent };
  } catch (error) {
    return toFailure(error, "Failed to create the account");
  }
};

export const updateAdmin = async (id: string, input: AdminFormInput): Promise<ActionResult> => {
  const { session, target } = await requireCanManage(String(id));

  try {
    await updateAdminAccount({ id: session.user.id, role: session.user.role as string }, target, formInput(input));
    return { ok: true };
  } catch (error) {
    return toFailure(error, "Failed to update admin");
  }
};

export const resendAdminSetupLink = async (id: string): Promise<ActionResult<{ emailSent: boolean }>> => {
  const { session } = await requireCanManage(String(id));

  try {
    const { emailSent } = await resendSetupLink({ id: session.user.id, role: session.user.role as string }, String(id));
    return { ok: true, emailSent };
  } catch (error) {
    return toFailure(error, "Failed to resend the setup link");
  }
};

export const sendAdminResetLink = async (id: string): Promise<ActionResult> => {
  const { target } = await requireCanManage(String(id));

  try {
    await sendPasswordResetLink(target);
    return { ok: true };
  } catch (error) {
    return toFailure(error, "Failed to send the reset link");
  }
};

export const getAdminJobCount = async (id: string): Promise<ActionResult<{ jobCount: number }>> => {
  await requireCanManage(String(id));

  try {
    return { ok: true, jobCount: await countJobsCreatedBy(String(id)) };
  } catch (error) {
    return toFailure(error, "Failed to count the admin's jobs");
  }
};

export const deleteAdmin = async (id: string): Promise<ActionResult> => {
  await requireCanManage(String(id));

  try {
    await deleteAdminAccount(String(id));
    return { ok: true };
  } catch (error) {
    return toFailure(error, "Failed to delete admin");
  }
};
