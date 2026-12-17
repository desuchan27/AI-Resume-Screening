import "server-only";
import { cache } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { aiAnalysis, emailLogs, jobApplication, jobPosting } from "@/db/schema";
import { requireRole } from "@/server/auth/guards";

export type ApplicantListItem = {
  id: string;
  firstName: string;
  middleInitial: string | null;
  lastName: string;
  email: string;
  phone: string;
  applicantImage: string | null;
  createdAt: Date;
  totalApplications: number;
};

// Grouped in JS rather than with DISTINCT ON, so one query gives both the latest application and the per-applicant counts.
export const listApplicants = cache(async (): Promise<ApplicantListItem[]> => {
  await requireRole("ADMIN");
  const rows = await db
    .select({
      id: jobApplication.id,
      firstName: jobApplication.firstName,
      middleInitial: jobApplication.middleInitial,
      lastName: jobApplication.lastName,
      email: jobApplication.email,
      phone: jobApplication.phone,
      image: jobApplication.image,
      createdAt: jobApplication.createdAt,
    })
    .from(jobApplication)
    .orderBy(desc(jobApplication.createdAt));

  const byEmail = new Map<string, ApplicantListItem>();
  for (const { image, ...row } of rows) {
    const existing = byEmail.get(row.email);
    if (existing) {
      existing.totalApplications += 1;
    } else {
      byEmail.set(row.email, { ...row, applicantImage: image || null, totalApplications: 1 });
    }
  }
  return Array.from(byEmail.values());
});

function gradeLabel(score: number | null): string {
  if (score === null) return "Not scored";
  if (score >= 90) return "Excellent";
  if (score >= 80) return "Strong Alignment";
  if (score >= 70) return "Qualified";
  if (score >= 60) return "Conditional";
  return "Low Relevance";
}

export const getApplicantHistory = cache(async (email: string) => {
  await requireRole("ADMIN");
  const applications = await db
    .select({
      id: jobApplication.id,
      status: jobApplication.status,
      submittedAt: jobApplication.createdAt,
      jobTitle: jobPosting.title,
      jobSlug: jobPosting.slug,
      grade: aiAnalysis.score,
      analysisText: aiAnalysis.analysis,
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

  const [latest] = applications;
  if (!latest) return null;

  return {
    // Profile fields come from the most recent application.
    profile: {
      firstName: latest.firstName,
      lastName: latest.lastName,
      middleInitial: latest.middleInitial,
      email: latest.email,
      phone: latest.phone,
      image: latest.image,
      name: `${latest.firstName} ${latest.middleInitial ? `${latest.middleInitial}. ` : ""}${latest.lastName}`,
    },
    applications: applications.map(({ analysisText, ...application }, index) => ({
      ...application,
      rank: index + 1,
      gradeLabel: gradeLabel(application.grade ?? null),
      remarks: analysisText || "No AI analysis available yet",
    })),
  };
});

export const listEmailsTo = cache(async (recipient: string) => {
  await requireRole("ADMIN");
  return db
    .select({ id: emailLogs.id, subject: emailLogs.subject, message: emailLogs.message, sentAt: emailLogs.sentAt })
    .from(emailLogs)
    .where(eq(emailLogs.recipientEmail, recipient))
    .orderBy(desc(emailLogs.sentAt));
});
