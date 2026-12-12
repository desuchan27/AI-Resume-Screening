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

export const getAllUniqueApplicants = async () => {
  await requireRole("ADMIN");

  try {
    // Grouped in JS rather than with DISTINCT ON, so one query gives both the latest application and the per-applicant counts.
    const applicants = await db.query.jobApplication.findMany({
       orderBy: [desc(jobApplication.createdAt)],
    });
    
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
            rank: index + 1,
            gradeLabel,
            remarks: app.analysisText || "No AI analysis available yet",
        };
    });

    // Profile fields come from the most recent application.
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
