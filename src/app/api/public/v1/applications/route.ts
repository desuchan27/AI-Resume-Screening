import { submitApplication } from "@/server/public-api/applications";
import { submitInput } from "@/server/public-api/contract";
import { publicRoute } from "@/server/public-api/handler";

export const POST = publicRoute({ input: submitInput, handler: ({ input, applicant }) => submitApplication(input, applicant) });
