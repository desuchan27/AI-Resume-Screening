import { emailVerificationInput } from "@/server/public-api/contract";
import { requestEmailVerification } from "@/server/public-api/email-verification";
import { publicRoute } from "@/server/public-api/handler";

export const POST = publicRoute({ input: emailVerificationInput, handler: ({ input, applicant }) => requestEmailVerification(input, applicant) });
