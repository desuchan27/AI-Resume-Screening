import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { applicantUpload } from "@/db/schema";
import { deleteStoredFiles } from "@/server/services/storage";
import { enforceLimit } from "@/server/services/rate-limit";
import type { ApplicantContext } from "@/server/public-api/auth";
import type { RegisterUploadInput } from "@/server/public-api/contract";
import { PublicApiError, type FieldError } from "@/server/public-api/errors";
import { logger } from "@/lib/logger";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function requireSessionId(applicant: ApplicantContext): string {
  if (applicant.sessionId) return applicant.sessionId;
  throw new PublicApiError("VALIDATION_FAILED", [
    {
      path: "session",
      message: "Your upload session expired. Reload the page and upload your files again.",
    },
  ]);
}

export async function checkUploadAllowed(applicant: ApplicantContext) {
  await enforceLimit("upload-ip", applicant.ip ?? "unknown");
  return { allowed: true as const };
}

export async function registerUpload(input: RegisterUploadInput, applicant: ApplicantContext) {
  const sessionId = requireSessionId(applicant);
  await db
    .insert(applicantUpload)
    .values({
      key: input.key,
      sessionId,
      kind: input.kind,
      fileName: input.name,
      sizeBytes: input.size,
    })
    .onConflictDoNothing();
  logger.info("upload.registered", { key: input.key, kind: input.kind, sizeBytes: input.size });
  return { registered: true as const };
}

// Only the session that uploaded a file can remove it, and only while no application uses it. Anything
// else looks like a missing file, so keys can't be probed.
export async function removeUpload(key: string, applicant: ApplicantContext) {
  const sessionId = requireSessionId(applicant);
  const [upload] = await db
    .select({ key: applicantUpload.key })
    .from(applicantUpload)
    .where(
      and(
        eq(applicantUpload.key, key),
        eq(applicantUpload.sessionId, sessionId),
        isNull(applicantUpload.jobApplicationId),
      ),
    )
    .limit(1);
  if (!upload) throw new PublicApiError("NOT_FOUND");

  await deleteStoredFiles([key]);
  await db.delete(applicantUpload).where(eq(applicantUpload.key, key));
  logger.info("upload.removed", { key });
  return { removed: true as const };
}

export type OwnedKey = { key: string; path: string };

// Every key must be one this applicant session uploaded and no application has claimed yet.
export async function requireOwnedUploads(
  keys: OwnedKey[],
  applicant: ApplicantContext,
  tx: Transaction | typeof db = db,
) {
  if (keys.length === 0) return;
  const sessionId = requireSessionId(applicant);
  const owned = await tx
    .select({ key: applicantUpload.key })
    .from(applicantUpload)
    .where(
      and(
        inArray(
          applicantUpload.key,
          keys.map((entry) => entry.key),
        ),
        eq(applicantUpload.sessionId, sessionId),
        isNull(applicantUpload.jobApplicationId),
      ),
    );
  const ownedKeys = new Set(owned.map((row) => row.key));
  const missing: FieldError[] = keys
    .filter((entry) => !ownedKeys.has(entry.key))
    .map((entry) => ({
      path: entry.path,
      message: "Upload this file again; it isn't linked to your session.",
    }));
  if (missing.length > 0) throw new PublicApiError("VALIDATION_FAILED", missing);
}

export async function claimUploads(
  tx: Transaction,
  keys: string[],
  applicant: ApplicantContext,
  applicationId: string,
) {
  if (keys.length === 0) return;
  const claimed = await tx
    .update(applicantUpload)
    .set({ jobApplicationId: applicationId })
    .where(
      and(
        inArray(applicantUpload.key, keys),
        eq(applicantUpload.sessionId, requireSessionId(applicant)),
        isNull(applicantUpload.jobApplicationId),
      ),
    )
    .returning({ key: applicantUpload.key });
  if (claimed.length !== new Set(keys).size) {
    throw new PublicApiError("VALIDATION_FAILED", [
      { path: "documents", message: "Some files are no longer available. Upload them again." },
    ]);
  }
}

const CLEANUP_BATCH = 100;

function sqlOlderThanADay() {
  return lt(applicantUpload.createdAt, sql`now() - interval '24 hours'`);
}

export async function deleteAbandonedUploads(): Promise<number> {
  const stale = await db
    .select({ key: applicantUpload.key })
    .from(applicantUpload)
    .where(and(isNull(applicantUpload.jobApplicationId), sqlOlderThanADay()))
    .limit(CLEANUP_BATCH);
  const keys = stale.map((row) => row.key);
  if (keys.length === 0) return 0;

  await deleteStoredFiles(keys);
  await db.delete(applicantUpload).where(inArray(applicantUpload.key, keys));
  logger.info("upload.cleanup", { deleted: keys.length });
  return keys.length;
}
