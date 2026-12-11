import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/drizzle"; // your drizzle instance
import { schema } from "@/db/schema"
import { nextCookies } from "better-auth/next-js";
import { MIN_PASSWORD_LENGTH, PASSWORD_RESET_LINK_MINUTES } from "@/lib/password-policy";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    autoSignIn: false,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    resetPasswordTokenExpiresIn: PASSWORD_RESET_LINK_MINUTES * 60,
    sendResetPassword: async ({ user, url, token }, request) => {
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
  plugins: [nextCookies()],
});
