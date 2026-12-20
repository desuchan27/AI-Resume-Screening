import type { ZodType } from "zod";
import { verifyPortalRequest, type ApplicantContext } from "@/server/public-api/auth";
import { PublicApiError, toErrorResponse } from "@/server/public-api/errors";

const MAX_BODY_BYTES = 1_000_000;

type RouteParams = Record<string, string | string[] | undefined>;

type HandlerContext<I> = {
  input: I;
  applicant: ApplicantContext;
  params: RouteParams;
};

function parseJson(body: string): unknown {
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    throw new PublicApiError("VALIDATION_FAILED", [
      { path: "", message: "Body must be valid JSON." },
    ]);
  }
}

export function publicRoute<I = undefined, O = unknown>(config: {
  input?: ZodType<I>;
  handler: (context: HandlerContext<I>) => Promise<O>;
}) {
  return async (req: Request, context: { params: Promise<RouteParams> }): Promise<Response> => {
    try {
      const body = await req.text();
      const applicant = verifyPortalRequest(req, body);
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        throw new PublicApiError("VALIDATION_FAILED", [
          { path: "", message: "Body is too large." },
        ]);
      }

      const input = config.input ? config.input.parse(parseJson(body)) : (undefined as I);
      const data = await config.handler({ input, applicant, params: await context.params });
      return Response.json({ ok: true, data });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}
