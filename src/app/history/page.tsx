"use client";

import { useEffect, useState } from "react";
import { getAllBatches, BatchWithCount } from "@/server/batch";
import { formatClosedAtForUrl } from "@/lib/batch-utils";
import Separator from "@/components/layout/separator";
import Link from "next/link";
import { Archive, Calendar, ChevronRight, Users, Briefcase } from "lucide-react";

export default function HistoryPage() {
  const [batches, setBatches] = useState<BatchWithCount[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const result = await getAllBatches();
      if (result.success && result.batches) {
        setBatches(result.batches);
      }
      setLoading(false);
    }
    fetchData();
  }, []);

  // Format date for display
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // Group batches by job title
  const batchesByJob = batches.reduce((acc, batch) => {
    const key = batch.jobTitleSnapshot;
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(batch);
    return acc;
  }, {} as Record<string, BatchWithCount[]>);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse text-slate-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[3rem]">
      {/* Header */}
      <div className="flex flex-col gap-[1.5rem]">
        <div className="flex flex-row justify-between items-start">
          <div className="flex flex-col gap-[0.5rem]">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Link href="/recruitment" className="hover:text-blue-600 transition-colors">
                Recruitment
              </Link>
              <ChevronRight className="w-4 h-4" />
              <span className="text-slate-700">History</span>
            </div>
            <h1 className="text-[2rem] font-bold flex items-center gap-3">
              <Archive className="w-8 h-8 text-slate-600" />
              Applicant History
            </h1>
            <p className="text-[1rem] text-slate-600">
              Browse archived batches of applicants from closed job postings.
            </p>
          </div>
        </div>
      </div>
      <Separator />

      {/* Batches Grid */}
      {batches.length === 0 ? (
        <div className="py-16 text-center">
          <Archive className="w-16 h-16 mx-auto text-slate-300 mb-4" />
          <h2 className="text-xl font-semibold text-slate-700 mb-2">No archived batches yet</h2>
          <p className="text-slate-500">
            When you close a job posting, applicants will be archived here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {Object.entries(batchesByJob).map(([jobTitle, jobBatches]) => (
            <div key={jobTitle}>
              <h2 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-slate-500" />
                {jobTitle}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {jobBatches.map((batch) => {
                  const closedAtUrl = formatClosedAtForUrl(new Date(batch.closedAt));
                  return (
                    <Link
                      key={batch.id}
                      href={`/history/${batch.jobSlugSnapshot}/${closedAtUrl}`}
                      className="block p-4 bg-white border border-slate-200 rounded-xl hover:border-blue-300 hover:shadow-md transition-all group"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                          {batch.name}
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                          Archived
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 line-clamp-2 mb-4">
                        {batch.jobDescriptionSnapshot.substring(0, 100)}...
                      </p>
                      <div className="flex items-center gap-4 text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {batch.applicationCount} applicants
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          Closed {formatDate(new Date(batch.closedAt))}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
