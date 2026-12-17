import { RecruitmentHeader } from "@/components/job/recruitment-header";
import Separator from "@/components/layout/separator";
import { JobListTable } from "@/components/tables/job-list-table";
import { listPinnedJobIds } from "@/server/data/dashboard";
import { listJobs } from "@/server/data/jobs";

export default async function RecruitmentPage() {
  const [jobs, pinnedJobIds] = await Promise.all([listJobs(), listPinnedJobIds()]);

  return (
    <div className="flex flex-col gap-[3rem]">
      <RecruitmentHeader />
      <Separator />
      <JobListTable jobs={jobs} pinnedJobIds={[...pinnedJobIds]} />
    </div>
  );
}
