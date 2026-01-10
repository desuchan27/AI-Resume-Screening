import { Button } from "@/components/buttons/button";
import Separator from "@/components/layout/separator";
import { JobListTable } from "@/components/tables/job-list-table";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { getJobs } from "@/server/job";

async function RecruitmentPage() {
  const result = await getJobs();
  const jobs = result.success && result.jobs ? result.jobs : [];

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1.5rem]">
        <div className="flex flex-row justify-between items-start">
          <div className="flex flex-col gap-[0.5rem]">
            <h1 className="text-[2rem] font-bold">Recruitment</h1>
            <p className="text-[1rem] text-slate-600">
              Manage active job postings, view applicants, and track recruitment
              deadlines.
            </p>
          </div>
          <Link href="/add-job">
            <Button
              variant="primary"
              size="sm"
              rightIcon={<PlusIcon className="w-4 h-4" />}
            >
              Post New Job
            </Button>
          </Link>
        </div>
      </div>
      <Separator />
      <JobListTable jobs={jobs} />
    </div>
  );
}

export default RecruitmentPage;
