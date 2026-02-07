"use client";

import { useEffect, useState } from "react";
import { Title } from "@/components/typography/title";
import { useAuth } from "@/hooks/use-auth";
import {
  getActiveJobsForDashboard,
  getInterviewApplicants,
  getRecentApplications,
  getPinnedJobs,
  getDraftJobsForDashboard,
  DashboardJob,
  DraftJob,
  InterviewApplicant,
  RecentApplication,
  PinnedJobItem,
} from "@/server/dashboard";
import { unpinJob } from "@/server/job";
import { JobCard } from "@/components/cards/job-card";
import { InterviewTable as InterviewTableComponent } from "@/components/tables/interview-table";
import { ApplicationTimeline as ApplicationTimelineComponent } from "@/components/tables/application-timeline";
import { LinkButton } from "@/components/buttons/link-button";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  CalendarCheckIcon,
  ClockIcon,
  PinIcon,
  FileEditIcon,
} from "lucide-react";
import {
  TableBody,
  TableContainer,
  TableHeader,
} from "@/components/container/table-container";
import Link from "next/link";

// Local component: Pinned Jobs Table
function PinnedJobsTable({
  pinnedJobs,
  loading,
  onUnpin,
}: {
  pinnedJobs: PinnedJobItem[];
  loading: boolean;
  onUnpin: (jobId: string) => void;
}) {
  if (loading) {
    return (
      <TableContainer className="w-full flex flex-col">
        <TableHeader className="flex items-center gap-2">
          <PinIcon className="w-4 h-4 text-amber-600" />
          <h2 className="text-[1rem] font-semibold">Pinned Jobs</h2>
        </TableHeader>
        <TableBody className="flex flex-row gap-[0.5rem] overflow-x-auto">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-16 w-[200px] shrink-0 bg-slate-100 rounded-xl animate-pulse"
            />
          ))}
        </TableBody>
      </TableContainer>
    );
  }

  if (pinnedJobs.length === 0) {
    return (
      <TableContainer className="w-full flex flex-col">
        <TableHeader className="flex items-center gap-2">
          <PinIcon className="w-4 h-4 text-amber-600" />
          <h2 className="text-[1rem] font-semibold">Pinned Jobs</h2>
        </TableHeader>
        <TableBody className="py-6 text-center">
          <p className="text-sm text-slate-500">No jobs pinned yet</p>
        </TableBody>
      </TableContainer>
    );
  }

  return (
    <TableContainer className="w-full flex flex-col">
      <TableHeader className="flex items-center gap-2">
        <PinIcon className="w-4 h-4 text-amber-600" />
        <h2 className="text-[1rem] font-semibold">Pinned Jobs</h2>
      </TableHeader>
      <TableBody className="flex flex-row gap-[0.5rem] overflow-x-auto">
        {pinnedJobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            variant="pinned"
            onUnpin={onUnpin}
          />
        ))}
      </TableBody>
    </TableContainer>
  );
}

// Local component: Active Jobs Table
function ActiveJobsTable({
  jobs,
  loading,
}: {
  jobs: DashboardJob[];
  loading: boolean;
}) {
  return (
    <TableContainer className="w-full flex flex-col">
      <TableHeader className="w-full flex items-center justify-between">
        <h2 className="text-[1rem] font-semibold flex items-center gap-2">
          Active Jobs
        </h2>
        <LinkButton
          href="/recruitment"
          variant="ghost"
          size="sm"
          rightIcon={<ArrowRightIcon className="w-4 h-4" />}
        >
          View All Jobs
        </LinkButton>
      </TableHeader>
      {loading ? (
        <TableBody className="flex flex-row gap-[0.5rem] overflow-x-auto">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 w-[250px] shrink-0 bg-slate-100 rounded-xl animate-pulse"
            />
          ))}
        </TableBody>
      ) : jobs.length === 0 ? (
        <TableBody className="p-8 text-center flex flex-col gap-[1rem]">
          <BriefcaseIcon className="w-12 h-12 mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500">No active job postings yet.</p>
          <LinkButton
            href="/add-job"
            variant="primary"
            size="sm"
            className="mt-4"
          >
            Post Your First Job
          </LinkButton>
        </TableBody>
      ) : (
        <TableBody className="flex flex-row gap-[0.5rem] overflow-x-auto">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </TableBody>
      )}
    </TableContainer>
  );
}

// Local component: Draft Jobs Table
function DraftJobsTable({
  jobs,
  loading,
}: {
  jobs: DraftJob[];
  loading: boolean;
}) {
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <TableContainer className="w-full flex flex-col">
        <TableHeader className="flex items-center gap-2">
          <FileEditIcon className="w-4 h-4 text-slate-500" />
          <h2 className="text-[1rem] font-semibold">Draft Jobs</h2>
        </TableHeader>
        <TableBody className="flex flex-row gap-[0.5rem] overflow-x-auto">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-24 w-[200px] shrink-0 bg-slate-100 rounded-xl animate-pulse"
            />
          ))}
        </TableBody>
      </TableContainer>
    );
  }

  if (jobs.length === 0) {
    return (
      <TableContainer className="w-full flex flex-col">
        <TableHeader className="flex items-center gap-2">
          <FileEditIcon className="w-4 h-4 text-slate-500" />
          <h2 className="text-[1rem] font-semibold">Draft Jobs</h2>
        </TableHeader>
        <TableBody className="py-6 text-center">
          <p className="text-sm text-slate-500">No draft jobs</p>
        </TableBody>
      </TableContainer>
    );
  }

  return (
    <TableContainer className="w-full flex flex-col">
      <TableHeader className="flex items-center gap-2">
        <FileEditIcon className="w-4 h-4 text-slate-500" />
        <h2 className="text-[1rem] font-semibold">Draft Jobs</h2>
      </TableHeader>
      <TableBody className="flex flex-row gap-[0.5rem] overflow-x-auto">
        {jobs.map((job) => (
          <Link
            key={job.id}
            href={`/recruitment/${job.slug}/details`}
            className="shrink-0 flex flex-col w-[200px] p-4 bg-slate-50 border border-slate-200 border-dashed rounded-xl hover:border-slate-400 hover:bg-white transition-all"
          >
            <h3 className="font-medium text-slate-700 truncate mb-2">
              {job.title}
            </h3>
            <p className="text-xs text-slate-500">
              Updated {formatDate(job.updatedAt)}
            </p>
          </Link>
        ))}
      </TableBody>
    </TableContainer>
  );
}

