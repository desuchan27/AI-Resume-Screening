import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/drizzle";
import { schema } from "@/db/schema";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { MIN_PASSWORD_LENGTH, PASSWORD_RESET_LINK_MINUTES } from "@/lib/password-policy";
import { authRateLimitStorage } from "@/server/services/rate-limit";
import { env } from "@/env";

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    requireEmailVerification: false,
    autoSignIn: false,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    resetPasswordTokenExpiresIn: PASSWORD_RESET_LINK_MINUTES * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const { sendPasswordReset } = await import("@/server/services/email/admin");
      await sendPasswordReset(user.email, url);
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        input: false,
      },
      firstName: {
        type: "string",
      },
      middleInitial: {
        type: "string",
      },
      lastName: {
        type: "string",
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Admins are created only by src/server/services/admin-accounts.ts, which inserts with Drizzle and never reaches this hook.
        // If sign-up is re-enabled by mistake, or a plugin creates users through better-auth, this still refuses.
        before: async () => {
          throw new APIError("FORBIDDEN", {
            message: "Accounts are created by an owner or superadmin.",
          });
        },
      },
    },
  },
  // Limits for direct calls to /api/auth/*, counted in the shared rate_limit table so they hold
  // across server instances. Vercel sets x-forwarded-for, which is better-auth's default IP header.
  rateLimit: {
    enabled: env.RATE_LIMIT_ENABLED,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 900, max: 3 },
      "/forget-password": { window: 900, max: 3 },
      "/reset-password": { window: 900, max: 5 },
    },
    customStorage: authRateLimitStorage,
  },
  plugins: [nextCookies()],
});
