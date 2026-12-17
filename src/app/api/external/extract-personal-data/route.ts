import { NextRequest } from "next/server";
import { prefillInput } from "@/server/public-api/contract";
import { toErrorResponse } from "@/server/public-api/errors";
import { prefillApplication } from "@/server/public-api/prefill";

// Superseded by POST /api/public/v1/applications/prefill. API-03 deletes this route once the portal has switched.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const input = prefillInput.parse({ jobId: body?.jobId, documents: body?.documents, mode: body?.prefillMode });
    const { values } = await prefillApplication(input);
    return Response.json({ success: true, dynamicFormValues: values }, { headers: CORS_HEADERS });
  } catch (error) {
    return toErrorResponse(error, CORS_HEADERS);
  }
}
