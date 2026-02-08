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
// Note: batchStatusEnum removed - batches are only created when job is closed (purely archival)

// --- EMAIL TEMPLATES ---
export const emailTemplate = pgTable("email_template", {
  id: text("id").primaryKey(),
  status: applicationStatusEnum("status").notNull().unique(),
  subject: text("subject").notNull(),
  message: text("message").notNull(), 
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export const emailLogs = pgTable("email_logs", {
  id: text("id").primaryKey(),
  recipientEmail: text("recipient_email").notNull(),
  subject: text("subject").notNull(),
  message: text("message").notNull(), 
  status: text("status").notNull().default("SENT"), 
  sentAt: timestamp("sent_at").defaultNow().notNull(),
});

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

export const adminInvitation = pgTable("admin_invitation", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  token: text("token").notNull().unique(),
  role: userRoleEnum("role").notNull(),
  invitedBy: text("invited_by").notNull().references(() => user.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  middleInitial: text("middle_initial"),
  lastName: text("last_name").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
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

export const hiringBatch = pgTable("hiring_batch", {
  id: text("id").primaryKey(),
  
  // Reference to job posting (set null on delete so batch survives)
  jobPostingId: text("job_posting_id").references(() => jobPosting.id, { onDelete: "set null" }),
  
  // Snapshotted fields - preserved even if job is deleted
  jobSlugSnapshot: text("job_slug_snapshot").notNull(), // For URL routing
  jobTitleSnapshot: text("job_title_snapshot").notNull(), 
  jobDescriptionSnapshot: text("job_description_snapshot").notNull(),
  
  name: text("name").notNull(), 
  closedAt: timestamp("closed_at").notNull(), // When the batch was created (job closed date)
  createdAt: timestamp("created_at").defaultNow().notNull(),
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

// RED FLAG TRAITS: AI screening negative indicators
export const redFlagTraits = pgTable("red_flag_traits", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  trait: text("trait").notNull(), // e.g., "[Experience] Less than 1 year per job", "[Employment] Gaps longer than 6 months"
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});


// REQUIREMENTS: Global document requirement templates
export const jobRequirement = pgTable("job_requirement", {
  id: text("id").primaryKey(),
  name: text("name").notNull(), // e.g. "Application Letter", "Resume", "Diploma"
  isMandatory: boolean("is_mandatory").default(true),
  acceptsMultiple: boolean("accepts_multiple").default(false), // Allow multiple file uploads
  fileType: text("file_type").notNull().default("pdf").$type<"image" | "pdf">(), // File type accepted: image or pdf
  order: real("order").notNull().default(0), // For drag-and-drop ordering
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// JOB REQUIREMENT PREFERENCES: Modifiers and prompts for specific job requirements
export const jobRequirementPreference = pgTable("job_requirement_preference", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  jobRequirementId: text("job_requirement_id").notNull().references(() => jobRequirement.id, { onDelete: "cascade" }),
  
  // AI Guidelines
  mustHave: text("must_have").array(),
  mustAvoid: text("must_avoid").array(), 

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// REFERENCE FILES: Files attached to a specific job requirement preference for AI context
export const jobRequirementPreferenceFile = pgTable("job_requirement_preference_file", {
  id: text("id").primaryKey(),
  jobRequirementPreferenceId: text("job_requirement_preference_id").notNull().references(() => jobRequirementPreference.id, { onDelete: "cascade" }),
  fileUrl: text("file_url").notNull(),
  fileName: text("file_name"),
  fileType: text("file_type").notNull().$type<"image" | "pdf">(), 
  aiAnalysis: jsonb("ai_analysis"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// --- APPLICATION TABLES ---
export const jobApplication = pgTable("job_application", {
  id: text("id").primaryKey(),
  batchId: text("batch_id")
    .references(() => hiringBatch.id, { onDelete: "cascade" }),
  jobPostingId: text("job_posting_id").references(() => jobPosting.id, { onDelete: "set null" }),
  status: applicationStatusEnum("status").default("PENDING").notNull(),
  
  // Basic Info
  firstName: text("first_name").notNull(),
  middleInitial: text("middle_initial"),
  lastName: text("last_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(), 
  
  // Additional Personal Info
  suffix: text("suffix"),
  address: text("address"),
  
  // Education
  educationalAttainment: text("educational_attainment"),
  courseDegree: text("course_degree"),
  schoolGraduated: text("school_graduated"),
  
  // Referral
  hearAboutUs: text("hear_about_us"),
  hearAboutUsDetails: text("hear_about_us_details"), 

  // Applicant Image
  applicantImage: text("applicant_image"), // URL to applicant's photo/profile picture
  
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

// PINNED JOBS: User-specific pinned jobs for quick dashboard access
export const pinnedJob = pgTable("pinned_job", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  jobPostingId: text("job_posting_id").notNull().references(() => jobPosting.id, { onDelete: "cascade" }),
  pinnedAt: timestamp("pinned_at").defaultNow().notNull(),
});

// INTERVIEWS: Scheduled interviews for applicants
export const interviews = pgTable("interviews", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id").notNull().references(() => jobApplication.id, { onDelete: "cascade" }),
  date: timestamp("date").notNull(),
  location: text("location").notNull(),
  notes: text("notes"),
  allDay: boolean("all_day").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});

// --- RELATIONS ---

export const hiringBatchRelations = relations(hiringBatch, ({ one, many }) => ({
  posting: one(jobPosting, {
    fields: [hiringBatch.jobPostingId],
    references: [jobPosting.id],
  }),
  applications: many(jobApplication),
}));

export const jobPostingRelations = relations(jobPosting, ({ many, one }) => ({
  qualifications: many(jobQualifications),
  mandatoryCriteria: many(mandatoryCriteria),
  softSkills: many(softSkills),
  redFlags: many(redFlagTraits),
  requirementPreferences: many(jobRequirementPreference),
  applications: many(jobApplication),
  batches: many(hiringBatch),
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

export const redFlagTraitsRelations = relations(redFlagTraits, ({ one }) => ({
  posting: one(jobPosting, {
    fields: [redFlagTraits.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const jobRequirementPreferenceRelations = relations(jobRequirementPreference, ({ one, many }) => ({
  posting: one(jobPosting, {
    fields: [jobRequirementPreference.jobPostingId],
    references: [jobPosting.id],
  }),
  requirement: one(jobRequirement, {
    fields: [jobRequirementPreference.jobRequirementId],
    references: [jobRequirement.id],
  }),
  referenceFiles: many(jobRequirementPreferenceFile),
}));

export const jobRequirementPreferenceFileRelations = relations(jobRequirementPreferenceFile, ({ one }) => ({
  preference: one(jobRequirementPreference, {
    fields: [jobRequirementPreferenceFile.jobRequirementPreferenceId],
    references: [jobRequirementPreference.id],
  }),
}));


export const jobApplicationRelations = relations(jobApplication, ({ one, many }) => ({
  // This is the ONLY link you need for identity
  batch: one(hiringBatch, {
    fields: [jobApplication.batchId],
    references: [hiringBatch.id],
  }),
  posting: one(jobPosting, {
    fields: [jobApplication.jobPostingId],
    references: [jobPosting.id],
  }),
  aiAnalysis: one(aiAnalysis),
  attachments: many(applicationAttachment),
  interviews: many(interviews),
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

export const pinnedJobRelations = relations(pinnedJob, ({ one }) => ({
  user: one(user, {
    fields: [pinnedJob.userId],
    references: [user.id],
  }),
  posting: one(jobPosting, {
    fields: [pinnedJob.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const interviewsRelations = relations(interviews, ({ one }) => ({
  application: one(jobApplication, {
    fields: [interviews.jobApplicationId],
    references: [jobApplication.id],
  }),
}));

// --- EXPORT ---

export const schema = {
  user,
  account,
  session,
  verification,
  adminInvitation,
  
  jobPosting,
  hiringBatch,
  jobQualifications,
  mandatoryCriteria,
  softSkills,
  redFlagTraits,
  jobRequirement,
  jobRequirementPreference,
  jobRequirementPreferenceFile,
  jobApplication,
  applicationAttachment,
  aiAnalysis,
  pinnedJob,
  emailTemplate,
  emailLogs,
  interviews,

  jobPostingRelations,
  hiringBatchRelations,
  jobQualificationsRelations,
  mandatoryCriteriaRelations,
  softSkillsRelations,
  redFlagTraitsRelations,
  jobRequirementPreferenceRelations,
  jobRequirementPreferenceFileRelations,
  jobApplicationRelations,
  applicationAttachmentRelations,
  aiAnalysisRelations,
  pinnedJobRelations,
  interviewsRelations,
};