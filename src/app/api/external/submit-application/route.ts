import { NextRequest } from "next/server";
import { z } from "zod";
import { submitApplication } from "@/server/public-api/applications";
import { PublicApiError, toErrorResponse } from "@/server/public-api/errors";
import { keyFromFileUrl } from "@/server/services/storage";

// Superseded by POST /api/public/v1/applications. API-03 deletes this route once the portal has switched.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

const fileUrl = z.string().max(2048);

const legacySubmitInput = z.object({
  jobId: z.string().trim().min(1).max(100),
  step1: z.object({
    applicantImage: fileUrl.nullish(),
    requirements: z.record(z.string().max(100), z.union([fileUrl, z.array(fileUrl).max(20), z.null()])).default({}),
  }),
  step2: z.record(z.string(), z.unknown()).nullish(),
  step3: z.record(z.string(), z.unknown()).nullish(),
  applicationFormResponses: z.record(z.string(), z.unknown()).nullish(),
});

function toKey(url: string, path: string): string {
  const key = keyFromFileUrl(url);
  if (!key) throw new PublicApiError("VALIDATION_FAILED", [{ path, message: "Not an uploaded file." }]);
  return key;
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const { step1, ...rest } = legacySubmitInput.parse(await req.json().catch(() => null));

    const documents = Object.entries(step1.requirements).flatMap(([requirementId, value]) =>
      (Array.isArray(value) ? value : [value])
        .filter((url): url is string => Boolean(url))
        .map((url) => ({ requirementId, fileKey: toKey(url, `step1.requirements.${requirementId}`) })),
    );
    const photoKey = step1.applicantImage ? toKey(step1.applicantImage, "step1.applicantImage") : null;

    const { applicationId } = await submitApplication({ ...rest, photoKey, documents });
    return Response.json(
      { success: true, applicationId, message: "Application submitted successfully" },
      { headers: CORS_HEADERS },
    );
  } catch (error) {
    return toErrorResponse(error, CORS_HEADERS);
  }
}
