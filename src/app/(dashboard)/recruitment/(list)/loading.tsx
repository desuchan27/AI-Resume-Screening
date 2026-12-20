import { RecruitmentHeader } from "@/components/job/recruitment-header";
import { Separator } from "@/components/ui/separator";
import { JobListTableSkeleton } from "@/components/tables/table-skeleton";

export default function RecruitmentLoading() {
  return (
    <div className="flex flex-col gap-[3rem]">
      <RecruitmentHeader />
      <Separator />
      <JobListTableSkeleton />
    </div>
  );
}
