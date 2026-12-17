import { NextRequest } from "next/server";
import { toErrorResponse } from "@/server/public-api/errors";
import { getPublicJobById } from "@/server/public-api/jobs";

// Superseded by GET /api/public/v1/jobs/[slug]. API-03 deletes this route once the portal has switched.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  try {
    const job = await getPublicJobById(req.nextUrl.searchParams.get("jobId") ?? "");
    return Response.json(
      { success: true, job: { ...job, applicationFormSchema: job.formSchema } },
      { headers: CORS_HEADERS },
    );
  } catch (error) {
    return toErrorResponse(error, CORS_HEADERS);
  }
}
