export type JobStatus = "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED";
export type ApplicationStatus = "PENDING" | "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED" | "INTERVIEW";

export interface Job {
  id: string;
  title: string;
  slug: string;
  description: string;
  status: JobStatus;
  deadline?: Date | null;
  createdBy?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobQualification {
  id: string;
  jobPostingId: string;
  qualification: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MandatoryCriteria {
  id: string;
  jobPostingId: string;
  criteria: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SoftSkill {
  id: string;
  jobPostingId: string;
  skill: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobRequirement {
  id: string;
  jobPostingId: string;
  name: string;
  isMandatory?: boolean | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Application {
  id: string;
  jobPostingId: string;
  status: ApplicationStatus;
  firstName: string;
  middleInitial?: string | null;
  lastName: string;
  email: string;
  phone: string;
  willingToBeAssignedInButuan: string;
  willingToStartASAP: string;
  whyShouldWeHireYou: string;
  dataPrivacyConsent: boolean;
  resumeUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AIScreeningAnalysis {
  fileName: string;
  analysis: string;
  authenticityScore: number; // 0-100 rating of document authenticity
  authenticityIssues: string[]; // List of specific authenticity concerns
}

export interface CriteriaAnalysis { // Fixing typo from original request if any, but using standard naming
  criteria: string;
  matched: boolean;
  evidence: string;
  confidence?: number;
}

export interface SoftSkillAnalysis {
  skill: string;
  score: number;
  evidence: string;
}

export interface RedFlagAnalysis {
  trait: string;
  detected: boolean;
  evidence: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
}

export interface AIScreeningResult {
  intro: string;
  score: number;
  title: string;
  status: "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED";
  description: string;
  documentAnalysis: AIScreeningAnalysis[];
  criteriaAnalysis: {
    mandatoryCriteria: CriteriaAnalysis[];
    softSkills: SoftSkillAnalysis[];
  };
  redFlagAnalysis: RedFlagAnalysis[]; // NEW: Analysis of red flag traits
  overallAnalysis: string;
  conclusion: string;
}
