"use client";

import { useState } from "react";
import { type Job } from "@/types/job";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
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
import { getEffectiveJobStatus, JOB_FILTER_TABS, type JobSortOption } from "@/lib/job-utils";
import { getHistoryLink } from "@/lib/batch-url";
import { TableContainer } from "@/components/ui/table-container";
import { Input } from "@/components/ui/input";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { pinJob, unpinJob } from "@/server/actions/jobs";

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
  pinnedJobIds: string[];
};

export function JobListTable({ jobs, pinnedJobIds: initialPinnedJobIds }: JobListTableProps) {
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<JobSortOption | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [searchTerm, setSearchTerm] = useState("");
  const [pinnedJobIds, setPinnedJobIds] = useState(() => new Set(initialPinnedJobIds));

  const handleTogglePin = async (jobId: string) => {
    const isPinned = pinnedJobIds.has(jobId);
    if (isPinned) {
      const result = await unpinJob({ jobId });
      if (result.ok) {
        setPinnedJobIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
      }
    } else {
      const result = await pinJob({ jobId });
      if (result.ok) {
        setPinnedJobIds((prev) => new Set([...prev, jobId]));
      }
    }
  };
  const itemsPerPage = 8;

  const handleColumnSort = (column: JobSortOption) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDirection(column === "title" ? "asc" : "desc");
    }
  };

  const renderSortIcon = (column: JobSortOption) => {
    if (sortBy !== column) {
      return <ArrowUpDown className="ml-1 inline-block h-4 w-4 opacity-40" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="ml-1 inline-block h-4 w-4" />
    ) : (
      <ArrowDown className="ml-1 inline-block h-4 w-4" />
    );
  };

  const filteredJobs = jobs.filter((job) => {
    const effectiveStatus = getEffectiveJobStatus(job);

    if (searchTerm && !job.title.toLowerCase().includes(searchTerm.toLowerCase())) {
      return false;
    }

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
        comparison = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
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

    return sortDirection === "asc" ? -comparison : comparison;
  });

  const totalPages = Math.ceil(sortedJobs.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentJobs = sortedJobs.slice(startIndex, endIndex);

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
          leftIcon={<SearchIcon className="h-4 w-4" />}
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1); // Reset to first page on search
          }}
          className="flex-1"
        />
      </div>
      <TableContainer>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem] [&>th]:font-medium [&>th]:text-slate-600">
                <th
                  className="cursor-pointer transition-colors select-none hover:bg-slate-50"
                  onClick={() => handleColumnSort("title")}
                >
                  Job Position{renderSortIcon("title")}
                </th>
                <th
                  className="cursor-pointer transition-colors select-none hover:bg-slate-50"
                  onClick={() => handleColumnSort("applicants")}
                >
                  Applicants{renderSortIcon("applicants")}
                </th>
                <th>Status</th>
                <th>Updated By</th>
                <th
                  className="cursor-pointer transition-colors select-none hover:bg-slate-50"
                  onClick={() => handleColumnSort("latest")}
                >
                  Last Updated{renderSortIcon("latest")}
                </th>
                <th>Deadline</th>
                <th className="w-12 !p-0"></th>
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
                    className={`border-b border-slate-100 text-left text-[1rem] font-medium transition-colors hover:bg-slate-50 [&>td]:px-[0.875rem] [&>td]:py-[0.875rem] ${
                      isClosed ? "bg-slate-100 text-slate-500" : ""
                    }`}
                  >
                    <td>
                      <Link
                        href={`/recruitment/${job.slug}`}
                        className={`cursor-pointer font-semibold transition-colors hover:underline ${
                          isClosed
                            ? "text-slate-500 hover:text-slate-700"
                            : "text-black hover:text-slate-700"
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
                    <td className="!font-light !text-slate-500">{formatDate(job.updatedAt)}</td>
                    <td className="!font-light !text-slate-500">{formatDate(job.deadline)}</td>
                    <td>
                      <div className="flex items-center gap-1">
                        <Link
                          href={`/recruitment/${job.slug}/details`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                          title="Edit job details"
                        >
                          <Edit2Icon className="h-4 w-4" />
                        </Link>
                        <Link
                          href={getHistoryLink(
                            job.latestBatchSlug || job.slug,
                            job.latestBatchClosedAt && job.latestBatchId
                              ? {
                                  closedAt: new Date(job.latestBatchClosedAt),
                                  id: job.latestBatchId,
                                }
                              : undefined,
                          )}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                          title="View history"
                        >
                          <HistoryIcon className="h-4 w-4" />
                        </Link>
                        <button
                          onClick={() => handleTogglePin(job.id)}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                            pinnedJobIds.has(job.id)
                              ? "bg-amber-100 text-amber-600 hover:bg-amber-200"
                              : "text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                          }`}
                          title={
                            pinnedJobIds.has(job.id) ? "Unpin from dashboard" : "Pin to dashboard"
                          }
                        >
                          <PinIcon className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <p className="text-sm text-slate-600">
              {startIndex + 1}-{Math.min(endIndex, sortedJobs.length)} of {sortedJobs.length} items
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outlined"
                size="sm"
                iconOnly
                rightIcon={<ChevronLeft className="h-4 w-4" />}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              />
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <Button
                  key={page}
                  variant={currentPage === page ? "primary" : "outlined"}
                  size="sm"
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </Button>
              ))}
              <Button
                variant="outlined"
                size="sm"
                iconOnly
                rightIcon={<ChevronRight className="h-4 w-4" />}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              />
            </div>
          </div>
        )}
      </TableContainer>
    </div>
  );
}
