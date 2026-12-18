import type { ZodType } from "zod";
import { verifyPortalRequest, type ApplicantContext } from "@/server/public-api/auth";
import { PublicApiError, toErrorResponse } from "@/server/public-api/errors";
import { logger, withLogContext } from "@/lib/logger";

const MAX_BODY_BYTES = 1_000_000;
const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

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

// The portal sends its request ID so one submission can be followed through both apps' logs.
function requestIdOf(req: Request): string {
  const sent = req.headers.get("x-request-id");
  return sent && REQUEST_ID.test(sent) ? sent : crypto.randomUUID();
}

export function publicRoute<I = undefined, O = unknown>(config: {
  input?: ZodType<I>;
  handler: (context: HandlerContext<I>) => Promise<O>;
}) {
  return (req: Request, context: { params: Promise<RouteParams> }): Promise<Response> =>
    withLogContext({ requestId: requestIdOf(req) }, async () => {
      const startedAt = Date.now();
      const response = await handle(config, req, context);
      const route = {
        method: req.method,
        path: new URL(req.url).pathname,
        status: response.status,
      };
      if (response.status >= 400 && response.status < 500) {
        logger.warn("public_api.rejected", { ...route, code: await errorCodeOf(response) });
      } else {
        logger.info("public_api.request", { ...route, durationMs: Date.now() - startedAt });
      }
      return response;
    });
}

async function errorCodeOf(response: Response): Promise<string | undefined> {
  try {
    return (await response.clone().json())?.error?.code;
  } catch {
    return undefined;
  }
}

async function handle<I, O>(
  config: { input?: ZodType<I>; handler: (context: HandlerContext<I>) => Promise<O> },
  req: Request,
  context: { params: Promise<RouteParams> },
): Promise<Response> {
  try {
    const body = await req.text();
    const applicant = verifyPortalRequest(req, body);
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      throw new PublicApiError("VALIDATION_FAILED", [{ path: "", message: "Body is too large." }]);
    }

    const input = config.input ? config.input.parse(parseJson(body)) : (undefined as I);
    const data = await config.handler({ input, applicant, params: await context.params });
    return Response.json({ ok: true, data });
  } catch (error) {
    return toErrorResponse(error);
  }
}
