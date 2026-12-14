import { fileKeyParam } from "@/server/public-api/contract";
import { publicRoute } from "@/server/public-api/handler";
import { removeUpload } from "@/server/public-api/uploads";

export const DELETE = publicRoute({
  handler: ({ params, applicant }) => removeUpload(fileKeyParam.parse(params.key), applicant),
});
