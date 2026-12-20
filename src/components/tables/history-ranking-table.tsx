"use client";

import { useState } from "react";
import {
  SearchIcon,
  ChevronLeft,
  ChevronRight,
  User,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ArrowRight,
} from "lucide-react";
import { TableContainer } from "@/components/ui/table-container";
import { Input } from "@/components/ui/input";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import Link from "next/link";
import { ApplicationStatus } from "@/lib/application-status-config";
import { ScoreCircle } from "@/components/screening/score-circle";
import { ApplicationStatusDropdown } from "@/components/application/application-status-dropdown";

// Application status options based on applicationStatusEnum
const APPLICATION_STATUS_OPTIONS = [
  { label: "All", value: "All" },
  { label: "Pending", value: "PENDING" },
  { label: "Qualified", value: "QUALIFIED" },
  { label: "Unqualified", value: "UNQUALIFIED" },
  { label: "Waitlisted", value: "WAITLISTED" },
  { label: "Interview", value: "INTERVIEW" },
];

type Application = {
  id: string;
  rank: number;
  name: string;
  email: string;
  image?: string | null;
  grade: number | null;
  gradeLabel: string;
  remarks: string;
  status: ApplicationStatus;
  submittedAt: Date;
  interviewDate?: Date;
};

type HistoryRankingTableProps = {
  applications: Application[];
  jobSlug?: string; // Optional - for linking to applicant details
  batchId?: string; // For context
};

type SortOption = "ranking" | "name" | "submission";

