"use client";

import { useState } from "react";
import Link from "next/link";
import { Briefcase, ChevronDown, ChevronRight } from "lucide-react";
import { APPLICATION_STATUS_CONFIG, type ApplicationStatus } from "@/lib/application-status-config";
import { formatBatchUrl } from "@/lib/batch-utils";
import type { BatchSummary } from "@/server/data/batches";

function StatusCountBadges({ batch }: { batch: BatchSummary }) {
  const statusCounts: { status: ApplicationStatus; count: number }[] = [
    { status: "INTERVIEW", count: batch.interviewCount },
    { status: "QUALIFIED", count: batch.qualifiedCount },
    { status: "WAITLISTED", count: batch.waitlistedCount },
    { status: "UNQUALIFIED", count: batch.unqualifiedCount },
  ];

  const hasApplicants = statusCounts.some((s) => s.count > 0);

  if (!hasApplicants && batch.applicationCount === 0) {
    return <span className="text-xs text-slate-400">No applicants</span>;
  }

  return (
    <div className="flex flex-wrap gap-2 mt-auto">
      {statusCounts.map(({ status, count }) => {
        if (count === 0) return null;
        const config = APPLICATION_STATUS_CONFIG[status];
        return (
          <span
            key={status}
            className={`px-[0.875rem] py-[0.25rem] rounded-full text-xs font-medium border border-slate-200 flex items-center`}
          >
            {status === "WAITLISTED" ? (
              <span
                className="w-2 h-2 rounded-full mr-2"
                style={{
                  background: "linear-gradient(90deg, #22C55E 50%, #e2e8f0 50%)",
                }}
              />
            ) : (
              <span className={`w-2 h-2 rounded-full mr-2 ${config.bgColor}`}></span>
            )}
            {count} {config.label}
          </span>
        );
      })}
    </div>
  );
}

function BatchHistoryCard({ batch }: { batch: BatchSummary }) {
  
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <Link
      href={`/history/${batch.jobSlugSnapshot}/${formatBatchUrl(batch)}`}
      className="block p-5 bg-white border border-slate-200 rounded-xl hover:border-black transition-all group"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="text-[1.125rem] font-semibold text-black">
          {batch.firstApplicationDate
            ? `${formatDate(new Date(batch.firstApplicationDate))} - ${formatDate(new Date(batch.closedAt))}`
            : formatDate(new Date(batch.closedAt))}
        </div>
      </div>

      <StatusCountBadges batch={batch} />
    </Link>
  );
}

function JobGroup({ title, batches }: { title: string; batches: BatchSummary[] }) {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 transition-colors text-left"
      >
        <div className="flex items-center gap-2 font-semibold text-slate-800">
          <Briefcase className="w-5 h-5 text-slate-500" />
          {title}
        </div>
        {isOpen ? (
          <ChevronDown className="w-5 h-5 text-slate-400" />
        ) : (
          <ChevronRight className="w-5 h-5 text-slate-400" />
        )}
      </button>
      
      {isOpen && (
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 border-t border-slate-200">
          {batches.map((batch) => (
            <BatchHistoryCard key={batch.id} batch={batch} />
          ))}
        </div>
      )}
    </div>
  );
}


export function BatchHistoryGroups({ batches }: { batches: BatchSummary[] }) {
  const byJob = new Map<string, BatchSummary[]>();
  for (const batch of batches) {
    byJob.set(batch.jobTitleSnapshot, [...(byJob.get(batch.jobTitleSnapshot) ?? []), batch]);
  }
  return (
    <div className="flex flex-col gap-6">
      {Array.from(byJob, ([jobTitle, jobBatches]) => (
        <JobGroup key={jobTitle} title={jobTitle} batches={jobBatches} />
      ))}
    </div>
  );
}
