import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { RateLimitError } from "@/lib/rate-limit-error";
import { env } from "@/env";
import { logger } from "@/lib/logger";

type Window = { max: number; seconds: number };

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const RATE_LIMIT_RULES = {
  "prefill-ip": [
    { max: 10, seconds: 10 * MINUTE },
    { max: 40, seconds: DAY },
  ],
  "submit-ip": [{ max: 5, seconds: HOUR }],
  "submit-email-job": [{ max: 3, seconds: DAY }],
  "verify-send-email": [{ max: 3, seconds: 15 * MINUTE }],
  "verify-send-ip": [{ max: 10, seconds: HOUR }],
  "upload-ip": [{ max: 30, seconds: 10 * MINUTE }],
  "gemini-global": [{ max: 300, seconds: HOUR }],
  "sign-in-email": [
    { max: 5, seconds: MINUTE },
    { max: 20, seconds: HOUR },
  ],
  "reset-email": [{ max: 3, seconds: 15 * MINUTE }],
} satisfies Record<string, Window[]>;

type RateLimitRule = keyof typeof RATE_LIMIT_RULES;

// A fixed window per key: one atomic upsert counts the request, restarting the window once it has
// passed, so concurrent requests on any server instance can't slip past the limit together.
async function consumeWindow(
  key: string,
  max: number,
  seconds: number,
): Promise<{ allowed: boolean; retryAfter: number }> {
  const { rows } = await db.execute<{ count: number; retry_after: number }>(sql`
    insert into rate_limit (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      window_start = case when rate_limit.window_start <= now() - make_interval(secs => ${seconds}) then now() else rate_limit.window_start end,
      count = case when rate_limit.window_start <= now() - make_interval(secs => ${seconds}) then 1 else rate_limit.count + 1 end
    returning count, greatest(1, ceil(extract(epoch from (window_start + make_interval(secs => ${seconds}) - now()))))::int as retry_after
  `);

  // Roughly one call in a hundred prunes old counters, so the table stays small without a cron job.
  if (Math.random() < 0.01) {
    await db.execute(sql`delete from rate_limit where window_start < now() - interval '2 days'`);
  }

  const [row] = rows;
  return { allowed: row.count <= max, retryAfter: row.retry_after };
}

function enabled(): boolean {
  return env.RATE_LIMIT_ENABLED;
}

// Fails open when the counter store is unreachable, so a database hiccup doesn't block applicants;
// gemini-global fails closed because it guards spend, and a skipped analysis can be re-run.
export async function enforceLimit(rule: RateLimitRule, identifier: string): Promise<void> {
  if (!enabled()) return;

  for (const window of RATE_LIMIT_RULES[rule]) {
    let result: { allowed: boolean; retryAfter: number };
    try {
      result = await consumeWindow(
        `${rule}:${window.seconds}:${identifier.toLowerCase()}`,
        window.max,
        window.seconds,
      );
    } catch (error) {
      if (rule === "gemini-global") throw error;
      logger.warn("rate_limit.store_failed", { rule, error });
      return;
    }
    if (!result.allowed) {
      logger.info("rate_limit.hit", { rule, windowSeconds: window.seconds });
      throw new RateLimitError(result.retryAfter);
    }
  }
}

// better-auth's limiter for its own /api/auth routes, kept in the same table.
export const authRateLimitStorage = {
  consume: async (key: string, rule: { window: number; max: number }) => {
    if (!enabled()) return { allowed: true, retryAfter: null };
    try {
      const result = await consumeWindow(`auth:${rule.window}:${key}`, rule.max, rule.window);
      return { allowed: result.allowed, retryAfter: result.allowed ? null : result.retryAfter };
    } catch (error) {
      logger.warn("rate_limit.store_failed", { rule: "auth", error });
      return { allowed: true, retryAfter: null };
    }
  },
};