export function HistoryRankingTable({
  applications,
  jobSlug,
  batchId,
}: HistoryRankingTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortOption>("ranking");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [itemsPerPageInput, setItemsPerPageInput] = useState("20");

  // Handle column header click for sorting
  const handleColumnSort = (column: SortOption) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDirection(
        column === "name" ? "asc" : column === "ranking" ? "asc" : "desc"
      );
    }
  };

  // Render sort icon for table headers
  const renderSortIcon = (column: SortOption) => {
    if (sortBy !== column) {
      return <ArrowUpDown className="w-4 h-4 ml-1 inline-block opacity-40" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="w-4 h-4 ml-1 inline-block" />
    ) : (
      <ArrowDown className="w-4 h-4 ml-1 inline-block" />
    );
  };

  // Filter applications
  const filteredApplications = applications.filter((app) => {
    // Search filter
    if (
      searchTerm &&
      !app.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !app.email.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return false;
    }

    // Status filter
    if (statusFilter !== "All" && app.status !== statusFilter) {
      return false;
    }

    return true;
  });

  // Sort applications
  const sortedApplications = [...filteredApplications].sort((a, b) => {
    let comparison = 0;

    switch (sortBy) {
      case "ranking":
        comparison = a.rank - b.rank;
        break;
      case "name":
        comparison = a.name.localeCompare(b.name);
        break;
      case "submission":
        const dateA = statusFilter === "INTERVIEW" && a.interviewDate ? a.interviewDate : a.submittedAt;
        const dateB = statusFilter === "INTERVIEW" && b.interviewDate ? b.interviewDate : b.submittedAt;
        comparison = new Date(dateB).getTime() - new Date(dateA).getTime();
        break;
      default:
        return 0;
    }

    return sortDirection === "asc" ? comparison : -comparison;
  });

  // Pagination
  const totalPages = Math.ceil(sortedApplications.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentApplications = sortedApplications.slice(startIndex, endIndex);

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };



  return (
    <div className="flex flex-col gap-[1.5rem]">
      <div className="flex flex-row gap-[0.5rem] items-end flex-wrap">
        <div className="flex flex-col gap-2">
          <label className="text-[0.875rem] font-medium text-slate-600">
            Status:
          </label>
          <FilterDropdown
            options={APPLICATION_STATUS_OPTIONS}
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setCurrentPage(1);
            }}
          />
        </div>
        <Input
          type="text"
          label="Search name/email:"
          leftIcon={<SearchIcon className="w-4 h-4" />}
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1);
          }}
          className="flex-1 min-w-[200px]"
        />
        <div className="flex items-end gap-2">
          <Input
            id="itemsPerPage"
            label="Applicants per page:"
            type="text"
            value={itemsPerPageInput}
            onChange={(e) => {
              setItemsPerPageInput(e.target.value);
              const value = parseInt(e.target.value);
              if (!isNaN(value) && value >= 1 && value <= 100) {
                setItemsPerPage(value);
                setCurrentPage(1);
              }
            }}
            className="w-40"
          />
        </div>
      </div>
      <TableContainer>
        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                <th
                  className={`w-24 cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                    sortBy === "ranking"
                      ? "font-bold text-black bg-slate-50"
                      : "font-medium text-slate-600"
                  }`}
                  onClick={() => handleColumnSort("ranking")}
                >
                  Rank{renderSortIcon("ranking")}
                </th>
                <th
                  className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                    sortBy === "name"
                      ? "font-bold text-black"
                      : "font-medium text-slate-600"
                  }`}
                  onClick={() => handleColumnSort("name")}
                >
                  Name{renderSortIcon("name")}
                </th>
                <th
                  className={`cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                    sortBy === "submission"
                      ? "font-bold text-black"
                      : "font-medium text-slate-600"
                  }`}
                  onClick={() => handleColumnSort("submission")}
                >
                  {statusFilter === "INTERVIEW" ? "Interview Date" : "Date"}
                  {renderSortIcon("submission")}
                </th>
                <th className="font-medium text-slate-600">Grade</th>
                <th className="font-medium text-slate-600">Remarks</th>
                <th className="font-medium text-slate-600">Status</th>
              </tr>
            </thead>
            <tbody>
              {currentApplications.map((app) => (
                <tr
                  key={app.id}
                  className="border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem] [&>td]:align-top"
                >
                  <td className="font-bold text-slate-700">{app.rank}</td>
                  <td>
                    <Link
                      href={
                        jobSlug
                          ? `/recruitment/${jobSlug}/applicants/${app.id}`
                          : `/applicants/${app.email}`
                      }
                      className="flex items-start justify-start gap-3 hover:opacity-80 transition-opacity group"
                    >
                      {/* Avatar */}
                      <div className="flex-shrink-0">
                        {app.image ? (
                          <img
                            src={app.image}
                            alt={app.name}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center">
                            <User className="w-6 h-6 text-slate-500" />
                          </div>
                        )}
                      </div>
                      {/* Name and Email */}
                      <div className="flex flex-col items-start justify-start">
                        <span className="font-semibold text-black group-hover:text-blue-600 transition-colors">
                          {app.name}
                        </span>
                        <span className="text-sm text-slate-500 font-normal">
                          {app.email}
                        </span>
                      </div>
                    </Link>
                  </td>
                  <td className="!text-slate-500 !font-light">
                    {statusFilter === "INTERVIEW" && app.interviewDate ? (
                        <div className="flex flex-col">
                            <span className="font-medium text-slate-700">{formatDate(app.interviewDate)}</span>
                            <span className="text-xs text-slate-400">Scheduled</span>
                        </div>
                    ) : (
                        formatDate(app.submittedAt)
                    )}
                  </td>
                  <td>
                    <div className="flex flex-col items-start justify-start">
                      {app.grade !== null ? (
                        <ScoreCircle
                          score={app.grade}
                          size="small"
                          showLabel={false}
                        />
                      ) : (
                        <span className="text-sm text-slate-400">
                          Not scored
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="w-full max-w-md flex flex-col justify-end items-start gap-[0.5rem]">
                    <span className="text-[1rem] font-semibold">
                      {app.gradeLabel}
                    </span>
                    <p className="line-clamp-2 text-sm text-slate-500">
                      {app.remarks}
                    </p>
                    <Link
                      href={
                        jobSlug
                          ? `/recruitment/${jobSlug}/applicants/${app.id}`
                          : `/applicants/${app.email}`
                      }
                      className="text-sm text-blue-500 font-semibold hover:underline justify-self-end"
                    >
                      Read more
                      <ArrowRight className="w-4 h-4 ml-4 inline-block" />
                    </Link>
                  </td>
                  <td>
                    <ApplicationStatusDropdown
                      value={app.status}
                      onChange={() => {}}
                      disabled={true}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Empty State */}
        {currentApplications.length === 0 && (
          <div className="py-12 text-center text-slate-500">
            <p className="text-lg">No applications found</p>
            <p className="text-sm mt-1">
              Try adjusting your filters or search term
            </p>
          </div>
        )}
      </TableContainer>

      {/* Pagination */}
      <div className="flex items-center justify-between pt-4">
        <p className="text-sm text-slate-600">
          {sortedApplications.length > 0 ? startIndex + 1 : 0}-{Math.min(endIndex, sortedApplications.length)} of{" "}
          {sortedApplications.length} items
        </p>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 text-sm text-slate-600">
            Page {currentPage} of {totalPages || 1}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages || totalPages === 0}
            className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
