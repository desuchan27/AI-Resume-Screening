import { jobSlugParam } from "@/server/public-api/contract";
import { publicRoute } from "@/server/public-api/handler";
import { getPublicJob } from "@/server/public-api/jobs";

export const GET = publicRoute({ handler: ({ params }) => getPublicJob(jobSlugParam.parse(params.slug)) });
