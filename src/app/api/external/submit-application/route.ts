import { NextRequest } from "next/server";
import { submitApplication } from "@/server/public-api/applications";
import { submitInput } from "@/server/public-api/contract";
import { toErrorResponse } from "@/server/public-api/errors";

// Superseded by POST /api/public/v1/applications. API-03 deletes this route once the portal has switched.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const input = submitInput.parse(await req.json().catch(() => null));
    const { applicationId } = await submitApplication(input);
    return Response.json(
      { success: true, applicationId, message: "Application submitted successfully" },
      { headers: CORS_HEADERS },
    );
  } catch (error) {
    return toErrorResponse(error, CORS_HEADERS);
  }
}
