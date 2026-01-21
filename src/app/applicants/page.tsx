import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAllUniqueApplicants } from "@/server/applicant";
import { ApplicantsTable } from "@/components/tables/applicants-table";
import Separator from "@/components/layout/separator";

export default async function ApplicantsPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const result = await getAllUniqueApplicants();
  const applicants = result.success && result.applicants ? result.applicants : [];

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1.5rem]">
        <div className="flex flex-row justify-between items-start">
          <div className="flex flex-col gap-[0.5rem]">
            <h1 className="text-[2rem] font-bold">Applicants</h1>
            <p className="text-[1rem] text-slate-600">
              View and manage all unique applicants across all job postings.
            </p>
          </div>
        </div>
      </div>
      <Separator />
      <ApplicantsTable applicants={applicants} />
    </div>
  );
}
