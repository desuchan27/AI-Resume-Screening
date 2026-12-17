"use client";

import { useState } from "react";
import { TableContainer } from "@/components/ui/table-container";
import { Button } from "@/components/ui/button";
import { ArrowRight, Check, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { ApplicationStatusDropdown } from "@/components/application/application-status-dropdown";
import { ScoreCircle } from "@/components/screening/score-circle";
import { ApplicationStatus } from "@/lib/application-status-config";
import { updateApplicationStatus } from "@/server/actions/applications";
import Link from "next/link";
import { Separator } from "@/components/ui/separator";


type ApplicationRecord = {
  id: string;
  rank: number;
  jobTitle: string | null;
  jobSlug: string | null;
  status: string; 
  grade: number | null;
  gradeLabel: string;
  remarks: string;
  submittedAt: Date;
};

type ApplicantApplicationsTableProps = {
  applications: ApplicationRecord[];
};

type SortOption = "job" | "date" | "grade";

export function ApplicantApplicationsTable({
  applications,
}: ApplicantApplicationsTableProps) {
  const router = useRouter();

  // Track status changes locally
  const [statusChanges, setStatusChanges] = useState<
    Record<string, ApplicationStatus>
  >({});
  const [isSaving, setIsSaving] = useState(false);

  // Sorting state
  const [sortBy, setSortBy] = useState<SortOption>("date");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const hasChanges = Object.keys(statusChanges).length > 0;

  // Handle status change for a specific application
  const handleStatusChange = (
    applicationId: string,
    newStatus: ApplicationStatus
  ) => {
    const originalStatus = applications.find(
      (app) => app.id === applicationId
    )?.status;

    if (originalStatus === newStatus) {
      // Remove from changes if reverting to original
      const newChanges = { ...statusChanges };
      delete newChanges[applicationId];
      setStatusChanges(newChanges);
    } else {
      // Add/update change
      setStatusChanges({
        ...statusChanges,
        [applicationId]: newStatus,
      });
    }
  };

  // Get current status for an application (changed or original)
  const getCurrentStatus = (applicationId: string): ApplicationStatus => {
    return (
      statusChanges[applicationId] ||
      (applications.find((app) => app.id === applicationId)!.status as ApplicationStatus)
    );
  };

  // Save all status changes
  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      // Update all changed statuses
      const results = await Promise.all(
        Object.entries(statusChanges).map(([applicationId, status]) =>
          updateApplicationStatus({ applicationId, status })
        )
      );
      const failed = results.find((result) => !result.ok);
      if (failed && !failed.ok) throw new Error(failed.message);

      // Clear changes and refresh
      setStatusChanges({});
      router.refresh();
    } catch (error) {
      console.error("Failed to save status changes:", error);
      alert("Failed to save changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  // Cancel all changes
  const handleCancelAll = () => {
    setStatusChanges({});
  };

  // Handle column sort
  const handleColumnSort = (column: SortOption) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      // Default directions: date=desc, grade=desc, job=asc
      if (column === "date" || column === "grade") {
          setSortDirection("desc");
      } else {
          setSortDirection("asc");
      }
    }
  };

  // Render sort icon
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

  // Sort applications
  const sortedApplications = [...applications].sort((a, b) => {
    let comparison = 0;

    switch (sortBy) {
        case "job":
            comparison = (a.jobTitle || "").localeCompare(b.jobTitle || "");
            break;
        case "date":
            comparison = new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime();
            break;
        case "grade":
            const gradeA = a.grade ?? -1;
            const gradeB = b.grade ?? -1;
            comparison = gradeA - gradeB;
            break;
        default:
            return 0;
    }

    return sortDirection === "asc" ? comparison : -comparison;
  });

  return (
    <div className="flex flex-col gap-[2rem]">
        <TableContainer>
        <div className="overflow-x-auto">
            <table className="w-full">
            <thead>
                <tr className="border-b border-slate-200 text-left text-[0.875rem] [&>th]:px-[0.875rem] [&>th]:py-[0.875rem]">
                <th 
                    className={`font-medium text-slate-600 cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                         sortBy === "job" ? "text-black font-bold" : ""
                    }`}
                    onClick={() => handleColumnSort("job")}
                >
                    Job Position{renderSortIcon("job")}
                </th>
                <th 
                    className={`font-medium text-slate-600 cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                        sortBy === "date" ? "text-black font-bold" : ""
                    }`}
                    onClick={() => handleColumnSort("date")}
                >
                    Date{renderSortIcon("date")}
                </th>
                <th 
                    className={`font-medium text-slate-600 cursor-pointer hover:bg-slate-50 transition-colors select-none ${
                        sortBy === "grade" ? "text-black font-bold" : ""
                    }`}
                    onClick={() => handleColumnSort("grade")}
                >
                    Grade{renderSortIcon("grade")}
                </th>
                <th className="font-medium text-slate-600">Remarks</th>
                <th className="font-medium text-slate-600">Status</th>
                </tr>
            </thead>
            <tbody>
                {sortedApplications.map((app) => (
                <tr
                    key={app.id}
                    className="border-b border-slate-100 hover:bg-slate-50 transition-colors text-[1rem] text-left font-medium [&>td]:py-[0.875rem] [&>td]:px-[0.875rem] [&>td]:align-top"
                >
                    <td className="w-[20%]">
                    <Link 
                        href={`/recruitment/${app.jobSlug}/applicants/${app.id}`}
                        className="flex flex-col group"
                    >
                        <span className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                            {app.jobTitle || "Unknown Position"}
                        </span>
                    </Link>
                    </td>
                    <td className="text-slate-500 font-normal w-[15%]">
                        {formatDate(app.submittedAt)}
                    </td>
                    <td className="w-[10%]">
                        <div className="flex flex-col items-start justify-start">
                            {app.grade !== null ? (
                                <ScoreCircle
                                score={app.grade}
                                size="small"
                                showLabel={false}
                                />
                            ) : (
                                <span className="text-sm text-slate-400">Not scored</span>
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
                            href={app.jobSlug ? `/recruitment/${app.jobSlug}/applicants/${app.id}` : "#"}
                            className="text-sm text-blue-500 font-semibold hover:underline justify-self-end inline-flex items-center gap-1"
                        >
                            Read more
                            <ArrowRight className="w-4 h-4 ml-1" />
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
                {applications.length === 0 && (
                    <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-500">
                        No applications found.
                        </td>
                    </tr>
                )}
            </tbody>
            </table>
        </div>
        </TableContainer>

        <Separator />

        {/* Global Save/Cancel Buttons */}
        <div className="flex justify-end items-center gap-4">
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
    </div>
  );
}