// Local component: Interview Table
function InterviewTable({
  applicants,
  loading,
}: {
  applicants: InterviewApplicant[];
  loading: boolean;
}) {
  return (
    <TableContainer className="w-full flex flex-col">
      <TableHeader className="flex items-center gap-2">
        <CalendarCheckIcon className="w-4 h-4 text-slate-600" />
        <h2 className="text-[1rem] font-semibold">For Interview</h2>
      </TableHeader>
      <TableBody>
        <InterviewTableComponent applicants={applicants} loading={loading} />
      </TableBody>
    </TableContainer>
  );
}

// Local component: Application Timeline
function ApplicationTimeline({
  applications,
  loading,
}: {
  applications: RecentApplication[];
  loading: boolean;
}) {
  return (
    <TableContainer className="w-full flex flex-col">
      <TableHeader className="flex items-center gap-2">
        <ClockIcon className="w-4 h-4 text-slate-600" />
        <h2 className="text-[1rem] font-semibold">Recent Applications</h2>
      </TableHeader>
      <TableBody className="max-h-[400px] overflow-y-auto !p-0">
        <ApplicationTimelineComponent
          applications={applications}
          loading={loading}
        />
      </TableBody>
    </TableContainer>
  );
}

export default function Home() {
  const { firstName } = useAuth();
  const [jobs, setJobs] = useState<DashboardJob[]>([]);
  const [pinnedJobs, setPinnedJobs] = useState<PinnedJobItem[]>([]);
  const [interviews, setInterviews] = useState<InterviewApplicant[]>([]);
  const [recentApps, setRecentApps] = useState<RecentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [pinnedLoading, setPinnedLoading] = useState(true);
  const [draftJobs, setDraftJobs] = useState<DraftJob[]>([]);
  const [draftLoading, setDraftLoading] = useState(true);
  const [interviewsLoading, setInterviewsLoading] = useState(true);
  const [timelineLoading, setTimelineLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      setPinnedLoading(true);
      setDraftLoading(true);
      setInterviewsLoading(true);
      setTimelineLoading(true);

      const [jobsResult, pinnedResult, draftResult, interviewsResult, recentResult] = await Promise.all([
        getActiveJobsForDashboard(),
        getPinnedJobs(),
        getDraftJobsForDashboard(),
        getInterviewApplicants(),
        getRecentApplications(),
      ]);

      if (jobsResult.success && jobsResult.jobs) {
        setJobs(jobsResult.jobs);
      }
      if (pinnedResult.success && pinnedResult.pinnedJobs) {
        setPinnedJobs(pinnedResult.pinnedJobs);
      }
      if (draftResult.success && draftResult.jobs) {
        setDraftJobs(draftResult.jobs);
      }
      if (interviewsResult.success && interviewsResult.applicants) {
        setInterviews(interviewsResult.applicants);
      }
      if (recentResult.success && recentResult.applications) {
        setRecentApps(recentResult.applications);
      }

      setLoading(false);
      setPinnedLoading(false);
      setDraftLoading(false);
      setInterviewsLoading(false);
      setTimelineLoading(false);
    }
    fetchData();
  }, []);

  const handleUnpin = async (jobId: string) => {
    const result = await unpinJob(jobId);
    if (result.success) {
      setPinnedJobs((prev) => prev.filter((job) => job.jobId !== jobId));
    }
  };

  return (
    <div className="flex flex-col gap-[2rem] items-start">
      <Title
        title={`Welcome, ${firstName}!`}
        subtitle="Here's what's happening with your recruitment."
        textAlign="left"
      />

      <div className="w-full flex flex-col md:flex-row gap-[2rem]">
        {/* Left Column */}
        <div className="w-full md:w-2/3 flex flex-col gap-[2rem]">
          <PinnedJobsTable
            pinnedJobs={pinnedJobs}
            loading={pinnedLoading}
            onUnpin={handleUnpin}
          />
          <ActiveJobsTable jobs={jobs} loading={loading} />
          <DraftJobsTable jobs={draftJobs} loading={draftLoading} />
        </div>

        {/* Right Column - Sidebar */}
        <div className="w-full md:w-1/3 flex flex-col gap-[1rem]">
          <InterviewTable applicants={interviews} loading={interviewsLoading} />
          <ApplicationTimeline
            applications={recentApps}
            loading={timelineLoading}
          />
        </div>
      </div>
    </div>
  );
}

