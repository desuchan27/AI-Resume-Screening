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
} from "lucide-react";
import { TableContainer } from "@/components/container/table-container";
import { Input } from "@/components/forms/input";
import { Button } from "@/components/buttons/button";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import Link from "next/link";
import { useRouter } from "next/navigation";

// Application status options based on applicationStatusEnum
const APPLICATION_STATUS_OPTIONS = [
  { label: "All", value: "All" },
  { label: "Pending", value: "PENDING" },
  { label: "Qualified", value: "QUALIFIED" },
  { label: "Unqualified", value: "UNQUALIFIED" },
  { label: "Waitlisted", value: "WAITLISTED" },
  { label: "Interview", value: "INTERVIEW" },
];

type ApplicationStatus =
  | "PENDING"
  | "QUALIFIED"
  | "UNQUALIFIED"
  | "WAITLISTED"
  | "INTERVIEW";

type Application = {
  id: string;
  rank: number;
  name: string;
  email: string;
  image?: string | null; // Optional applicant image
  grade: number | null; // AI score (null for now since no AI integration)
  gradeLabel: string; // e.g., "Excellent", "Qualified", etc.
  remarks: string;
  status: ApplicationStatus;
  submittedAt: Date;
};

type RankingTableProps = {
  applications: Application[];
  jobSlug: string;
  onStatusChange?: (
    applicationId: string,
    newStatus: ApplicationStatus
  ) => Promise<void>;
};

type SortOption = "ranking" | "name" | "submission";

export function RankingTable({
  applications,
  jobSlug,
  onStatusChange,
}: RankingTableProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortOption>("ranking");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const itemsPerPage = 10;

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
        comparison =
          new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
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
      <div className="flex flex-row gap-[0.5rem]">
        <FilterDropdown
          options={APPLICATION_STATUS_OPTIONS}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value);
            setCurrentPage(1);
          }}
        />
        <Input
          type="text"
          placeholder="Search by name/email"
          leftIcon={<SearchIcon className="w-4 h-4" />}
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1);
          }}
          className="flex-1"
        />
      </div>
      <TableContainer>
        {/* Filter and Search Bar */}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:font-medium [&>th]:text-slate-600 [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                <th
                  className="w-24 cursor-pointer hover:bg-slate-50 transition-colors select-none"
                  onClick={() => handleColumnSort("ranking")}
                >
                  Rank{renderSortIcon("ranking")}
                </th>
                <th
                  className="cursor-pointer hover:bg-slate-50 transition-colors select-none"
                  onClick={() => handleColumnSort("name")}
                >
                  Name{renderSortIcon("name")}
                </th>
                <th
                  className="cursor-pointer hover:bg-slate-50 transition-colors select-none"
                  onClick={() => handleColumnSort("submission")}
                >
                  Date{renderSortIcon("submission")}
                </th>
                <th>Grade</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {currentApplications.map((app) => (
                <tr
                  key={app.id}
                  onClick={() =>
                    router.push(`/recruitment/${jobSlug}/applicants/${app.id}`)
                  }
                  className="border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem] [&>td]:align-top cursor-pointer"
                >
                  <td className="font-bold text-slate-700">{app.rank}</td>
                  <td>
                    <div className="flex items-start justify-start gap-3">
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
                      {/* Name, Email, and Date */}
                      <div className="flex flex-col items-start justify-start">
                        <span className="font-semibold text-black">
                          {app.name}
                        </span>
                        <span className="text-sm text-slate-500 font-normal">
                          {app.email}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="!text-slate-500 !font-light">
                    {formatDate(app.submittedAt)}
                  </td>
                  <td>
                    <div className="flex flex-col items-start justify-start">
                      {app.grade !== null ? (
                        <>
                          <div className="flex items-start justify-start gap-2">
                            <div className="w-12 h-12 rounded-full border-4 border-green-500 flex items-center justify-center">
                              <span className="text-sm font-bold">
                                {app.grade}
                              </span>
                            </div>
                          </div>
                        </>
                      ) : (
                        <span className="text-sm text-slate-400">
                          Not scored
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="max-w-md">
                    <span className="text-[1rem] font-semibold">
                      {app.gradeLabel}
                    </span>
                    <p className="mt-[0.5rem] line-clamp-2 text-slate-500">
                      {app.remarks}
                    </p>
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
        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <p className="text-sm text-slate-600">
              {startIndex + 1}-{Math.min(endIndex, sortedApplications.length)}{" "}
              of {sortedApplications.length} items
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
