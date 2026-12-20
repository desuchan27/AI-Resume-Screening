import { relations, sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  jsonb,
  real,
  integer,
  uniqueIndex,
  index,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { ApplicationFormFieldType, ApplicationFormGroup } from "@/types/application-form";

// --- ENUMS ---
export const userRoleEnum = pgEnum("user_role", ["ADMIN", "SUPERADMIN", "OWNER"]);
export const jobStatusEnum = pgEnum("job_status", ["DRAFT", "ACTIVE", "CLOSED", "ARCHIVED"]);
export const applicationStatusEnum = pgEnum("application_status", [
  "PENDING",
  "QUALIFIED",
  "UNQUALIFIED",
  "WAITLISTED",
  "INTERVIEW",
]);
export const analysisStatusEnum = pgEnum("analysis_status", ["PENDING", "COMPLETED", "FAILED"]);
// Note: batchStatusEnum removed - batches are only created when job is closed (purely archival)

// --- EMAIL TEMPLATES ---
export const emailTemplate = pgTable("email_template", {
  id: text("id").primaryKey(),
  status: applicationStatusEnum("status").notNull().unique(),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

export const emailLogs = pgTable("email_logs", {
  id: text("id").primaryKey(),
  recipientEmail: text("recipient_email").notNull(),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("SENT"),
  sentAt: timestamp("sent_at").defaultNow().notNull(),
}).enableRLS();

// --- AUTH TABLES ---
export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    firstName: text("firstName").notNull(),
    middleInitial: text("middle_initial"),
    lastName: text("last_name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    role: userRoleEnum("role").notNull(),
    createdBy: text("created_by").references((): AnyPgColumn => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    // At most one owner, enforced by the database.
    uniqueIndex("user_single_owner")
      .on(t.role)
      .where(sql`${t.role} = 'OWNER'`),
  ],
).enableRLS();

// One-time links for a new admin to set their first password. Only the SHA-256 of the token is stored.
export const accountSetupToken = pgTable("account_setup_token", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}).enableRLS();

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .$onUpdate(() => new Date())
    .notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
}).enableRLS();

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

export const adminInvitation = pgTable("admin_invitation", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  token: text("token").notNull().unique(),
  role: userRoleEnum("role").notNull(),
  invitedBy: text("invited_by")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  middleInitial: text("middle_initial"),
  lastName: text("last_name").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}).enableRLS();

// --- JOB MANAGEMENT TABLES ---

