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
import { type ApplicationStatus } from "@/lib/application-status-config";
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

export function HistoryRankingTable({ applications, jobSlug }: HistoryRankingTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortOption>("ranking");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [itemsPerPageInput, setItemsPerPageInput] = useState("20");

  const handleColumnSort = (column: SortOption) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDirection(column === "name" ? "asc" : column === "ranking" ? "asc" : "desc");
    }
  };

  const renderSortIcon = (column: SortOption) => {
    if (sortBy !== column) {
      return <ArrowUpDown className="ml-1 inline-block h-4 w-4 opacity-40" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="ml-1 inline-block h-4 w-4" />
    ) : (
      <ArrowDown className="ml-1 inline-block h-4 w-4" />
    );
  };

  const filteredApplications = applications.filter((app) => {
    if (
      searchTerm &&
      !app.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !app.email.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return false;
    }

    if (statusFilter !== "All" && app.status !== statusFilter) {
      return false;
    }

    return true;
  });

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
        const dateA =
          statusFilter === "INTERVIEW" && a.interviewDate ? a.interviewDate : a.submittedAt;
        const dateB =
          statusFilter === "INTERVIEW" && b.interviewDate ? b.interviewDate : b.submittedAt;
        comparison = new Date(dateB).getTime() - new Date(dateA).getTime();
        break;
      default:
        return 0;
    }

    return sortDirection === "asc" ? comparison : -comparison;
  });

  const totalPages = Math.ceil(sortedApplications.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentApplications = sortedApplications.slice(startIndex, endIndex);

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="flex flex-col gap-[1.5rem]">
      <div className="flex flex-row flex-wrap items-end gap-[0.5rem]">
        <div className="flex flex-col gap-2">
          <label className="text-[0.875rem] font-medium text-slate-600">Status:</label>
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
          leftIcon={<SearchIcon className="h-4 w-4" />}
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1);
          }}
          className="min-w-[200px] flex-1"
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
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                <th
                  className={`w-24 cursor-pointer transition-colors select-none hover:bg-slate-50 ${
                    sortBy === "ranking"
                      ? "bg-slate-50 font-bold text-black"
                      : "font-medium text-slate-600"
                  }`}
                  onClick={() => handleColumnSort("ranking")}
                >
                  Rank{renderSortIcon("ranking")}
                </th>
                <th
                  className={`cursor-pointer transition-colors select-none hover:bg-slate-50 ${
                    sortBy === "name" ? "font-bold text-black" : "font-medium text-slate-600"
                  }`}
                  onClick={() => handleColumnSort("name")}
                >
                  Name{renderSortIcon("name")}
                </th>
                <th
                  className={`cursor-pointer transition-colors select-none hover:bg-slate-50 ${
                    sortBy === "submission" ? "font-bold text-black" : "font-medium text-slate-600"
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
                  className="border-b border-slate-100 text-left text-[1rem] font-medium transition-colors hover:bg-slate-50 [&>td]:px-[0.875rem] [&>td]:py-[0.875rem] [&>td]:align-top"
                >
                  <td className="font-bold text-slate-700">{app.rank}</td>
                  <td>
                    <Link
                      href={
                        jobSlug
                          ? `/recruitment/${jobSlug}/applicants/${app.id}`
                          : `/applicants/${app.email}`
                      }
                      className="group flex items-start justify-start gap-3 transition-opacity hover:opacity-80"
                    >
                      <div className="flex-shrink-0">
                        {app.image ? (
                          <img
                            src={app.image}
                            alt={app.name}
                            className="h-12 w-12 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200">
                            <User className="h-6 w-6 text-slate-500" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-start justify-start">
                        <span className="font-semibold text-black transition-colors group-hover:text-blue-600">
                          {app.name}
                        </span>
                        <span className="text-sm font-normal text-slate-500">{app.email}</span>
                      </div>
                    </Link>
                  </td>
                  <td className="!font-light !text-slate-500">
                    {statusFilter === "INTERVIEW" && app.interviewDate ? (
                      <div className="flex flex-col">
                        <span className="font-medium text-slate-700">
                          {formatDate(app.interviewDate)}
                        </span>
                        <span className="text-xs text-slate-400">Scheduled</span>
                      </div>
                    ) : (
                      formatDate(app.submittedAt)
                    )}
                  </td>
                  <td>
                    <div className="flex flex-col items-start justify-start">
                      {app.grade !== null ? (
                        <ScoreCircle score={app.grade} size="small" showLabel={false} />
                      ) : (
                        <span className="text-sm text-slate-400">Not scored</span>
                      )}
                    </div>
                  </td>
                  <td className="flex w-full max-w-md flex-col items-start justify-end gap-[0.5rem]">
                    <span className="text-[1rem] font-semibold">{app.gradeLabel}</span>
                    <p className="line-clamp-2 text-sm text-slate-500">{app.remarks}</p>
                    <Link
                      href={
                        jobSlug
                          ? `/recruitment/${jobSlug}/applicants/${app.id}`
                          : `/applicants/${app.email}`
                      }
                      className="justify-self-end text-sm font-semibold text-blue-500 hover:underline"
                    >
                      Read more
                      <ArrowRight className="ml-4 inline-block h-4 w-4" />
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
        {currentApplications.length === 0 && (
          <div className="py-12 text-center text-slate-500">
            <p className="text-lg">No applications found</p>
            <p className="mt-1 text-sm">Try adjusting your filters or search term</p>
          </div>
        )}
      </TableContainer>

      <div className="flex items-center justify-between pt-4">
        <p className="text-sm text-slate-600">
          {sortedApplications.length > 0 ? startIndex + 1 : 0}-
          {Math.min(endIndex, sortedApplications.length)} of {sortedApplications.length} items
        </p>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-2 text-sm text-slate-600">
            Page {currentPage} of {totalPages || 1}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages || totalPages === 0}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
