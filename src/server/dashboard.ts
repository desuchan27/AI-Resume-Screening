"use server";

import { db } from "@/db/drizzle";
import { jobPosting, jobApplication, pinnedJob, interviews } from "@/db/schema";
import { eq, and, isNull, gte, desc } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export type DashboardJob = {
  id: string;
  title: string;
  slug: string;
  applicationCount: number;
  todayApplicants: number;
  latestApplicationDate: Date | null;
  deadline: Date | null;
};

export async function getActiveJobsForDashboard(): Promise<{
  success: boolean;
  jobs?: DashboardJob[];
  message?: string;
}> {
  try {
    // Get start of today for "today's applicants" count
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get all active job postings with their applications
    const jobs = await db.query.jobPosting.findMany({
      where: eq(jobPosting.status, "ACTIVE"),
      with: {
        applications: {
          where: isNull(jobApplication.batchId), // Only current (non-archived) applications
          columns: {
            id: true,
            createdAt: true,
          },
        },
      },
      columns: {
        id: true,
        title: true,
        slug: true,
        deadline: true,
      },
    });

    // Transform and calculate counts
    const dashboardJobs: DashboardJob[] = jobs.map((job) => {
      const applications = job.applications || [];
      const todayApplicants = applications.filter(
        (app) => new Date(app.createdAt) >= today
      ).length;

      // Find latest application date
      const latestApplicationDate =
        applications.length > 0
          ? applications.reduce((latest, app) => {
              const appDate = new Date(app.createdAt);
              return appDate > latest ? appDate : latest;
            }, new Date(0))
          : null;

      return {
        id: job.id,
        title: job.title,
        slug: job.slug,
        applicationCount: applications.length,
        todayApplicants,
        latestApplicationDate:
          latestApplicationDate?.getTime() === new Date(0).getTime()
            ? null
            : latestApplicationDate,
        deadline: job.deadline,
      };
    });

    // Sort by latest application date (most recent first), then by title
    dashboardJobs.sort((a, b) => {
      if (a.latestApplicationDate && b.latestApplicationDate) {
        return b.latestApplicationDate.getTime() - a.latestApplicationDate.getTime();
      }
      if (a.latestApplicationDate) return -1;
      if (b.latestApplicationDate) return 1;
      return a.title.localeCompare(b.title);
    });

    return { success: true, jobs: dashboardJobs };
  } catch (error) {
    console.error("Error fetching dashboard jobs:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch dashboard data.",
    };
  }
}

export type DraftJob = {
  id: string;
  title: string;
  slug: string;
  updatedAt: Date;
  createdAt: Date;
};

export async function getDraftJobsForDashboard(): Promise<{
  success: boolean;
  jobs?: DraftJob[];
  message?: string;
}> {
  try {
    const jobs = await db.query.jobPosting.findMany({
      where: eq(jobPosting.status, "DRAFT"),
      columns: {
        id: true,
        title: true,
        slug: true,
        updatedAt: true,
        createdAt: true,
      },
      orderBy: [desc(jobPosting.updatedAt)],
    });

    const draftJobs: DraftJob[] = jobs.map((job) => ({
      id: job.id,
      title: job.title,
      slug: job.slug,
      updatedAt: job.updatedAt,
      createdAt: job.createdAt,
    }));

    return { success: true, jobs: draftJobs };
  } catch (error) {
    console.error("Error fetching draft jobs:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch draft jobs.",
    };
  }
}

// Interview Applicants for Dashboard
export type InterviewApplicant = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  applicantImage: string | null;
  jobTitle: string;
  jobSlug: string;
  updatedAt: Date;
  interviewDate: Date | null;
  interviewId: string | null;
  location: string | null;
  notes: string | null;
};

