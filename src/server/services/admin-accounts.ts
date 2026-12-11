import "server-only";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { account, adminInvitation, user } from "@/db/schema";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type AdminRole = "ADMIN" | "SUPERADMIN";

export type NewAdminProfile = {
  email: string;
  password: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
};

export type AccountCreationErrorCode =
  | "BOOTSTRAP_CLOSED"
  | "EMAIL_TAKEN"
  | "INVITATION_INVALID"
  | "INVITATION_EXPIRED"
  | "INVALID_INPUT";

export class AccountCreationError extends Error {
  constructor(
    readonly code: AccountCreationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AccountCreationError";
  }
}

// Any fixed number works; it only has to be the same for every first-run request so they queue on one lock.
const BOOTSTRAP_LOCK_ID = 590_210_001;

function assertValidProfile(profile: NewAdminProfile): void {
  if (!profile.firstName.trim() || !profile.lastName.trim()) {
    throw new AccountCreationError("INVALID_INPUT", "First and last name are required.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
    throw new AccountCreationError("INVALID_INPUT", "Enter a valid email address.");
  }
  if (profile.password.length < MIN_PASSWORD_LENGTH) {
    throw new AccountCreationError(
      "INVALID_INPUT",
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    );
  }
}

function displayName(profile: NewAdminProfile): string {
  const middle = profile.middleInitial?.trim() ? `${profile.middleInitial.trim()}.` : null;
  return [profile.firstName.trim(), middle, profile.lastName.trim()].filter(Boolean).join(" ");
}

// Writes the user and its credential account directly, because better-auth refuses sign-up once disableSignUp is set.
// hashPassword is the same scrypt hash better-auth checks at sign-in.
async function insertAdmin(tx: Tx, profile: NewAdminProfile, role: AdminRole): Promise<string> {
  const email = profile.email.trim().toLowerCase();
  const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (existing) {
    throw new AccountCreationError("EMAIL_TAKEN", "An account with this email already exists.");
  }

  const userId = crypto.randomUUID();
  await tx.insert(user).values({
    id: userId,
    name: displayName(profile),
    firstName: profile.firstName.trim(),
    middleInitial: profile.middleInitial?.trim() || null,
    lastName: profile.lastName.trim(),
    email,
    emailVerified: true,
    role,
  });
  await tx.insert(account).values({
    id: crypto.randomUUID(),
    accountId: userId,
    providerId: "credential",
    userId,
    password: await hashPassword(profile.password),
  });
  return userId;
}

export async function createFirstSuperadmin(profile: NewAdminProfile): Promise<string> {
  assertValidProfile(profile);
  return db.transaction(async (tx) => {
    // Serializes first-run requests: without it, two at once could both see "no superadmin" and both become one.
    await tx.execute(sql`select pg_advisory_xact_lock(${BOOTSTRAP_LOCK_ID})`);
    const [superadmin] = await tx.select({ id: user.id }).from(user).where(eq(user.role, "SUPERADMIN")).limit(1);
    if (superadmin) {
      throw new AccountCreationError("BOOTSTRAP_CLOSED", "Setup is already complete. Sign in instead.");
    }
    return insertAdmin(tx, profile, "SUPERADMIN");
  });
}

export async function acceptAdminInvitation(token: string, password: string): Promise<string> {
  return db.transaction(async (tx) => {
    const [invitation] = await tx
      .select()
      .from(adminInvitation)
      .where(eq(adminInvitation.token, token))
      .limit(1)
      .for("update");
    if (!invitation) {
      throw new AccountCreationError("INVITATION_INVALID", "This invitation link is not valid.");
    }
    if (invitation.expiresAt < new Date()) {
      throw new AccountCreationError("INVITATION_EXPIRED", "This invitation has expired. Ask for a new one.");
    }

    const profile: NewAdminProfile = {
      email: invitation.email,
      password,
      firstName: invitation.firstName,
      middleInitial: invitation.middleInitial,
      lastName: invitation.lastName,
    };
    assertValidProfile(profile);
    const userId = await insertAdmin(tx, profile, invitation.role);
    await tx.delete(adminInvitation).where(eq(adminInvitation.id, invitation.id));
    return userId;
  });
}
