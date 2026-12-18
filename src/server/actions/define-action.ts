import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z, ZodError, type ZodType } from "zod";
import {
  AuthError,
  requireCanManage,
  requireRole,
  requireSession,
  type Role,
} from "@/server/auth/guards";
import { RateLimitError, retryMessage } from "@/lib/rate-limit-error";
import { AccountError } from "@/server/services/admin-accounts";
import { logger, withLogContext } from "@/lib/logger";

type Session = Awaited<ReturnType<typeof requireSession>>;
type ManagedTarget = Awaited<ReturnType<typeof requireCanManage>>["target"];

export type ActionErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION_FAILED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UNAVAILABLE"
  | "RATE_LIMITED"
  | "INTERNAL";

export type ActionFailure = {
  ok: false;
  code: ActionErrorCode | (string & {});
  message: string;
  fields?: Record<string, string[]>;
};

export type ActionResult<T> = { ok: true; data: T } | ActionFailure;

/** A failure the user can act on; its message is shown as is. */
export class ActionError extends Error {
  constructor(
    readonly code: ActionErrorCode | (string & {}),
    message: string,
    readonly fields?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ActionError";
  }
}

const AUTH_MESSAGES = {
  UNAUTHENTICATED: "Your session has expired. Sign in again.",
  FORBIDDEN: "You don't have access to this.",
} as const;

function fieldErrors(error: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}

function toActionError(error: unknown): ActionFailure {
  if (error instanceof AuthError) {
    if (error.code === "FORBIDDEN") logger.warn("auth.forbidden");
    return { ok: false, code: error.code, message: AUTH_MESSAGES[error.code] };
  }
  if (error instanceof ZodError) {
    return {
      ok: false,
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields.",
      fields: fieldErrors(error),
    };
  }
  if (error instanceof ActionError) {
    return {
      ok: false,
      code: error.code,
      message: error.message,
      ...(error.fields && { fields: error.fields }),
    };
  }
  if (error instanceof RateLimitError)
    return { ok: false, code: "RATE_LIMITED", message: retryMessage(error.retryAfterSeconds) };
  if (error instanceof AccountError) return { ok: false, code: error.code, message: error.message };
  logger.error("action.failed", { error });
  return { ok: false, code: "INTERNAL", message: "Something went wrong. Try again." };
}

type Access = "public" | "session" | Role | { canManage: string };

type Context<A extends Access> = A extends { canManage: string }
  ? { session: Session; target: ManagedTarget }
  : A extends "public"
    ? { session: null }
    : { session: Session };

// One shape for every server action: the guard runs first, then the input is parsed with zod, and
// every outcome is { ok: true, data } or { ok: false, code, message, fields? }. Unknown errors are
// logged and returned as INTERNAL, never with their message. scripts/check-action-guards.ts reads `access`.
export function defineAction<S extends ZodType, T, const A extends Access>(config: {
  name: string;
  access: A;
  input: S;
  handler: (input: z.output<S>, context: Context<A>) => Promise<T>;
}): (raw?: z.input<S>) => Promise<ActionResult<T>> {
  return (raw) =>
    withLogContext({ requestId: crypto.randomUUID(), action: config.name }, async () => {
      try {
        let context: Context<Access>;
        if (config.access === "public") {
          context = { session: null };
        } else if (config.access === "session") {
          context = { session: await requireSession() };
        } else if (typeof config.access === "string") {
          context = { session: await requireRole(config.access) };
        } else {
          await requireRole("SUPERADMIN");
          const targetId = z.object({ [config.access.canManage]: z.string().max(64) }).parse(raw)[
            config.access.canManage
          ];
          context = await requireCanManage(targetId as string);
        }

        const input = config.input.parse(raw);
        return { ok: true as const, data: await config.handler(input, context as Context<A>) };
      } catch (error) {
        unstable_rethrow(error);
        return toActionError(error);
      }
    });
}
