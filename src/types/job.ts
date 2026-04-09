import type { ApplicationFormGroup } from "@/types/application-form";

export type JobStatus = "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED";
export type ApplicationStatus = "PENDING" | "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED" | "INTERVIEW";

export interface Job {
  id: string;
  title: string;
  slug: string;
  description: string;
  passingScore: number;
  applicationFormSchema?: ApplicationFormGroup[] | null;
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
  description?: string | null;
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
  suffix?: string | null;
  address?: string | null;
  educationalAttainment?: string | null;
  courseDegree?: string | null;
  schoolGraduated?: string | null;
  hearAboutUs?: string | null;
  hearAboutUsDetails?: string | null;
  willingToBeAssignedInButuan: string;
  willingToStartASAP: string;
  whyShouldWeHireYou: string;
  dataPrivacyConsent: boolean;
  applicationFormResponses?: Record<string, unknown> | null;
  resumeUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AIScreeningAnalysis {
  fileName: string;
  analysis: string;
  authenticityScore: number; // 0-100 rating of document authenticity
  authenticityIssues: string[]; // List of specific authenticity concerns
  photoVerification?: {
    documentContainsPhoto: boolean;
    similarityToApplicant?: "MATCH" | "LIKELY_MATCH" | "UNCERTAIN" | "MISMATCH";
    concerns: string[];
    confidence?: number; // 0-100
  };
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

export interface QualificationAnalysis {
  qualification: string;
  rawScore: number;
  evidence: string;
}

export interface AIScreeningResult {
  score: number;
  status: "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED";
  title: string;
  description: string;
  documentAnalysis: AIScreeningAnalysis[];
  criteriaAnalysis: {
    mandatoryCriteria: CriteriaAnalysis[];
    softSkills: SoftSkillAnalysis[];
  };
  qualificationAnalysis?: QualificationAnalysis[];
  redFlagAnalysis: RedFlagAnalysis[]; // NEW: Analysis of red flag traits
  overallAnalysis: string;
  conclusion: string;
  saw?: {
    method: "SAW";
    normalization: string;
    rawScores: Record<string, number>;
    normalizedScores: Record<string, number>;
    weightedScores: Record<string, number>;
    preferenceValue: number;
    thresholds?: {
      passingScore: number;
      waitlistThreshold: number;
    };
  };
}
