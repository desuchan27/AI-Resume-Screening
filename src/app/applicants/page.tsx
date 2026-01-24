"use client";

import { getAllUniqueApplicants } from "@/server/applicant";
import { ApplicantsTable } from "@/components/tables/applicants-table";
import Separator from "@/components/layout/separator";
import { useEffect, useState } from "react";
import { ApplicantsTableSkeleton } from "@/components/tables/table-skeleton";

// Define the Applicant type based on the server response
type Applicant = {
  id: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  email: string;
  phone: string;
  applicantImage: string | null;
  createdAt: Date;
  totalApplications: number;
};

export default function ApplicantsPage() {
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchApplicants() {
      setLoading(true);
      const result = await getAllUniqueApplicants();
      if (result.success && result.applicants) {
        setApplicants(result.applicants);
      }
      setLoading(false);
    }
    fetchApplicants();
  }, []);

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
      {loading ? (
        <ApplicantsTableSkeleton />
      ) : (
        <ApplicantsTable applicants={applicants} />
      )}
    </div>
  );
}

