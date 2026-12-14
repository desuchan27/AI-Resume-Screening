import { emailVerificationConfirmInput } from "@/server/public-api/contract";
import { confirmEmailVerification } from "@/server/public-api/email-verification";
import { publicRoute } from "@/server/public-api/handler";

export const POST = publicRoute({
  input: emailVerificationConfirmInput,
  handler: ({ input }) => confirmEmailVerification(input),
});
