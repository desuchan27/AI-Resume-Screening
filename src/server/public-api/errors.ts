import { ZodError } from "zod";
import { RateLimitError, retryMessage } from "@/lib/rate-limit-error";
import type { PublicApiErrorCode } from "@/server/public-api/contract";
import { logger } from "@/lib/logger";

export type { PublicApiErrorCode };

export const PUBLIC_API_ERRORS: Record<PublicApiErrorCode, { status: number; message: string }> = {
  UNAUTHORIZED: { status: 401, message: "The request could not be authenticated." },
  VALIDATION_FAILED: { status: 400, message: "Some fields are missing or invalid." },
  NOT_FOUND: { status: 404, message: "Not found." },
  JOB_CLOSED: { status: 409, message: "Applications for this job are closed." },
  EMAIL_NOT_VERIFIED: { status: 403, message: "Verify your email address first." },
  RATE_LIMITED: { status: 429, message: "Too many requests. Try again later." },
  INTERNAL: { status: 500, message: "Something went wrong. Try again later." },
};

export type FieldError = { path: string; message: string };

export class PublicApiError extends Error {
  constructor(
    readonly code: PublicApiErrorCode,
    readonly fields?: FieldError[],
  ) {
    super(PUBLIC_API_ERRORS[code].message);
    this.name = "PublicApiError";
  }
}

function errorBody(code: PublicApiErrorCode, fields?: FieldError[]) {
  return {
    ok: false as const,
    error: { code, message: PUBLIC_API_ERRORS[code].message, ...(fields && { fields }) },
  };
}

export function toErrorResponse(error: unknown, headers?: HeadersInit): Response {
  if (error instanceof ZodError) {
    const fields = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return Response.json(errorBody("VALIDATION_FAILED", fields), { status: 400, headers });
  }

  if (error instanceof RateLimitError) {
    const body = {
      ok: false as const,
      error: { code: "RATE_LIMITED" as const, message: retryMessage(error.retryAfterSeconds) },
    };
    const withRetry = new Headers(headers);
    withRetry.set("Retry-After", String(error.retryAfterSeconds));
    return Response.json(body, { status: 429, headers: withRetry });
  }

  if (error instanceof PublicApiError) {
    return Response.json(errorBody(error.code, error.fields), {
      status: PUBLIC_API_ERRORS[error.code].status,
      headers,
    });
  }

  logger.error("public_api.error", { error });
  return Response.json(errorBody("INTERNAL"), { status: 500, headers });
}
