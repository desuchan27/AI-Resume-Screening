"use client";

import { Button } from "@/components/buttons/button";
import Separator from "@/components/layout/separator";
import { JobListTable } from "@/components/tables/job-list-table";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { getJobs } from "@/server/job";
import { useEffect, useState } from "react";
import { JobListTableSkeleton } from "@/components/tables/table-skeleton";

function RecruitmentPage() {
  const [jobs, setJobs] = useState<
    Array<{
      id: string;
      title: string;
      slug: string;
      description: string;
      passingScore: number;
      status: "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED";
      deadline: Date | null;
      createdBy: string | null;
      createdAt: Date;
      updatedAt: Date;
      applicationCount: number;
      updatedBy: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchJobs() {
      setLoading(true);
      setError("");
      const response = await getJobs();
      if (response.success && response.jobs) {
        setJobs(response.jobs);
      } else {
        setError(response.message || "Failed to load recruitment jobs.");
      }
      setLoading(false);
    }
    fetchJobs();
  }, []);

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
      {loading ? (
        <JobListTableSkeleton />
      ) : error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : (
        <JobListTable jobs={jobs} />
      )}
    </div>
  );
}

export default RecruitmentPage;
