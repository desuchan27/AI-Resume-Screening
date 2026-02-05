"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getBatchesBySlug, getBatchBySlugAndDate, BatchWithCount } from "@/server/batch";
import { formatClosedAtForUrl } from "@/lib/batch-utils";
import { HistoryRankingTable } from "@/components/tables/history-ranking-table";
import Separator from "@/components/layout/separator";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Title } from "@/components/typography/title";
import Link from "next/link";
import { Archive, Users } from "lucide-react";
import { ApplicationStatus } from "@/lib/application-status-config";
import { TableBody, TableContainer, TableHeader, TableSection } from "@/components/container/table-container";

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

  // Get date range for subtitle
  const getDateRangeText = () => {
    if (tableApplications.length > 0) {
      // Sort by submittedAt to get the earliest
      const sortedByDate = [...tableApplications].sort(
        (a, b) => a.submittedAt.getTime() - b.submittedAt.getTime()
      );
      const firstDate = formatDate(sortedByDate[0].submittedAt);
      const closedDate = currentBatch?.closedAt 
        ? formatDate(new Date(currentBatch.closedAt)) 
        : closedAt;
      return `${firstDate} - ${closedDate}`;
    }
    return currentBatch?.closedAt 
      ? `Closed ${formatDate(new Date(currentBatch.closedAt))}` 
      : closedAt;
  };

  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: "History", href: "/history" },
    { label: currentBatch?.jobTitleSnapshot || "Batch" },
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
          <Title
            title={currentBatch?.jobTitleSnapshot || "Batch History"}
            subtitle={getDateRangeText()}
            textAlign="left"
            className="!py-0"
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex gap-8">
        {/* Left: Table */}
        <div className="flex-1 min-w-0">
          <HistoryRankingTable applications={tableApplications} jobSlug={slug} />
        </div>

        {/* Right: Batch List Sidebar */}
        <div className="w-80 flex-shrink-0">
          <TableContainer className="sticky top-4">
            <TableHeader>
              <h3 className="font-semibold text-[0.875rem] flex items-center gap-2">
                Archived {batches[0]?.jobTitleSnapshot}s
              </h3>
            </TableHeader>
            <TableBody className="flex-col gap-0 !p-0 max-h-[600px] overflow-y-auto">
              {batches.length === 0 ? (
                <TableSection className="text-sm text-slate-500 py-4 text-center">No batches found</TableSection>
              ) : (
                batches.map((batch) => {
                  const batchClosedAtUrl = formatClosedAtForUrl(new Date(batch.closedAt));
                  return (
                    <TableSection className={`block transition-all ${
                          isBatchSelected(batch)
                            ? "bg-slate-100"
                            : "hover:bg-slate-50"
                        }`}>
                      <Link
                        key={batch.id}
                        href={`/history/${batch.jobSlugSnapshot}/${batchClosedAtUrl}`}
                        
                      >
                        <div className="font-semibold text-[0.875rem] text-slate-900">
                          {batch.firstApplicationDate
                            ? `${formatDate(new Date(batch.firstApplicationDate))} - ${formatDate(new Date(batch.closedAt))}`
                            : formatDate(new Date(batch.closedAt))}
                        </div>
                        <div className="flex items-center gap-3 mt-2 text-xs text-slate-400">
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {batch.applicationCount} applicants
                          </span>
                        </div>
                      </Link>
                    </TableSection>
                  );
                })
              )}
            </TableBody>
          </TableContainer>
        </div>
      </div>
    </div>
  );
}
