import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, count, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { account, accountSetupToken, session, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { assignableRoles, hasAtLeast, type Role } from "@/lib/roles";
import { appUrl } from "@/server/app-url";
import { sendAccountSetupEmail } from "@/server/services/email/admin";
import { logger } from "@/lib/logger";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Actor = { id: string; role: string };

export type AdminProfileInput = {
  email: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
};

export type FirstOwnerInput = AdminProfileInput & { password: string };

export type AccountErrorCode =
  | "BOOTSTRAP_CLOSED"
  | "EMAIL_TAKEN"
  | "INVALID_INPUT"
  | "ROLE_NOT_ALLOWED"
  | "LINK_INVALID"
  | "LINK_EXPIRED"
  | "ALREADY_SET_UP"
  | "NOT_SET_UP";

export class AccountError extends Error {
  constructor(
    readonly code: AccountErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AccountError";
  }
}

const SETUP_LINK_HOURS = 72;

// Any fixed number works; it only has to be the same for every first-run request so they queue on one lock.
const BOOTSTRAP_LOCK_ID = 590_210_001;

function normalizeProfile(input: AdminProfileInput): AdminProfileInput {
  const profile = {
    email: String(input.email ?? "")
      .trim()
      .toLowerCase(),
    firstName: String(input.firstName ?? "").trim(),
    middleInitial:
      String(input.middleInitial ?? "")
        .trim()
        .replace(/\.$/, "") || null,
    lastName: String(input.lastName ?? "").trim(),
  };
  if (!profile.firstName || !profile.lastName) {
    throw new AccountError("INVALID_INPUT", "First and last name are required.");
  }
  if (profile.firstName.length > 80 || profile.lastName.length > 80) {
    throw new AccountError("INVALID_INPUT", "Names can be at most 80 characters.");
  }
  if (profile.middleInitial && !/^\p{L}$/u.test(profile.middleInitial)) {
    throw new AccountError("INVALID_INPUT", "The middle initial is one letter.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email) || profile.email.length > 254) {
    throw new AccountError("INVALID_INPUT", "Enter a valid email address.");
  }
  return profile;
}

function assertPassword(password: string): void {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw new AccountError(
      "INVALID_INPUT",
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    );
  }
}

function displayName(profile: AdminProfileInput): string {
  const middle = profile.middleInitial ? `${profile.middleInitial}.` : null;
  return [profile.firstName, middle, profile.lastName].filter(Boolean).join(" ");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function assertEmailFree(tx: Tx, email: string, exceptUserId?: string): Promise<void> {
  const [taken] = await tx
    .select({ id: user.id })
    .from(user)
    .where(
      exceptUserId ? and(eq(user.email, email), ne(user.id, exceptUserId)) : eq(user.email, email),
    )
    .limit(1);
  if (taken) {
    throw new AccountError("EMAIL_TAKEN", "An account with this email already exists.");
  }
}

async function hasCredential(tx: Tx | typeof db, userId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .limit(1);
  return Boolean(row);
}

// Closes any earlier link for the user, so only the newest one works.
async function issueSetupToken(tx: Tx, userId: string, createdBy: string): Promise<string> {
  await tx
    .update(accountSetupToken)
    .set({ usedAt: new Date() })
    .where(and(eq(accountSetupToken.userId, userId), isNull(accountSetupToken.usedAt)));
  const token = randomBytes(32).toString("base64url");
  await tx.insert(accountSetupToken).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + SETUP_LINK_HOURS * 60 * 60 * 1000),
    createdBy,
  });
  return token;
}

function sendSetupLink(profile: AdminProfileInput, token: string): Promise<boolean> {
  return sendAccountSetupEmail(
    { email: profile.email, firstName: profile.firstName, lastName: profile.lastName },
    appUrl(`/setup-password/${token}`),
    `${SETUP_LINK_HOURS} hours`,
  );
}

export async function createFirstOwner(input: FirstOwnerInput): Promise<string> {
  const profile = normalizeProfile(input);
  assertPassword(input.password);
  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    // Serializes first-run requests: without it, two at once could both see an empty table and both create an owner.
    await tx.execute(sql`select pg_advisory_xact_lock(${BOOTSTRAP_LOCK_ID})`);
    const [{ total }] = await tx.select({ total: count() }).from(user);
    if (total > 0) {
      logger.warn("auth.bootstrap_closed");
      throw new AccountError("BOOTSTRAP_CLOSED", "Setup is already complete. Sign in instead.");
    }
    const userId = crypto.randomUUID();
    await tx.insert(user).values({
      id: userId,
      name: displayName(profile),
      ...profile,
      emailVerified: true,
      role: "OWNER",
    });
    // hashPassword is the same scrypt hash better-auth checks at sign-in.
    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });
    return userId;
  });
}

