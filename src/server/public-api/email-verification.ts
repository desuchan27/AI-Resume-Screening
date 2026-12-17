import "server-only";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { emailVerification, jobApplication } from "@/db/schema";
import {
  codeMatches,
  generateVerificationCode,
  hashVerificationCode,
  MAX_CODE_ATTEMPTS,
  signApplicationToken,
  verifyApplicationToken,
  VERIFICATION_CODE_MINUTES,
  type VerifiedEmail,
} from "@/lib/application-token";
import { RateLimitError } from "@/lib/rate-limit-error";
import { sendVerificationCode } from "@/server/services/email/applicant";
import { enforceLimit } from "@/server/services/rate-limit";
import type { ApplicantContext } from "@/server/public-api/auth";
import type {
  EmailVerificationConfirmInput,
  EmailVerificationConfirmResult,
  EmailVerificationInput,
  EmailVerificationResult,
} from "@/server/public-api/contract";
import { PublicApiError } from "@/server/public-api/errors";
import { requireOpenJob } from "@/server/public-api/jobs";

const RESEND_COOLDOWN_SECONDS = 60;
const MIN_SECRET_LENGTH = 32;

function tokenSecret(): string {
  const secret = process.env.APPLICATION_TOKEN_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `APPLICATION_TOKEN_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters.`,
    );
  }
  return secret;
}

function invalidCode(): PublicApiError {
  return new PublicApiError("VALIDATION_FAILED", [
    { path: "code", message: "This code is wrong or has expired. Request a new one." },
  ]);
}

export async function requestEmailVerification(
  input: EmailVerificationInput,
  applicant: ApplicantContext,
): Promise<EmailVerificationResult> {
  const job = await requireOpenJob(input.jobId);
  const email = input.email.toLowerCase();
  await enforceLimit("verify-send-ip", applicant.ip ?? "unknown");
  await enforceLimit("verify-send-email", email);

  const [recent] = await db
    .select({ id: emailVerification.id })
    .from(emailVerification)
    .where(
      and(
        eq(emailVerification.email, email),
        eq(emailVerification.jobPostingId, job.id),
        gt(
          emailVerification.createdAt,
          sql`now() - make_interval(secs => ${RESEND_COOLDOWN_SECONDS})`,
        ),
      ),
    )
    .limit(1);
  if (recent) throw new RateLimitError(RESEND_COOLDOWN_SECONDS);

  const code = generateVerificationCode();
  const id = crypto.randomUUID();
  await db.insert(emailVerification).values({
    id,
    email,
    jobPostingId: job.id,
    codeHash: hashVerificationCode(code, tokenSecret()),
    expiresAt: new Date(Date.now() + VERIFICATION_CODE_MINUTES * 60_000),
  });

  const sent = await sendVerificationCode(email, {
    code,
    jobTitle: job.title,
    minutes: VERIFICATION_CODE_MINUTES,
  });
  if (!sent) {
    // A code that never arrived must not start the resend cooldown, or the applicant waits for nothing.
    await db.delete(emailVerification).where(eq(emailVerification.id, id));
    throw new Error("Verification email was not sent.");
  }

  return {
    expiresInSeconds: VERIFICATION_CODE_MINUTES * 60,
    resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
  };
}

// Only the newest unexpired code counts, and it allows MAX_CODE_ATTEMPTS guesses. The row is locked so
// parallel guesses can't each see the same attempt count.
export async function confirmEmailVerification(
  input: EmailVerificationConfirmInput,
): Promise<EmailVerificationConfirmResult> {
  const job = await requireOpenJob(input.jobId);
  const email = input.email.toLowerCase();
  const secret = tokenSecret();

  const verified = await db.transaction(async (tx) => {
    const [latest] = await tx
      .select()
      .from(emailVerification)
      .where(
        and(
          eq(emailVerification.email, email),
          eq(emailVerification.jobPostingId, job.id),
          isNull(emailVerification.consumedAt),
          gt(emailVerification.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(emailVerification.createdAt))
      .limit(1)
      .for("update");

    if (!latest || latest.attempts >= MAX_CODE_ATTEMPTS) return false;

    if (!codeMatches(input.code, latest.codeHash, secret)) {
      await tx
        .update(emailVerification)
        .set({ attempts: latest.attempts + 1 })
        .where(eq(emailVerification.id, latest.id));
      return false;
    }

    await tx
      .update(emailVerification)
      .set({ consumedAt: new Date() })
      .where(eq(emailVerification.id, latest.id));
    return true;
  });

  if (!verified) throw invalidCode();

  // Answered only after the code is confirmed, so it can't be used to check who applied.
  const [existing] = await db
    .select({ id: jobApplication.id })
    .from(jobApplication)
    .where(
      and(
        eq(jobApplication.jobPostingId, job.id),
        sql`lower(${jobApplication.email}) = ${email}`,
        isNull(jobApplication.batchId),
      ),
    )
    .limit(1);

  return {
    verificationToken: signApplicationToken({ email, jobId: job.id }, secret),
    hasExistingApplication: Boolean(existing),
  };
}

export function readVerificationToken(token: string): VerifiedEmail | null {
  return verifyApplicationToken(token, tokenSecret());
}
