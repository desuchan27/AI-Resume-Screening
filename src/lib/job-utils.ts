import { JobStatus } from "@/types/job";

/**
 * Determine the effective status of a job based on its deadline
 * Rule: If current date > deadline, treat as CLOSED regardless of database status
 */
export const getEffectiveJobStatus = (job: {
  status: JobStatus;
  deadline?: Date | null;
}): JobStatus => {
  if (job.deadline && new Date(job.deadline) < new Date()) {
    return "CLOSED";
  }
  return job.status;
};

/**
 * Job filter tabs for list views
 * Aligned with JOB_STATUS_OPTIONS for consistency
 */
export const JOB_FILTER_TABS = [
  { label: "All", value: "All", color: "" },
  { label: "Draft", value: "DRAFT", color: "bg-orange-500" },
  { label: "Open", value: "ACTIVE", color: "bg-green-500" },
  { label: "Closed", value: "CLOSED", color: "bg-slate-500" },
  { label: "Archived", value: "ARCHIVED", color: "bg-purple-500" },
] as const;

/**
 * Job status options for dropdowns/forms
 */
export const JOB_STATUS_OPTIONS = [
  { label: "Draft", value: "DRAFT" },
  { label: "Open", value: "ACTIVE" },
  { label: "Closed", value: "CLOSED" },
  { label: "Archived", value: "ARCHIVED" },
] as const;

/**
 * Job sorting options for list views
 */
export const JOB_SORT_OPTIONS = [
  { label: "Latest", value: "latest" },
  { label: "Applicants", value: "applicants" },
  { label: "Job Title", value: "title" },
] as const;

export type JobSortOption = typeof JOB_SORT_OPTIONS[number]["value"];

