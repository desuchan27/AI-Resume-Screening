"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getBatchesBySlug, getBatchBySlugAndDate, BatchWithCount } from "@/server/batch";
import { formatClosedAtForUrl } from "@/lib/batch-utils";
import { HistoryRankingTable } from "@/components/tables/history-ranking-table";
import Separator from "@/components/layout/separator";
import Link from "next/link";
import { Archive, Calendar, ChevronRight, Users } from "lucide-react";
import { ApplicationStatus } from "@/lib/application-status-config";

export default function BatchHistoryPage() {
  const params = useParams();
  const slug = params.slug as string;
  const closedAt = params.closedAt as string;

  const [batches, setBatches] = useState<BatchWithCount[]>([]);
  const [currentBatch, setCurrentBatch] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);

      // Fetch batches for sidebar - only from same job slug
      const batchesResult = await getBatchesBySlug(slug);
      if (batchesResult.success && batchesResult.batches) {
        setBatches(batchesResult.batches);
      }

      // Fetch current batch details using slug and closedAt
      const batchResult = await getBatchBySlugAndDate(slug, closedAt);
      if (batchResult.success) {
        setCurrentBatch(batchResult.batch);
        setApplications(batchResult.applications || []);
      }

      setLoading(false);
    }
    fetchData();
  }, [slug, closedAt]);

  // Transform applications for the table
  const tableApplications = applications.map((app, index) => ({
    id: app.id,
    rank: index + 1,
    name: `${app.firstName} ${app.middleInitial ? app.middleInitial + "." : ""} ${app.lastName}`,
    email: app.email,
    image: app.applicantImage,
    grade: app.aiAnalysis?.score ?? null,
    gradeLabel: app.aiAnalysis
      ? app.aiAnalysis.score >= 80
        ? "Excellent"
        : app.aiAnalysis.score >= 60
        ? "Good"
        : app.aiAnalysis.score >= 40
        ? "Fair"
        : "Low Relevance"
      : "Not Analyzed",
    remarks: app.aiAnalysis?.analysis?.substring(0, 200) || "No AI analysis available",
    status: app.status as ApplicationStatus,
    submittedAt: new Date(app.createdAt),
  }));

  // Sort by AI score (descending)
  tableApplications.sort((a, b) => (b.grade ?? 0) - (a.grade ?? 0));
  tableApplications.forEach((app, idx) => {
    app.rank = idx + 1;
  });

  // Format date for display
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // Check if a batch is currently selected
  const isBatchSelected = (batch: BatchWithCount) => {
    const batchClosedAtUrl = formatClosedAtForUrl(new Date(batch.closedAt));
    return batch.jobSlugSnapshot === slug && batchClosedAtUrl === closedAt;
  };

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
              <Link href="/history" className="hover:text-blue-600 transition-colors">
                History
              </Link>
              <ChevronRight className="w-4 h-4" />
              <span className="text-slate-700">{currentBatch?.jobTitleSnapshot || "Batch"}</span>
              <ChevronRight className="w-4 h-4" />
              <span className="text-slate-700">{closedAt}</span>
            </div>
            <h1 className="text-[2rem] font-bold">
              {currentBatch?.jobTitleSnapshot || "Batch History"}
            </h1>
            <p className="text-[1rem] text-slate-600">
              {currentBatch?.name} • Closed {currentBatch?.closedAt ? formatDate(new Date(currentBatch.closedAt)) : closedAt}
            </p>
          </div>
        </div>
      </div>
      <Separator />

      {/* Main Content */}
      <div className="flex gap-8">
        {/* Left: Table */}
        <div className="flex-1 min-w-0">
          <HistoryRankingTable applications={tableApplications} />
        </div>

        {/* Right: Batch List Sidebar */}
        <div className="w-80 flex-shrink-0">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sticky top-4">
            <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
              <Archive className="w-5 h-5 text-slate-500" />
              Archived Batches
            </h3>
            <div className="flex flex-col gap-2 max-h-[600px] overflow-y-auto">
              {batches.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">No batches found</p>
              ) : (
                batches.map((batch) => {
                  const batchClosedAtUrl = formatClosedAtForUrl(new Date(batch.closedAt));
                  return (
                    <Link
                      key={batch.id}
                      href={`/history/${batch.jobSlugSnapshot}/${batchClosedAtUrl}`}
                      className={`block p-3 rounded-lg border transition-all ${
                        isBatchSelected(batch)
                          ? "border-blue-500 bg-blue-50"
                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="font-medium text-sm text-slate-900 truncate">
                        {batch.jobTitleSnapshot}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{batch.name}</div>
                      <div className="flex items-center gap-3 mt-2 text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {batch.applicationCount} applicants
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {formatDate(new Date(batch.closedAt))}
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
