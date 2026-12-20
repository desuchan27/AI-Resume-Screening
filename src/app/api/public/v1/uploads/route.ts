import { registerUploadInput } from "@/server/public-api/contract";
import { publicRoute } from "@/server/public-api/handler";
import { registerUpload } from "@/server/public-api/uploads";

export const POST = publicRoute({
  input: registerUploadInput,
  handler: ({ input, applicant }) => registerUpload(input, applicant),
});
