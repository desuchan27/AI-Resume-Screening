"use client";

import { useState, useEffect } from "react";
import { Job } from "@/types/job";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/buttons/button";
import {
  Edit2Icon,
  ChevronLeft,
  ChevronRight,
  SearchIcon,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  HistoryIcon,
  PinIcon,
} from "lucide-react";
import Link from "next/link";
import {
  getEffectiveJobStatus,
  JOB_FILTER_TABS,
  JobSortOption,
} from "@/lib/job-utils";
import { getHistoryLink } from "@/lib/batch-utils";
import { TableContainer } from "@/components/container/table-container";
import { Input } from "@/components/forms/input";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { getPinnedJobs } from "@/server/dashboard";
import { pinJob, unpinJob } from "@/server/job";

type JobListTableProps = {
  jobs: Array<
    Job & {
      applicationCount: number;
      updatedBy: string;
      latestBatchClosedAt?: Date | string | null;
      latestBatchSlug?: string | null;
      latestBatchId?: string | null;
    }
  >;
};

export function JobListTable({ jobs }: JobListTableProps) {
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<JobSortOption | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [searchTerm, setSearchTerm] = useState("");
  const [pinnedJobIds, setPinnedJobIds] = useState<Set<string>>(new Set());

  // Fetch pinned jobs on mount
  useEffect(() => {
    async function fetchPinned() {
      const result = await getPinnedJobs();
      if (result.success && result.pinnedJobs) {
        setPinnedJobIds(new Set(result.pinnedJobs.map((p) => p.jobId)));
      }
    }
    fetchPinned();
  }, []);

  const handleTogglePin = async (jobId: string) => {
    const isPinned = pinnedJobIds.has(jobId);
    if (isPinned) {
      const result = await unpinJob(jobId);
      if (result.success) {
        setPinnedJobIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
      }
    } else {
      const result = await pinJob(jobId);
      if (result.success) {
        setPinnedJobIds((prev) => new Set([...prev, jobId]));
      }
    }
  };
  const itemsPerPage = 8;

  // Handle column header click for sorting
  const handleColumnSort = (column: JobSortOption) => {
    if (sortBy === column) {
      // Toggle direction if clicking the same column
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      // Set new sort with default direction
      setSortBy(column);
      setSortDirection(column === "title" ? "asc" : "desc");
    }
  };

  // Render sort icon for table headers
  const renderSortIcon = (column: JobSortOption) => {
    if (sortBy !== column) {
      return <ArrowUpDown className="w-4 h-4 ml-1 inline-block opacity-40" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="w-4 h-4 ml-1 inline-block" />
    ) : (
      <ArrowDown className="w-4 h-4 ml-1 inline-block" />
    );
  };

  // Filter jobs based on effective status and search term
  const filteredJobs = jobs.filter((job) => {
    const effectiveStatus = getEffectiveJobStatus(job);

    // Search filter
    if (
      searchTerm &&
      !job.title.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return false;
    }

    // Status filter
    if (statusFilter === "All") return true;

    // For DRAFT, ACTIVE, CLOSED, ARCHIVED - match the effective status
    return effectiveStatus === statusFilter;
  });

  const STATUS_PRIORITY: Record<string, number> = {
    ACTIVE: 0,
    DEADLINE: 1,
    CLOSED: 2,
    DRAFT: 3,
    ARCHIVED: 4,
  };

  const toTime = (date: Date | string | null | undefined) => {
    if (!date) return Number.NaN;
    const parsed = new Date(date).getTime();
    return Number.isNaN(parsed) ? Number.NaN : parsed;
  };

  const compareByDeadlineAsc = (
    aDate: Date | string | null | undefined,
    bDate: Date | string | null | undefined,
  ) => {
    const aTime = toTime(aDate);
    const bTime = toTime(bDate);

    if (Number.isNaN(aTime) && Number.isNaN(bTime)) return 0;
    if (Number.isNaN(aTime)) return 1;
    if (Number.isNaN(bTime)) return -1;
    return aTime - bTime;
  };

  const compareByUpdatedDesc = (
    aDate: Date | string | null | undefined,
    bDate: Date | string | null | undefined,
  ) => {
    const aTime = toTime(aDate);
    const bTime = toTime(bDate);

    if (Number.isNaN(aTime) && Number.isNaN(bTime)) return 0;
    if (Number.isNaN(aTime)) return 1;
    if (Number.isNaN(bTime)) return -1;
    return bTime - aTime;
  };

  // Sort filtered jobs
  const sortedJobs = [...filteredJobs].sort((a, b) => {
    if (!sortBy) {
      const statusA = getEffectiveJobStatus(a);
      const statusB = getEffectiveJobStatus(b);
      const statusDelta =
        (STATUS_PRIORITY[statusA] ?? Number.MAX_SAFE_INTEGER) -
        (STATUS_PRIORITY[statusB] ?? Number.MAX_SAFE_INTEGER);

      if (statusDelta !== 0) return statusDelta;

      // For active pipeline jobs, prioritize nearer deadlines.
      if (statusA === "ACTIVE" || statusA === "DEADLINE") {
        const byDeadline = compareByDeadlineAsc(a.deadline, b.deadline);
        if (byDeadline !== 0) return byDeadline;
      }

      const byUpdated = compareByUpdatedDesc(a.updatedAt, b.updatedAt);
      if (byUpdated !== 0) return byUpdated;

      return a.title.localeCompare(b.title);
    }

    let comparison = 0;

    switch (sortBy) {
      case "latest":
        comparison =
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        break;
      case "applicants":
        comparison = b.applicationCount - a.applicationCount;
        break;
      case "title":
        comparison = a.title.localeCompare(b.title);
        break;
      default:
        return 0;
    }

    // Reverse if ascending
    return sortDirection === "asc" ? -comparison : comparison;
  });

  // Pagination
  const totalPages = Math.ceil(sortedJobs.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentJobs = sortedJobs.slice(startIndex, endIndex);

  // Format date
  const formatDate = (date: Date | null | undefined) => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="flex flex-col gap-[1.5rem]">
      {/* Filter and Search Bar */}
      <div className="flex flex-row gap-[0.5rem]">
        <FilterDropdown
          options={[...JOB_FILTER_TABS]}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value);
            setCurrentPage(1);
          }}
        />
        <Input
          type="text"
          placeholder="Search positions..."
          leftIcon={<SearchIcon className="w-4 h-4" />}
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1); // Reset to first page on search
          }}
          className="flex-1"
        />
      </div>
      <TableContainer>
        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:font-medium [&>th]:text-slate-600 [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                <th
                  className="cursor-pointer hover:bg-slate-50 transition-colors select-none"
                  onClick={() => handleColumnSort("title")}
                >
                  Job Position{renderSortIcon("title")}
                </th>
                <th
                  className="cursor-pointer hover:bg-slate-50 transition-colors select-none"
                  onClick={() => handleColumnSort("applicants")}
                >
                  Applicants{renderSortIcon("applicants")}
                </th>
                <th>Status</th>
                <th>Updated By</th>
                <th
                  className="cursor-pointer hover:bg-slate-50 transition-colors select-none"
                  onClick={() => handleColumnSort("latest")}
                >
                  Last Updated{renderSortIcon("latest")}
                </th>
                <th>Deadline</th>
                <th className="!p-0 w-12"></th>
              </tr>
            </thead>
            <tbody>
              {currentJobs.map((job) => {
                const effectiveStatus = getEffectiveJobStatus(job);
                // Only gray out if actually CLOSED or ARCHIVED (not DEADLINE)
                const isClosed = effectiveStatus === "CLOSED" || effectiveStatus === "ARCHIVED";
                
                return (
                  <tr
                    key={job.id}
                    className={`border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem] ${
                      isClosed ? "bg-slate-100 text-slate-500" : ""
                    }`}
                  >
                    <td>
                      <Link
                        href={`/recruitment/${job.slug}`}
                        className={`font-semibold hover:underline transition-colors cursor-pointer ${
                          isClosed ? "text-slate-500 hover:text-slate-700" : "text-black hover:text-slate-700"
                        }`}
                      >
                        {job.title}
                      </Link>
                    </td>
                    <td>{isClosed ? "-" : job.applicationCount}</td>
                    <td>
                      <StatusBadge status={effectiveStatus} />
                    </td>
                    <td>{job.updatedBy}</td>
                    <td className="!text-slate-500 !font-light">
                      {formatDate(job.updatedAt)}
                    </td>
                    <td className="!text-slate-500 !font-light">
                      {formatDate(job.deadline)}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <Link
                          href={`/recruitment/${job.slug}/details`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-md hover:bg-slate-100 transition-colors text-slate-600 hover:text-slate-900"
                          title="Edit job details"
                        >
                          <Edit2Icon className="w-4 h-4" />
                        </Link>
                        <Link
                          href={getHistoryLink(
                            job.latestBatchSlug || job.slug,
                            job.latestBatchClosedAt && job.latestBatchId 
                              ? { closedAt: new Date(job.latestBatchClosedAt), id: job.latestBatchId } 
                              : undefined
                          )}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-md hover:bg-slate-100 transition-colors text-slate-600 hover:text-slate-900"
                          title="View history"
                        >
                          <HistoryIcon className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleTogglePin(job.id)}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors ${
                            pinnedJobIds.has(job.id)
                              ? "bg-amber-100 text-amber-600 hover:bg-amber-200"
                              : "hover:bg-slate-100 text-slate-400 hover:text-amber-600"
                          }`}
                          title={pinnedJobIds.has(job.id) ? "Unpin from dashboard" : "Pin to dashboard"}
                        >
                          <PinIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <p className="text-sm text-slate-600">
              {startIndex + 1}-{Math.min(endIndex, sortedJobs.length)} of{" "}
              {sortedJobs.length} items
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outlined"
                size="sm"
                iconOnly
                rightIcon={<ChevronLeft className="w-4 h-4" />}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              />
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                (page) => (
                  <Button
                    key={page}
                    variant={currentPage === page ? "primary" : "outlined"}
                    size="sm"
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </Button>
                )
              )}
              <Button
                variant="outlined"
                size="sm"
                iconOnly
                rightIcon={<ChevronRight className="w-4 h-4" />}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={currentPage === totalPages}
              />
            </div>
          </div>
        )}
      </TableContainer>
    </div>
  );
}
