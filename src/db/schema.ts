import { relations } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  jsonb,
  real,
} from "drizzle-orm/pg-core";

// --- ENUMS ---
export const userRoleEnum = pgEnum("user_role", ["ADMIN", "SUPERADMIN"]);
export const jobStatusEnum = pgEnum("job_status", ["DRAFT", "ACTIVE", "CLOSED", "ARCHIVED"]);
export const applicationStatusEnum = pgEnum("application_status", [
  "PENDING", 
  "QUALIFIED", 
  "UNQUALIFIED", 
  "WAITLISTED", 
  "INTERVIEW", 
]);

// --- AUTH TABLES ---
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  firstName: text("firstName").notNull(),
  middleInitial: text("middle_initial"),
  lastName: text("last_name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  role: userRoleEnum("role").default("ADMIN").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").$onUpdate(() => new Date()).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").$onUpdate(() => new Date()).notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// --- JOB MANAGEMENT TABLES ---

// MERGED: This now represents both the Position Details AND the Active Opening status
export const jobPosting = pgTable("job_posting", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(), // URL-friendly version of title
  description: text("description").notNull(), 
  
  status: jobStatusEnum("status").default("DRAFT").notNull(),
  deadline: timestamp("deadline"),  

  createdBy: text("created_by").references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// QUALIFICATIONS: The bullet points for human-readable job qualifications
export const jobQualifications = pgTable("job_qualifications", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  qualification: text("qualification").notNull(), // e.g., "Graduate of Bachelor of Science in Medical Technology"
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// MANDATORY CRITERIA: AI screening mandatory tags
export const mandatoryCriteria = pgTable("mandatory_criteria", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  criteria: text("criteria").notNull(), // e.g., "[Education] B.S. Medical Technology"
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// SOFT SKILLS: AI screening soft skill tags
export const softSkills = pgTable("soft_skills", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  skill: text("skill").notNull(), // e.g., "[Skill] Computer Literate"
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// REQUIREMENTS: The specific DOCUMENTS they must upload
export const jobRequirement = pgTable("job_requirement", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  name: text("name").notNull(), // e.g. "Application Letter", "Resume", "Diploma"
  isMandatory: boolean("is_mandatory").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// --- APPLICATION TABLES ---

export const jobApplication = pgTable("job_application", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  status: applicationStatusEnum("status").default("PENDING").notNull(),
  
  // Basic Info
  firstName: text("first_name").notNull(),
  middleInitial: text("middle_initial"),
  lastName: text("last_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(), 

  // Based on "Applicant Step 4: One Last Step"
  willingToBeAssignedInButuan: text("willing_to_be_assigned_in_butuan").notNull(), // "Yes", "No", "Nasipit", or custom
  willingToStartASAP: text("willing_to_start_asap").notNull(), // "Yes", "No", or custom
  whyShouldWeHireYou: text("why_should_we_hire_you").notNull(), // The textarea content
  
  // Consent
  dataPrivacyConsent: boolean("data_privacy_consent").default(false).notNull(),

  resumeUrl: text("resume_url").notNull(), 
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export const applicationAttachment = pgTable("application_attachment", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id").notNull().references(() => jobApplication.id, { onDelete: "cascade" }),
  jobRequirementId: text("job_requirement_id").references(() => jobRequirement.id), 
  fileUrl: text("file_url").notNull(),
  fileName: text("file_name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export const aiAnalysis = pgTable("ai_analysis", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id").notNull().unique().references(() => jobApplication.id, { onDelete: "cascade" }),
  resultJson: jsonb("result_json").notNull(),
  analysis: text("analysis").notNull(), 
  score: real("score").notNull(), 
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// --- RELATIONS ---

export const jobPostingRelations = relations(jobPosting, ({ many, one }) => ({
  qualifications: many(jobQualifications),
  mandatoryCriteria: many(mandatoryCriteria),
  softSkills: many(softSkills),
  requirements: many(jobRequirement),
  applications: many(jobApplication),
  creator: one(user, {
    fields: [jobPosting.createdBy],
    references: [user.id],
  }),
}));

export const jobQualificationsRelations = relations(jobQualifications, ({ one }) => ({
  posting: one(jobPosting, {
    fields: [jobQualifications.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const mandatoryCriteriaRelations = relations(mandatoryCriteria, ({ one }) => ({
  posting: one(jobPosting, {
    fields: [mandatoryCriteria.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const softSkillsRelations = relations(softSkills, ({ one }) => ({
  posting: one(jobPosting, {
    fields: [softSkills.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const jobRequirementRelations = relations(jobRequirement, ({ one, many }) => ({
  posting: one(jobPosting, {
    fields: [jobRequirement.jobPostingId],
    references: [jobPosting.id],
  }),
  // "Get all files uploaded for this specific requirement type across all applicants"
  uploads: many(applicationAttachment), 
}));

export const jobApplicationRelations = relations(jobApplication, ({ one, many }) => ({
  posting: one(jobPosting, {
    fields: [jobApplication.jobPostingId],
    references: [jobPosting.id],
  }),
  aiAnalysis: one(aiAnalysis),
  attachments: many(applicationAttachment),
}));

export const aiAnalysisRelations = relations(aiAnalysis, ({ one }) => ({
  application: one(jobApplication, {
    fields: [aiAnalysis.jobApplicationId],
    references: [jobApplication.id],
  }),
}));

export const applicationAttachmentRelations = relations(applicationAttachment, ({ one }) => ({
  application: one(jobApplication, {
    fields: [applicationAttachment.jobApplicationId],
    references: [jobApplication.id],
  }),
  requirement: one(jobRequirement, {
    fields: [applicationAttachment.jobRequirementId],
    references: [jobRequirement.id],
  }),
}));

// --- EXPORT ---

export const schema = {
  user,
  account,
  session,
  verification,
  
  jobPosting,
  jobQualifications,
  mandatoryCriteria,
  softSkills,
  jobRequirement,
  jobApplication,
  applicationAttachment,
  aiAnalysis,

  jobPostingRelations,
  jobQualificationsRelations,
  mandatoryCriteriaRelations,
  softSkillsRelations,
  jobRequirementRelations,
  jobApplicationRelations,
  applicationAttachmentRelations,
  aiAnalysisRelations,
};