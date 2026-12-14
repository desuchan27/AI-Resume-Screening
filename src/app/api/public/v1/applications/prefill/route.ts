import { prefillInput } from "@/server/public-api/contract";
import { publicRoute } from "@/server/public-api/handler";
import { prefillApplication } from "@/server/public-api/prefill";

export const POST = publicRoute({ input: prefillInput, handler: ({ input, applicant }) => prefillApplication(input, applicant) });
