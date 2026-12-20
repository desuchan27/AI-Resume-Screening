import { ApplicantsHeader } from "@/components/applicant/applicants-header";
import { ApplicantsTable } from "@/components/tables/applicants-table";
import { Separator } from "@/components/ui/separator";
import { listApplicants } from "@/server/data/applicants";

export default async function ApplicantsPage() {
  const applicants = await listApplicants();

  return (
    <div className="flex flex-col gap-[3rem]">
      <ApplicantsHeader />
      <Separator />
      <ApplicantsTable applicants={applicants} />
    </div>
  );
}
