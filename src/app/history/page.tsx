"use client";

import { useEffect, useState } from "react";
import { getAllBatches, BatchWithCount } from "@/server/batch";
import { formatClosedAtForUrl } from "@/lib/batch-utils";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Title } from "@/components/typography/title";
import Link from "next/link";
import { Archive, Users, Briefcase, ChevronDown, ChevronRight } from "lucide-react";
import { APPLICATION_STATUS_CONFIG, ApplicationStatus } from "@/lib/application-status-config";

// Helper component for dynamic status badges
function StatusCountBadges({ batch }: { batch: BatchWithCount }) {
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

// Separate Card Component
function BatchHistoryCard({ batch }: { batch: BatchWithCount }) {
  const closedAtUrl = formatClosedAtForUrl(new Date(batch.closedAt));
  
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <Link
      href={`/history/${batch.jobSlugSnapshot}/${closedAtUrl}`}
      className="block p-5 bg-white border border-slate-200 rounded-xl hover:border-black transition-all group"
    >
      {/* Date Range & Status Tag */}
      <div className="flex items-start justify-between mb-3">
        <div className="text-[1.125rem] font-semibold text-black">
          {batch.firstApplicationDate
            ? `${formatDate(new Date(batch.firstApplicationDate))} - ${formatDate(new Date(batch.closedAt))}`
            : formatDate(new Date(batch.closedAt))}
        </div>
      </div>

      {/* Dynamic Status Badges */}
      <StatusCountBadges batch={batch} />
    </Link>
  );
}

// Sub-component for Job Group with Accordion
function JobGroup({ title, batches }: { title: string; batches: BatchWithCount[] }) {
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

  // Group batches by job title
  const batchesByJob = batches.reduce((acc, batch) => {
    const key = batch.jobTitleSnapshot;
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(batch);
    return acc;
  }, {} as Record<string, BatchWithCount[]>);

  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: "History" },
  ];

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
      <div className="flex flex-col gap-[1rem]">
        <Breadcrumb items={breadcrumbItems} />
        <div className="flex flex-row justify-between items-start border-b border-slate-200 pb-[1rem]">
          <div className="flex items-center gap-3">
            <Title
              title="Applicant History"
              subtitle="Browse archived batches of applicants from closed job postings."
              textAlign="left"
              className="!py-0"
            />
          </div>
        </div>
      </div>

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
        <div className="flex flex-col gap-6">
          {Object.entries(batchesByJob).map(([jobTitle, jobBatches]) => (
            <JobGroup key={jobTitle} title={jobTitle} batches={jobBatches} />
          ))}
        </div>
      )}
    </div>
  );
}
