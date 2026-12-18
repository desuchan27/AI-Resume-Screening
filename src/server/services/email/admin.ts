import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { user } from "@/db/schema";
import { buildAccountSetupEmail } from "@/emails/account-setup";
import { buildPasswordResetEmail } from "@/emails/password-reset";
import { PASSWORD_RESET_LINK_MINUTES } from "@/lib/password-policy";
import { isEmailConfigured, sendEmail } from "@/server/services/email/client";
import { env } from "@/env";
import { logger } from "@/lib/logger";

type Recipient = { email: string; firstName: string; lastName: string };

export async function sendAccountSetupEmail(
  to: Recipient,
  setupLink: string,
  expiresIn: string,
): Promise<boolean> {
  // Locally, without email configured, the link is printed so the setup flow can still be tested.
  if (!isEmailConfigured() && env.NODE_ENV !== "production") {
    logger.devOnly(`[account setup] email is off; setup link for ${to.email}: ${setupLink}`);
    return false;
  }
  const email = buildAccountSetupEmail({
    firstName: to.firstName,
    lastName: to.lastName,
    setupLink,
    expiresIn,
  });
  const result = await sendEmail({
    to: to.email,
    subject: email.subject,
    html: email.html,
    logMessage: `Account setup link sent to ${to.firstName} ${to.lastName}`,
  });
  return result.ok;
}

// Called by better-auth with the reset link it built; unknown emails get nothing, so the reply can't reveal accounts.
export async function sendPasswordReset(email: string, resetLink: string): Promise<void> {
  const [account] = await db
    .select({ firstName: user.firstName, lastName: user.lastName })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  if (!account) {
    return;
  }
  const resetEmail = buildPasswordResetEmail({
    firstName: account.firstName,
    lastName: account.lastName,
    resetLink,
    expiresIn: `${PASSWORD_RESET_LINK_MINUTES} minutes`,
  });
  await sendEmail({
    to: email,
    subject: resetEmail.subject,
    html: resetEmail.html,
    logMessage: `Password reset link sent to ${account.firstName} ${account.lastName}`,
  });
}
