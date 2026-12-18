// Server-side logging, one JSON line per event. The portal keeps an identical copy (see shared-files.md in
// architecture-docs). No "server-only" import: tests and scripts load this with tsx, where that guard throws;
// node:async_hooks keeps it out of client bundles anyway.
import { AsyncLocalStorage } from "node:async_hooks";
import { env } from "@/env";

type Level = "debug" | "info" | "warn" | "error";
export type LogContext = Record<string, unknown>;

// Personal data and credentials are matched by key name, so a new call site is covered without a list
// of its own. IDs (applicationId, jobId, requestId) stay readable.
const REDACTED_KEY =
  /^(e-?mail|to|recipient|recipientEmail|phone|mobile|password|token|secret|authorization|cookie|name|fullName|firstName|lastName|middleInitial|address|ip|applicantIp|url|fileUrl|link|setupLink)$/i;
const MAX_DEPTH = 5;

const requestContext = new AsyncLocalStorage<LogContext>();

// Everything logged inside `fn`, however deep, carries `context` (e.g. the request ID).
export function withLogContext<T>(context: LogContext, fn: () => T): T {
  return requestContext.run({ ...requestContext.getStore(), ...context }, fn);
}

// For work that runs after the response (next/server `after`), which may not inherit the context.
export function bindLogContext<T>(fn: () => T): () => T {
  const store = requestContext.getStore();
  return store ? () => requestContext.run(store, fn) : fn;
}

export function redact(value: unknown, depth = 0): unknown {
  if (value instanceof Error) return serializeError(value, depth);
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[truncated]";
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      REDACTED_KEY.test(key) ? "[redacted]" : redact(item, depth + 1),
    ]),
  );
}

function serializeError(error: Error, depth: number): LogContext {
  const code = (error as { code?: unknown }).code;
  return {
    name: error.name,
    // Drizzle puts the query parameters (emails, names) in the message.
    message: error.message.replace(/\nparams:[\s\S]*$/, "\nparams: [redacted]"),
    ...(typeof code === "string" && { code }),
    stack: error.stack?.replace(/\nparams:[^\n]*/g, ""),
    ...(error.cause !== undefined &&
      depth < MAX_DEPTH && { cause: redact(error.cause, depth + 1) }),
  };
}

function write(level: Level, event: string, context?: LogContext) {
  if (level === "debug" && env.NODE_ENV === "production") return;
  const fields = redact({ ...requestContext.getStore(), ...context }) as LogContext;
  const line = JSON.stringify({ level, event, time: new Date().toISOString(), ...fields });
  console[level === "debug" ? "log" : level](line);
}

// Events are fixed names ("submission.created"); anything variable goes in the context.
export const logger = {
  debug: (event: string, context?: LogContext) => write("debug", event, context),
  info: (event: string, context?: LogContext) => write("info", event, context),
  warn: (event: string, context?: LogContext) => write("warn", event, context),
  error: (event: string, context?: LogContext) => write("error", event, context),
  // Plain text for a developer's terminal, e.g. a verification code while email is off. Never in production.
  devOnly: (message: string) => {
    if (env.NODE_ENV !== "production") console.info(message);
  },
};