// Writes rows directly and never calls a better-auth endpoint, so no session is created and the creator's cookies are untouched.
export async function createAdminAccount(
  actor: Actor,
  input: AdminProfileInput & { role: string },
): Promise<{ userId: string; emailSent: boolean }> {
  if (!(assignableRoles(actor.role) as string[]).includes(input.role)) {
    throw new AccountError("ROLE_NOT_ALLOWED", "You can't create an account with that role.");
  }
  const profile = normalizeProfile(input);

  const { userId, token } = await db.transaction(async (tx) => {
    await assertEmailFree(tx, profile.email);
    const id = crypto.randomUUID();
    await tx.insert(user).values({
      id,
      name: displayName(profile),
      ...profile,
      emailVerified: false,
      role: input.role as Role,
      createdBy: actor.id,
    });
    return { userId: id, token: await issueSetupToken(tx, id, actor.id) };
  });

  // Sent after the commit: if email fails, the account stays and the link can be resent.
  return { userId, emailSent: await sendSetupLink(profile, token) };
}

export async function resendSetupLink(
  actor: Actor,
  targetUserId: string,
): Promise<{ emailSent: boolean }> {
  const { profile, token } = await db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(user)
      .where(eq(user.id, targetUserId))
      .limit(1)
      .for("update");
    if (!target) throw new AccountError("NOT_SET_UP", "Account not found.");
    if (await hasCredential(tx, targetUserId)) {
      throw new AccountError(
        "ALREADY_SET_UP",
        "This account is already set up. Send a reset link instead.",
      );
    }
    return { profile: target, token: await issueSetupToken(tx, targetUserId, actor.id) };
  });
  return { emailSent: await sendSetupLink(profile, token) };
}

async function findUsableToken(tx: Tx | typeof db, rawToken: string, lock: boolean) {
  const query = tx
    .select()
    .from(accountSetupToken)
    .where(eq(accountSetupToken.tokenHash, sha256(String(rawToken ?? ""))))
    .limit(1);
  const [row] = lock ? await query.for("update") : await query;
  if (!row || row.usedAt) {
    throw new AccountError(
      "LINK_INVALID",
      "This setup link is not valid or has already been used.",
    );
  }
  if (row.expiresAt < new Date()) {
    throw new AccountError(
      "LINK_EXPIRED",
      "This setup link has expired. Ask your owner or superadmin to send a new one.",
    );
  }
  return row;
}

export async function getSetupLinkProfile(rawToken: string) {
  const row = await findUsableToken(db, rawToken, false);
  const [target] = await db
    .select({
      email: user.email,
      firstName: user.firstName,
      middleInitial: user.middleInitial,
      lastName: user.lastName,
      role: user.role,
    })
    .from(user)
    .where(eq(user.id, row.userId))
    .limit(1);
  if (!target) {
    throw new AccountError(
      "LINK_INVALID",
      "This setup link is not valid or has already been used.",
    );
  }
  return { ...target, expiresAt: row.expiresAt };
}

export async function completeAccountSetup(rawToken: string, password: string): Promise<void> {
  assertPassword(password);
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    const row = await findUsableToken(tx, rawToken, true);
    if (await hasCredential(tx, row.userId)) {
      throw new AccountError("ALREADY_SET_UP", "This account is already set up. Sign in instead.");
    }
    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: row.userId,
      providerId: "credential",
      userId: row.userId,
      password: passwordHash,
    });
    // Using the emailed link proves the address.
    await tx.update(user).set({ emailVerified: true }).where(eq(user.id, row.userId));
    await tx
      .update(accountSetupToken)
      .set({ usedAt: new Date() })
      .where(and(eq(accountSetupToken.userId, row.userId), isNull(accountSetupToken.usedAt)));
  });
}

export async function updateAdminAccount(
  actor: Actor,
  target: { id: string; role: string; email: string },
  input: AdminProfileInput & { role: string },
): Promise<void> {
  const profile = normalizeProfile(input);
  if (!(assignableRoles(actor.role) as string[]).includes(input.role)) {
    throw new AccountError("ROLE_NOT_ALLOWED", "You can't give an account that role.");
  }

  await db.transaction(async (tx) => {
    await assertEmailFree(tx, profile.email, target.id);
    const emailChanged = profile.email !== target.email;
    await tx
      .update(user)
      .set({
        name: displayName(profile),
        ...profile,
        role: input.role as Role,
        ...(emailChanged ? { emailVerified: false } : {}),
      })
      .where(eq(user.id, target.id));

    // A lower role or a new email signs the person out, so they sign in again with what they have now.
    const demoted = hasAtLeast(target.role, "SUPERADMIN") && !hasAtLeast(input.role, "SUPERADMIN");
    if (demoted || emailChanged) {
      await tx.delete(session).where(eq(session.userId, target.id));
    }
  });
}

// Sessions, setup links and pins go by cascade; job postings stay and only lose their creator (created_by set null).
export async function deleteAdminAccount(targetUserId: string): Promise<void> {
  await db.delete(user).where(eq(user.id, targetUserId));
}

// Uses better-auth's own reset flow (the same email and /reset-password page as "Forgot password"). Called without
// request headers, so no cookie reaches the caller.
export async function sendPasswordResetLink(target: { id: string; email: string }): Promise<void> {
  if (!(await hasCredential(db, target.id))) {
    throw new AccountError(
      "NOT_SET_UP",
      "This account isn't set up yet. Resend the setup link instead.",
    );
  }
  await auth.api.requestPasswordReset({
    body: { email: target.email, redirectTo: appUrl("/reset-password") },
  });
}
