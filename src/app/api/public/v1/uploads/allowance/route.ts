import { publicRoute } from "@/server/public-api/handler";
import { checkUploadAllowed } from "@/server/public-api/uploads";

export const POST = publicRoute({ handler: ({ applicant }) => checkUploadAllowed(applicant) });
