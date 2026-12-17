import { ApplicantsHeader } from "@/components/applicant/applicants-header";
import { Separator } from "@/components/ui/separator";
import { ApplicantsTableSkeleton } from "@/components/tables/table-skeleton";

export default function ApplicantsLoading() {
  return (
    <div className="flex flex-col gap-[3rem]">
      <ApplicantsHeader />
      <Separator />
      <ApplicantsTableSkeleton />
    </div>
  );
}
