import { publicRoute } from "@/server/public-api/handler";
import { listPublicJobs } from "@/server/public-api/jobs";

export const GET = publicRoute({ handler: () => listPublicJobs() });
