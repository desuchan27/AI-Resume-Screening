// No "server-only" import: scripts and tests load this with tsx, where that guard throws. The check below
// stops it from running in a browser instead.
import { z } from "zod";

if (typeof window !== "undefined") {
  throw new Error("src/env.ts holds server secrets and must not be imported by client code.");
}

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToUndefined, schema.optional());
const secret = (minLength: number) => z.string().trim().min(minLength);

const serverSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url(),
    BETTER_AUTH_SECRET: secret(32),
    BETTER_AUTH_URL: z.url(),
    PORTAL_API_SECRET: secret(32),
    // Set only while rotating PORTAL_API_SECRET, so requests signed with the old value still pass.
    PORTAL_API_SECRET_PREVIOUS: optional(secret(32)),
    APPLICATION_TOKEN_SECRET: secret(32),
    CRON_SECRET: optional(secret(24)),
    RATE_LIMIT_ENABLED: optional(z.enum(["true", "false"])).transform((value) => value !== "false"),
    GEMINI_API_KEY: optional(z.string().trim()),
    GEMINI_ANALYSIS_MODEL: optional(z.string().trim()).transform((v) => v ?? "gemini-2.5-pro"),
    GEMINI_EXTRACTION_MODEL: optional(z.string().trim()).transform((v) => v ?? "gemini-2.5-flash"),
    // Email is sent only when both are set; leaving one out is how local development turns it off.
    RESEND_API_KEY: optional(z.string().trim().startsWith("re_")),
    EMAIL_FROM: optional(z.string().trim().min(3)),
    UPLOADTHING_TOKEN: optional(z.string().trim()),
    UPLOADTHING_APP_ID: optional(
      z
        .string()
        .trim()
        .regex(/^[a-z0-9]+$/i),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && !env.CRON_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["CRON_SECRET"],
        message: "required in production",
      });
    }
  });

export type ServerEnv = z.infer<typeof serverSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverSchema.safeParse(source);
  if (result.success) return result.data;
  // Names and rules only: a value can be a secret.
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join(".")}: ${issue.message}`,
  );
  throw new Error(`Invalid environment variables:\n${problems.join("\n")}`);
}

// CI lint, typecheck and build jobs run without real secrets.
export const env: ServerEnv =
  process.env.SKIP_ENV_VALIDATION === "1"
    ? (process.env as unknown as ServerEnv)
    : parseServerEnv(process.env);
