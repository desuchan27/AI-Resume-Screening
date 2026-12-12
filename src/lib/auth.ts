import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/drizzle"; // your drizzle instance
import { schema } from "@/db/schema"
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { MIN_PASSWORD_LENGTH, PASSWORD_RESET_LINK_MINUTES } from "@/lib/password-policy";

export const auth = betterAuth({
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
      const { sendPasswordResetEmail } = await import("@/server/actions/password-reset");
      await sendPasswordResetEmail(user.email, url);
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
    }
  },
  databaseHooks: {
    user: {
      create: {
        // Admins are created only by src/server/services/admin-accounts.ts, which inserts with Drizzle and never reaches this hook.
        // If sign-up is re-enabled by mistake, or a plugin creates users through better-auth, this still refuses.
        before: async () => {
          throw new APIError("FORBIDDEN", { message: "Accounts are created by an owner or superadmin." });
        },
      },
    },
  },
  plugins: [nextCookies()],
});
