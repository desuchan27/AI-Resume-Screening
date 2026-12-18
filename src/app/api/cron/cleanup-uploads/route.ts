import { timingSafeEqual } from "node:crypto";
import { deleteAbandonedUploads } from "@/server/public-api/uploads";
import { env } from "@/env";
import { logger } from "@/lib/logger";

// A GET despite deleting files because Vercel Cron only sends GET requests. It sends
// "Authorization: Bearer <CRON_SECRET>", and nothing else may trigger a deletion run.
function authorized(req: Request): boolean {
  const secret = env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ ok: false }, { status: 401 });
  try {
    return Response.json({ ok: true, deleted: await deleteAbandonedUploads() });
  } catch (error) {
    logger.error("upload.cleanup_failed", { error });
    return Response.json({ ok: false }, { status: 500 });
  }
}
