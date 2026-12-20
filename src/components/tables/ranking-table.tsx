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
  Check,
  ArrowRight,
  Mail,
} from "lucide-react";
import { TableContainer } from "@/components/ui/table-container";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApplicationStatusDropdown } from "@/components/application/application-status-dropdown";
import { type ApplicationStatus } from "@/lib/application-status-config";
import { updateApplicationStatus } from "@/server/actions/applications";
import { ScoreCircle } from "@/components/screening/score-circle";
import { BatchEmailModal } from "@/components/modals/batch-email-modal";
import { InterviewScheduleModal } from "@/components/modals/interview-schedule-modal";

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
  image?: string | null; // Optional applicant image
  grade: number | null; // AI score (null for now since no AI integration)
  gradeLabel: string; // e.g., "Excellent", "Qualified", etc.
  remarks: string;
  status: ApplicationStatus;
  submittedAt: Date;
  interviewDate?: Date;
};

type RankingTableProps = {
  applications: Application[];
  jobSlug: string;
  jobTitle?: string;
  onStatusChange?: (
    applicationId: string,
    newStatus: ApplicationStatus
  ) => Promise<void>;
};

type SortOption = "ranking" | "name" | "submission";

export function RankingTable({
  applications,
  jobSlug,
  jobTitle,
}: RankingTableProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortOption>("ranking");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [itemsPerPageInput, setItemsPerPageInput] = useState("20");

  // Selection & Batch Email State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBatchEmailOpen, setIsBatchEmailOpen] = useState(false);

  const [statusChanges, setStatusChanges] = useState<
    Record<string, ApplicationStatus>
  >({});
  const [isSaving, setIsSaving] = useState(false);
  const [interviewModalState, setInterviewModalState] = useState<{
    isOpen: boolean;
    applicationId: string | null;
  }>({
    isOpen: false,
    applicationId: null,
  });

  const hasChanges = Object.keys(statusChanges).length > 0;

  const handleStatusChange = (
    applicationId: string,
    newStatus: ApplicationStatus
  ) => {
    const originalStatus = applications.find(
      (app) => app.id === applicationId
    )?.status;

    if (newStatus === "INTERVIEW") {
      setInterviewModalState({
        isOpen: true,
        applicationId,
      });
      return;
    }

    if (originalStatus === newStatus) {
      const newChanges = { ...statusChanges };
      delete newChanges[applicationId];
      setStatusChanges(newChanges);
    } else {
      setStatusChanges({
        ...statusChanges,
        [applicationId]: newStatus,
      });
    }
  };

  const handleInterviewScheduled = (status: ApplicationStatus) => {
    if (interviewModalState.applicationId) {
      // Logic for after modal success:
      // The modal creates the interview AND updates status on server?
      // Yes, createInterview updates status to INTERVIEW.
      // But here we are in a "draft" mode until "Save Changes" is clicked?
      // Actually, createInterview action is instant.
      // So we should probably refresh data.
      router.refresh(); 
      // And we might want to update local state to reflect INTERVIEW status if router refresh is slow?
      setStatusChanges({
        ...statusChanges,
        [interviewModalState.applicationId]: status,
      });
    }
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const results = await Promise.all(
        Object.entries(statusChanges).map(([applicationId, status]) =>
          updateApplicationStatus({ applicationId, status })
        )
      );
      const failed = results.find((result) => !result.ok);
      if (failed && !failed.ok) throw new Error(failed.message);

      setStatusChanges({});
      router.refresh();
    } catch (error) {
      console.error("Failed to save status changes:", error);
      alert("Failed to save changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelAll = () => {
    setStatusChanges({});
  };

  const getCurrentStatus = (applicationId: string): ApplicationStatus => {
    return (
      statusChanges[applicationId] ||
      applications.find((app) => app.id === applicationId)!.status
    );
  };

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

        const dateA = statusFilter === "INTERVIEW" && a.interviewDate ? new Date(a.interviewDate).getTime() : new Date(a.submittedAt).getTime();
        const dateB = statusFilter === "INTERVIEW" && b.interviewDate ? new Date(b.interviewDate).getTime() : new Date(b.submittedAt).getTime();
        comparison = dateB - dateA;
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

  // Selection Logic
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      // Select all visible on current page
      const newSelected = new Set(selectedIds);
      currentApplications.forEach(app => newSelected.add(app.id));
      setSelectedIds(newSelected);
    } else {
      // Deselect all visible on current page
      const newSelected = new Set(selectedIds);
      currentApplications.forEach(app => newSelected.delete(app.id));
      setSelectedIds(newSelected);
    }
  };

  const handleSelectRow = (id: string, checked: boolean) => {
      const newSelected = new Set(selectedIds);
      if (checked) {
          newSelected.add(id);
      } else {
          newSelected.delete(id);
      }
      setSelectedIds(newSelected);
  };
  
  const isAllSelected = currentApplications.length > 0 && currentApplications.every(app => selectedIds.has(app.id));
  const isSomeSelected = currentApplications.some(app => selectedIds.has(app.id)) && !isAllSelected;

  const selectedApplicantsData = applications.filter(app => selectedIds.has(app.id)).map(app => ({
      id: app.id,
      name: app.name,
      email: app.email,
      status: getCurrentStatus(app.id), // Use *current* status including unsaved checks if any, though likely user saves first
      image: app.image, // Include image field for profile pictures
  }));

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
            
            <div className="h-[42px] flex items-end">
                <Button 
                    variant="accent" 
                    onClick={() => setIsBatchEmailOpen(true)}
                    disabled={selectedIds.size === 0}
                    leftIcon={<Mail className="w-4 h-4" />}
                >
                    Email {selectedIds.size > 0 ? `(${selectedIds.size})` : ''}
                </Button>
            </div>
        </div>
      </div>
      <TableContainer>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                <th className="w-10">
                    <div className="flex items-center justify-center">
                        <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            checked={isAllSelected}
                            ref={input => {
                                if (input) input.indeterminate = isSomeSelected;
                            }}
                            onChange={(e) => handleSelectAll(e.target.checked)}
                        />
                    </div>
                </th>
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
                  className={`border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem] [&>td]:align-top ${
                      selectedIds.has(app.id) ? "bg-blue-50/30" : ""
                  }`}
                >
                  <td className="w-10 align-middle">
                    <div className="flex items-center justify-center h-full pt-3">
                         <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            checked={selectedIds.has(app.id)}
                            onChange={(e) => handleSelectRow(app.id, e.target.checked)}
                        />
                    </div>
                  </td>
                  <td className="font-bold text-slate-700">{app.rank}</td>
                  <td>
                    <Link
                      href={`/recruitment/${jobSlug}/applicants/${app.id}`}
                      className="flex items-start justify-start gap-3 hover:opacity-80 transition-opacity group"
                    >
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
                      href={`/recruitment/${jobSlug}/applicants/${app.id}`}
                      className="text-sm text-blue-500 font-semibold hover:underline justify-self-end"
                    >
                      Read more
                      <ArrowRight className="w-4 h-4 ml-4 inline-block" />
                    </Link>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <ApplicationStatusDropdown
                      value={getCurrentStatus(app.id)}
                      onChange={(newStatus) =>
                        handleStatusChange(app.id, newStatus)
                      }
                      disabled={isSaving}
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
            <p className="text-sm mt-1">
              Try adjusting your filters or search term
            </p>
          </div>
        )}
      </TableContainer>

      <div className="flex items-center justify-between pt-4">
        <p className="text-sm text-slate-600">
          {startIndex + 1}-{Math.min(endIndex, sortedApplications.length)} of{" "}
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

          {(() => {
            const maxVisible = 5;
            const pages = [];

            if (totalPages <= maxVisible) {
              for (let i = 1; i <= totalPages; i++) {
                pages.push(i);
              }
            } else {
              pages.push(1);

              if (currentPage > 3) {
                pages.push("...");
              }

              const start = Math.max(2, currentPage - 1);
              const end = Math.min(totalPages - 1, currentPage + 1);

              for (let i = start; i <= end; i++) {
                if (!pages.includes(i)) {
                  pages.push(i);
                }
              }

              if (currentPage < totalPages - 2) {
                pages.push("...");
              }

              if (!pages.includes(totalPages)) {
                pages.push(totalPages);
              }
            }

            return pages.map((page, index) => {
              if (page === "...") {
                return (
                  <span
                    key={`ellipsis-${index}`}
                    className="px-2 text-slate-400"
                  >
                    ...
                  </span>
                );
              }

              const pageNum = page as number;
              const isActive = currentPage === pageNum;

              return (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-black text-white"
                      : "border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {pageNum}
                </button>
              );
            });
          })()}

          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex justify-end items-center gap-4 border-t border-slate-200 pt-[1.5rem]">
        {hasChanges && (
          <span className="text-sm text-slate-600">
            {Object.keys(statusChanges).length} unsaved change
            {Object.keys(statusChanges).length > 1 ? "s" : ""}
          </span>
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outlined"
            onClick={handleCancelAll}
            disabled={!hasChanges || isSaving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="accent"
            onClick={handleSaveAll}
            disabled={!hasChanges || isSaving}
            isLoading={isSaving}
            rightIcon={!isSaving && <Check className="w-5 h-5" />}
          >
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>
      
      {isBatchEmailOpen && (
        <BatchEmailModal
          onClose={() => setIsBatchEmailOpen(false)}
          selectedApplicants={selectedApplicantsData}
          jobTitle={jobTitle}
        />
      )}
      
      <InterviewScheduleModal
        isOpen={interviewModalState.isOpen}
        onClose={() => setInterviewModalState({ ...interviewModalState, isOpen: false })}
        applicationId={interviewModalState.applicationId || ""}
        onSuccess={handleInterviewScheduled}
      />
    </div>
  );
}
