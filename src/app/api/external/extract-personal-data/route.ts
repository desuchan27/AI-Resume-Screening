import { NextRequest } from "next/server";
import { z } from "zod";
import { PublicApiError, toErrorResponse } from "@/server/public-api/errors";
import { requireOpenJob } from "@/server/public-api/jobs";
import { prefillNamedDocuments } from "@/server/public-api/prefill";
import { enforceLimit } from "@/server/services/rate-limit";
import { keyFromFileUrl } from "@/server/services/storage";

// Superseded by POST /api/public/v1/applications/prefill. API-03 deletes this route once the portal has switched.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const legacyPrefillInput = z.object({
  jobId: z.string().trim().min(1).max(100),
  prefillMode: z.enum(["first-group", "all-groups"]).default("first-group"),
  documents: z
    .array(z.object({ requirementName: z.string().trim().max(200).default(""), fileUrl: z.string().max(2048) }))
    .min(1)
    .max(10),
});

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    await enforceLimit("prefill-ip", clientIp);
    const input = legacyPrefillInput.parse(await req.json().catch(() => null));
    const job = await requireOpenJob(input.jobId);

    const documents = input.documents.map((document, index) => {
      const path = `documents.${index}.fileUrl`;
      const fileKey = keyFromFileUrl(document.fileUrl);
      if (!fileKey) throw new PublicApiError("VALIDATION_FAILED", [{ path, message: "Not an uploaded file." }]);
      return { requirementName: document.requirementName, fileKey, path };
    });

    const { values } = await prefillNamedDocuments(job.id, input.prefillMode, documents);
    return Response.json({ success: true, dynamicFormValues: values }, { headers: CORS_HEADERS });
  } catch (error) {
    return toErrorResponse(error, CORS_HEADERS);
  }
}
