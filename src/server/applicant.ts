"use server";

import { db } from "@/db/drizzle";
import {
  jobApplication,
  jobPosting,
  aiAnalysis,
} from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { requireRole } from "@/server/auth/guards";

// Get all unique applicants (grouped by email)
export const getAllUniqueApplicants = async () => {
  await requireRole("ADMIN");

  try {
    // We want to fetch the latest application for each unique email
    // Postgres DISTINCT ON is perfect for this:
    // SELECT DISTINCT ON (email) * FROM job_application ORDER BY email, created_at DESC
    
    // However, Drizzle's query builder support for DISTINCT ON with complex joins can be tricky.
    // Let's use a simpler approach: Fetch all applications, order by date desc, then dedup in JS.
    // Given the expected scale, this is fine. If it grows, we switch to raw SQL.
    
    // Actually, distinctOn is supported in Drizzle query builder now for Postgres
    const applicants = await db.query.jobApplication.findMany({
       orderBy: [desc(jobApplication.createdAt)],
       // We can't easily join and distinct in one go with query builder to get "Latest" + "Aggregate stats".
       // Let's stick to: Fetch all, Group in JS for now to get accurate counts (e.g. "Applied to X jobs")
    });
    
    // Group by email
    const applicantMap = new Map<
      string,
      (typeof applicants)[number] & {
        applicantImage: string | null;
        totalApplications: number;
      }
    >();
    
    for (const app of applicants) {
        if (!applicantMap.has(app.email)) {
            applicantMap.set(app.email, {
              ...app,
              applicantImage: app.image || null,
              totalApplications: 0,
            });
        }
        const existing = applicantMap.get(app.email)!;
        existing.totalApplications += 1;
    }
    
    return { success: true, applicants: Array.from(applicantMap.values()) };

  } catch (error) {
    console.error("Error fetching applicants:", error);
    return { success: false, message: "Failed to fetch applicants" };
  }
};

// Get details for a specific applicant by email
export const getApplicantDetails = async (email: string) => {
  await requireRole("ADMIN");

  try {
    const applications = await db
      .select({
        id: jobApplication.id,
        status: jobApplication.status,
        createdAt: jobApplication.createdAt,
        submittedAt: jobApplication.createdAt, // createdAt is submission time
        jobTitle: jobPosting.title,
        jobSlug: jobPosting.slug,
        grade: aiAnalysis.score,
        analysisText: aiAnalysis.analysis, // Get explicit analysis text
        // Applicant details (from latest app)
        firstName: jobApplication.firstName,
        lastName: jobApplication.lastName,
        middleInitial: jobApplication.middleInitial,
        phone: jobApplication.phone,
        email: jobApplication.email,
        image: jobApplication.image,
      })
      .from(jobApplication)
      .leftJoin(jobPosting, eq(jobApplication.jobPostingId, jobPosting.id))
      .leftJoin(aiAnalysis, eq(jobApplication.id, aiAnalysis.jobApplicationId))
      .where(eq(jobApplication.email, email))
      .orderBy(desc(jobApplication.createdAt));

    if (applications.length === 0) {
      return { success: false, message: "Applicant not found" };
    }

    // Transform applications to match RankingTable expectation
    const formattedApplications = applications.map((app, index) => {
        const score = app.grade ?? null;
        
        let gradeLabel = "Not scored";
        if (score !== null) {
          if (score >= 90) gradeLabel = "Excellent";
          else if (score >= 80) gradeLabel = "Strong Alignment";
          else if (score >= 70) gradeLabel = "Qualified";
          else if (score >= 60) gradeLabel = "Conditional";
          else gradeLabel = "Low Relevance";
        }

        return {
            ...app,
            // Re-map index to "rank" relative to this list (latest = 1?)
            // Or just index + 1
            rank: index + 1,
            gradeLabel,
            remarks: app.analysisText || "No AI analysis available yet",
        };
    });

    // The user profile info comes from the most recent application (first in list due to sort)
    const profile = {
      firstName: applications[0].firstName,
      lastName: applications[0].lastName,
      middleInitial: applications[0].middleInitial,
      email: applications[0].email,
      phone: applications[0].phone,
      image: applications[0].image,
      name: `${applications[0].firstName} ${applications[0].middleInitial ? applications[0].middleInitial + '. ' : ''}${applications[0].lastName}`,
    };

    return { success: true, profile, applications: formattedApplications };
  } catch (error) {
    console.error("Error fetching applicant details:", error);
    return { success: false, message: "Failed to fetch applicant details" };
  }
};
