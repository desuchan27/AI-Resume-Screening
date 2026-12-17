import { RecruitmentHeader } from "@/components/job/recruitment-header";
import Separator from "@/components/layout/separator";
import { JobListTable } from "@/components/tables/job-list-table";
import { listJobs } from "@/server/data/jobs";

export default async function RecruitmentPage() {
  const jobs = await listJobs();

  return (
    <div className="flex flex-col gap-[3rem]">
      <RecruitmentHeader />
      <Separator />
      <JobListTable jobs={jobs} />
    </div>
  );
}