export async function getInterviewApplicants(): Promise<{
  success: boolean;
  applicants?: InterviewApplicant[];
  message?: string;
}> {
  try {
    // Get applications with INTERVIEW status from active jobs (no batchId)
    const applications = await db.query.jobApplication.findMany({
      where: and(
        eq(jobApplication.status, "INTERVIEW"),
        isNull(jobApplication.batchId)
      ),
      with: {
        posting: {
          columns: {
            title: true,
            slug: true,
          },
        },
        interviews: {
          orderBy: [desc(interviews.date)],
          limit: 1,
        },
      },
      columns: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        applicantImage: true,
        updatedAt: true,
      },
      orderBy: [desc(jobApplication.updatedAt)],
      limit: 50, // Increase limit to allow sorting by date in memory (most relevant first)
    });

    const interviewApplicants: InterviewApplicant[] = applications
      .filter((app) => app.posting) // Only include if job still exists
      .map((app) => {
        const interview = app.interviews.length > 0 ? app.interviews[0] : null;
        return {
          id: app.id,
          firstName: app.firstName,
          lastName: app.lastName,
          email: app.email,
          applicantImage: app.applicantImage,
          jobTitle: app.posting!.title,
          jobSlug: app.posting!.slug,
          updatedAt: app.updatedAt,
          interviewDate: interview ? new Date(interview.date) : null,
          interviewId: interview ? interview.id : null,
          location: interview ? interview.location : null,
          notes: interview ? interview.notes : null,
        };
      })
      .sort((a, b) => {
        // Sort explicitly by date:
        // 1. If both have dates, earlier date comes first (ascending).
        // 2. If one has date and other doesn't, one with date comes first.
        // 3. If neither has date, fallback to updatedAt (newest first).
        
        if (a.interviewDate && b.interviewDate) {
          return a.interviewDate.getTime() - b.interviewDate.getTime();
        }
        if (a.interviewDate) return -1;
        if (b.interviewDate) return 1;
        
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      })
      .slice(0, 10); // Return top 10 soonest

    return { success: true, applicants: interviewApplicants };
  } catch (error) {
    console.error("Error fetching interview applicants:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch interview applicants.",
    };
  }
}

// Recent Applications for Timeline
export type RecentApplication = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  applicantImage: string | null;
  jobTitle: string;
  jobSlug: string;
  createdAt: Date;
};

export async function getRecentApplications(): Promise<{
  success: boolean;
  applications?: RecentApplication[];
  message?: string;
}> {
  try {
    // Get recent applications from active jobs (no batchId)
    const applications = await db.query.jobApplication.findMany({
      where: isNull(jobApplication.batchId),
      with: {
        posting: {
          columns: {
            title: true,
            slug: true,
            status: true,
          },
        },
      },
      columns: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        applicantImage: true,
        createdAt: true,
      },
      orderBy: [desc(jobApplication.createdAt)],
      limit: 20, // Limit for dashboard timeline
    });

    const recentApps: RecentApplication[] = applications
      .filter((app) => app.posting && app.posting.status === "ACTIVE") // Only active jobs
      .map((app) => ({
        id: app.id,
        firstName: app.firstName,
        lastName: app.lastName,
        email: app.email,
        applicantImage: app.applicantImage,
        jobTitle: app.posting!.title,
        jobSlug: app.posting!.slug,
        createdAt: app.createdAt,
      }));

    return { success: true, applications: recentApps };
  } catch (error) {
    console.error("Error fetching recent applications:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch recent applications.",
    };
  }
}

// ========== PINNED JOBS ==========

export type PinnedJobItem = {
  id: string;
  jobId: string;
  title: string;
  slug: string;
  applicationCount: number;
  pinnedAt: Date;
};

export async function getPinnedJobs(): Promise<{
  success: boolean;
  pinnedJobs?: PinnedJobItem[];
  message?: string;
}> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return { success: false, message: "Unauthorized" };
    }

    const pinned = await db.query.pinnedJob.findMany({
      where: eq(pinnedJob.userId, session.user.id),
      with: {
        posting: {
          columns: {
            id: true,
            title: true,
            slug: true,
          },
          with: {
            applications: {
              where: isNull(jobApplication.batchId),
              columns: { id: true },
            },
          },
        },
      },
      orderBy: [desc(pinnedJob.pinnedAt)],
    });

    const pinnedJobs: PinnedJobItem[] = pinned
      .filter((p) => p.posting) // Only include if job still exists
      .map((p) => ({
        id: p.id,
        jobId: p.posting!.id,
        title: p.posting!.title,
        slug: p.posting!.slug,
        applicationCount: p.posting!.applications?.length || 0,
        pinnedAt: p.pinnedAt,
      }));

    return { success: true, pinnedJobs };
  } catch (error) {
    console.error("Error fetching pinned jobs:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to fetch pinned jobs.",
    };
  }
}
