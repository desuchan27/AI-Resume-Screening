import { isReportRateLimited, readCspViolations } from "@/server/csp-report";
import { logger } from "@/lib/logger";

export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (isReportRateLimited(client)) return new Response(null, { status: 429 });

  for (const violation of await readCspViolations(request)) {
    logger.warn("csp.violation", { ...violation });
  }
  return new Response(null, { status: 204 });
}