// MERGED: This now represents both the Position Details AND the Active Opening status
export const jobPosting = pgTable("job_posting", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(), // URL-friendly version of title
  description: text("description").notNull(),
  status: jobStatusEnum("status").default("DRAFT").notNull(),
  deadline: timestamp("deadline"),
  passingScore: real("passing_score").notNull().default(75),
  applicationFormSchema: jsonb("application_form_schema").$type<ApplicationFormGroup[]>(),

  // Deleting the admin who created a job keeps the job and its applications.
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

// QUALIFICATIONS: Weighted role traits/criteria for SAW scoring
export const jobQualification = pgTable("job_qualification", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  weight: real("weight").notNull().default(0),
  order: real("order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

// BARS SCORING BANDS: Customizable rubric bands for AI qualification scoring
export const jobScoringBand = pgTable("job_scoring_band", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  minScore: integer("min_score").notNull(),
  maxScore: integer("max_score").notNull(),
  label: text("label").notNull(),
  description: text("description").notNull(),
  order: real("order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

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
}).enableRLS();

// REQUIREMENTS: Job posting document requirements (MCDA/SAW criteria)
export const jobRequirement = pgTable("job_requirement", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  name: text("name").notNull(), // e.g. "Application Letter", "Resume", "Diploma"
  description: text("description"),
  isMandatory: boolean("is_mandatory").default(true),
  acceptsMultiple: boolean("accepts_multiple").default(false),
  fileTypes: jsonb("file_types").$type<("image" | "pdf")[]>().default(["pdf"]).notNull(),
  fileType: text("file_type").notNull().default("pdf").$type<"image" | "pdf">(),
  order: real("order").notNull().default(0),

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

// NORMALIZED APPLICATION FORM BUILDER TABLES
export const applicationFormGroup = pgTable("application_form_group", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  pageTitle: text("page_title"),
  order: real("order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

export const applicationFormItem = pgTable("application_form_item", {
  id: text("id").primaryKey(),
  groupId: text("group_id")
    .notNull()
    .references(() => applicationFormGroup.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  fieldKey: text("field_key").notNull(),
  type: text("type").$type<ApplicationFormFieldType>().notNull().default("text"),
  isEnabled: boolean("is_enabled").notNull().default(true),
  isMandatory: boolean("is_mandatory").notNull().default(true),
  description: text("description"),
  placeholder: text("placeholder"),
  aiIndicators: jsonb("ai_indicators").$type<string[]>().notNull().default([]),
  options: jsonb("options").$type<string[]>().notNull().default([]),
  allowOther: boolean("allow_other").notNull().default(false),
  autoFillEnabled: boolean("auto_fill_enabled").notNull().default(false),
  autoFillRequirementName: text("auto_fill_requirement_name"),
  order: real("order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

// --- APPLICATION TABLES ---
export const jobApplication = pgTable(
  "job_application",
  {
    id: text("id").primaryKey(),
    batchId: text("batch_id").references(() => hiringBatch.id, { onDelete: "cascade" }),
    jobPostingId: text("job_posting_id").references(() => jobPosting.id, { onDelete: "set null" }),
    status: applicationStatusEnum("status").default("PENDING").notNull(),

    // Basic Info
    firstName: text("first_name").notNull(),
    middleInitial: text("middle_initial"),
    lastName: text("last_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    image: text("image"),
    // UploadThing key of the photo; null on rows saved before keys were stored.
    imageKey: text("image_key"),
    analysisStatus: analysisStatusEnum("analysis_status").default("PENDING").notNull(),
    // Null on rows saved before consent was captured from the applicant (it used to be hard-coded).
    consentGivenAt: timestamp("consent_given_at", { withTimezone: true }),
    consentNoticeVersion: text("consent_notice_version"),

    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    // One application per email per job in the current hiring round; older rounds have a batch.
    uniqueIndex("job_application_current_email_uniq")
      .on(t.jobPostingId, sql`lower(${t.email})`)
      .where(sql`${t.batchId} is null`),
  ],
).enableRLS();

// One-time codes that prove an applicant owns an email address. Only a peppered SHA-256 of the code is stored.
export const emailVerification = pgTable("email_verification", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

export const uploadKindEnum = pgEnum("upload_kind", ["photo", "document"]);

// Every file an applicant uploads through the portal, tied to the applicant session that uploaded it.
// Prefill and submit accept only the caller's own unclaimed uploads; submit claims them, and unclaimed
// rows older than a day are deleted with their files by /api/cron/cleanup-uploads.
export const applicantUpload = pgTable(
  "applicant_upload",
  {
    key: text("key").primaryKey(),
    sessionId: text("session_id").notNull(),
    kind: uploadKindEnum("kind").notNull(),
    fileName: text("file_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    jobApplicationId: text("job_application_id").references(() => jobApplication.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("applicant_upload_session_idx").on(t.sessionId)],
).enableRLS();

// Fixed-window request counters for rate limits (src/server/services/rate-limit.ts), shared by every
// server instance. One row per rule, window length and identifier.
export const rateLimitCounter = pgTable("rate_limit", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull(),
}).enableRLS();

export const applicationFormResponse = pgTable("application_form_response", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id")
    .notNull()
    .references(() => jobApplication.id, { onDelete: "cascade" }),
  applicationFormItemId: text("application_form_item_id").references(() => applicationFormItem.id, {
    onDelete: "set null",
  }),
  fieldKey: text("field_key").notNull(),
  value: jsonb("value").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

export const applicationAttachment = pgTable("application_attachment", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id")
    .notNull()
    .references(() => jobApplication.id, { onDelete: "cascade" }),
  jobRequirementId: text("job_requirement_id").references(() => jobRequirement.id),
  fileUrl: text("file_url").notNull(),
  // UploadThing key the URL was built from; null on rows saved before keys were stored.
  fileKey: text("file_key"),
  fileName: text("file_name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

export const aiAnalysis = pgTable("ai_analysis", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id")
    .notNull()
    .unique()
    .references(() => jobApplication.id, { onDelete: "cascade" }),
  resultJson: jsonb("result_json").notNull(),
  analysis: text("analysis").notNull(),
  score: real("score").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

export const applicationQualificationScore = pgTable("application_qualification_score", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id")
    .notNull()
    .references(() => jobApplication.id, { onDelete: "cascade" }),
  jobQualificationId: text("job_qualification_id")
    .notNull()
    .references(() => jobQualification.id, { onDelete: "cascade" }),
  rawScore: real("raw_score").notNull().default(0),
  normalizedScore: real("normalized_score"),
  weightedScore: real("weighted_score"),
  evidence: text("evidence"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

// PINNED JOBS: User-specific pinned jobs for quick dashboard access
export const pinnedJob = pgTable("pinned_job", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  pinnedAt: timestamp("pinned_at").defaultNow().notNull(),
}).enableRLS();

// INTERVIEWS: Scheduled interviews for applicants
export const interviews = pgTable("interviews", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id")
    .notNull()
    .references(() => jobApplication.id, { onDelete: "cascade" }),
  date: timestamp("date").notNull(),
  location: text("location").notNull(),
  notes: text("notes"),
  allDay: boolean("all_day").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}).enableRLS();

// --- RELATIONS ---

export const hiringBatchRelations = relations(hiringBatch, ({ one, many }) => ({
  posting: one(jobPosting, {
    fields: [hiringBatch.jobPostingId],
    references: [jobPosting.id],
  }),
  applications: many(jobApplication),
}));

export const jobPostingRelations = relations(jobPosting, ({ many, one }) => ({
  qualifications: many(jobQualification),
  scoringBands: many(jobScoringBand),
  requirements: many(jobRequirement),
  formGroups: many(applicationFormGroup),
  applications: many(jobApplication),
  batches: many(hiringBatch),
  creator: one(user, {
    fields: [jobPosting.createdBy],
    references: [user.id],
  }),
}));

export const jobScoringBandRelations = relations(jobScoringBand, ({ one }) => ({
  posting: one(jobPosting, {
    fields: [jobScoringBand.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const jobQualificationRelations = relations(jobQualification, ({ one }) => ({
  posting: one(jobPosting, {
    fields: [jobQualification.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const applicationQualificationScoreRelations = relations(
  applicationQualificationScore,
  ({ one }) => ({
    application: one(jobApplication, {
      fields: [applicationQualificationScore.jobApplicationId],
      references: [jobApplication.id],
    }),
    qualification: one(jobQualification, {
      fields: [applicationQualificationScore.jobQualificationId],
      references: [jobQualification.id],
    }),
  }),
);

export const jobRequirementRelations = relations(jobRequirement, ({ one, many }) => ({
  posting: one(jobPosting, {
    fields: [jobRequirement.jobPostingId],
    references: [jobPosting.id],
  }),
  attachments: many(applicationAttachment),
}));

export const applicationFormGroupRelations = relations(applicationFormGroup, ({ one, many }) => ({
  posting: one(jobPosting, {
    fields: [applicationFormGroup.jobPostingId],
    references: [jobPosting.id],
  }),
  items: many(applicationFormItem),
}));

export const applicationFormItemRelations = relations(applicationFormItem, ({ one, many }) => ({
  group: one(applicationFormGroup, {
    fields: [applicationFormItem.groupId],
    references: [applicationFormGroup.id],
  }),
  responses: many(applicationFormResponse),
}));

export const applicationFormResponseRelations = relations(applicationFormResponse, ({ one }) => ({
  application: one(jobApplication, {
    fields: [applicationFormResponse.jobApplicationId],
    references: [jobApplication.id],
  }),
  item: one(applicationFormItem, {
    fields: [applicationFormResponse.applicationFormItemId],
    references: [applicationFormItem.id],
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
  formResponses: many(applicationFormResponse),
  qualificationScores: many(applicationQualificationScore),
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
  accountSetupToken,

  jobPosting,
  hiringBatch,
  jobQualification,
  jobScoringBand,
  jobRequirement,
  applicationFormGroup,
  applicationFormItem,
  applicationFormResponse,
  jobApplication,
  applicationAttachment,
  aiAnalysis,
  applicationQualificationScore,
  pinnedJob,
  emailTemplate,
  emailLogs,
  interviews,

  jobPostingRelations,
  hiringBatchRelations,
  jobQualificationRelations,
  jobScoringBandRelations,
  applicationQualificationScoreRelations,
  jobRequirementRelations,
  applicationFormGroupRelations,
  applicationFormItemRelations,
  applicationFormResponseRelations,
  jobApplicationRelations,
  applicationAttachmentRelations,
  aiAnalysisRelations,
  pinnedJobRelations,
  interviewsRelations,
};
