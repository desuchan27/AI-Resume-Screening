import { pgTable, foreignKey, unique, text, jsonb, real, timestamp, boolean, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const applicationStatus = pgEnum("application_status", ['PENDING', 'QUALIFIED', 'UNQUALIFIED', 'WAITLISTED', 'INTERVIEW'])
export const jobStatus = pgEnum("job_status", ['DRAFT', 'ACTIVE', 'CLOSED', 'ARCHIVED'])
export const userRole = pgEnum("user_role", ['ADMIN', 'SUPERADMIN'])


export const aiAnalysis = pgTable("ai_analysis", {
	id: text().primaryKey().notNull(),
	jobApplicationId: text("job_application_id").notNull(),
	resultJson: jsonb("result_json").notNull(),
	analysis: text().notNull(),
	score: real().notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobApplicationId],
			foreignColumns: [jobApplication.id],
			name: "ai_analysis_job_application_id_job_application_id_fk"
		}).onDelete("cascade"),
	unique("ai_analysis_job_application_id_unique").on(table.jobApplicationId),
]);

export const account = pgTable("account", {
	id: text().primaryKey().notNull(),
	accountId: text("account_id").notNull(),
	providerId: text("provider_id").notNull(),
	userId: text("user_id").notNull(),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	idToken: text("id_token"),
	accessTokenExpiresAt: timestamp("access_token_expires_at", { mode: 'string' }),
	refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { mode: 'string' }),
	scope: text(),
	password: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "account_user_id_user_id_fk"
		}).onDelete("cascade"),
]);

export const pinnedJob = pgTable("pinned_job", {
	id: text().primaryKey().notNull(),
	userId: text("user_id").notNull(),
	jobPostingId: text("job_posting_id").notNull(),
	pinnedAt: timestamp("pinned_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobPostingId],
			foreignColumns: [jobPosting.id],
			name: "pinned_job_job_posting_id_job_posting_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "pinned_job_user_id_user_id_fk"
		}).onDelete("cascade"),
]);

export const jobPosting = pgTable("job_posting", {
	id: text().primaryKey().notNull(),
	title: text().notNull(),
	description: text().notNull(),
	status: jobStatus().default('DRAFT').notNull(),
	deadline: timestamp({ mode: 'string' }),
	createdBy: text("created_by"),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
	slug: text().notNull(),
	applicationFormSchema: jsonb("application_form_schema"),
	passingScore: real("passing_score").default(75).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [user.id],
			name: "job_posting_created_by_user_id_fk"
		}).onDelete("cascade"),
	unique("job_posting_slug_unique").on(table.slug),
]);

export const session = pgTable("session", {
	id: text().primaryKey().notNull(),
	expiresAt: timestamp("expires_at", { mode: 'string' }).notNull(),
	token: text().notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).notNull(),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	userId: text("user_id").notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "session_user_id_user_id_fk"
		}).onDelete("cascade"),
	unique("session_token_unique").on(table.token),
]);

export const verification = pgTable("verification", {
	id: text().primaryKey().notNull(),
	identifier: text().notNull(),
	value: text().notNull(),
	expiresAt: timestamp("expires_at", { mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
});

export const user = pgTable("user", {
	id: text().primaryKey().notNull(),
	name: text().notNull(),
	firstName: text().notNull(),
	middleInitial: text("middle_initial"),
	lastName: text("last_name").notNull(),
	email: text().notNull(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	image: text(),
	role: userRole().default('ADMIN').notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("user_email_unique").on(table.email),
]);

export const interviews = pgTable("interviews", {
	id: text().primaryKey().notNull(),
	jobApplicationId: text("job_application_id").notNull(),
	date: timestamp({ mode: 'string' }).notNull(),
	location: text().notNull(),
	notes: text(),
	allDay: boolean("all_day").default(false).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobApplicationId],
			foreignColumns: [jobApplication.id],
			name: "interviews_job_application_id_job_application_id_fk"
		}).onDelete("cascade"),
]);

export const hiringBatch = pgTable("hiring_batch", {
	id: text().primaryKey().notNull(),
	jobPostingId: text("job_posting_id"),
	jobTitleSnapshot: text("job_title_snapshot").notNull(),
	jobDescriptionSnapshot: text("job_description_snapshot").notNull(),
	name: text().notNull(),
	closedAt: timestamp("closed_at", { mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	jobSlugSnapshot: text("job_slug_snapshot").notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobPostingId],
			foreignColumns: [jobPosting.id],
			name: "hiring_batch_job_posting_id_job_posting_id_fk"
		}).onDelete("set null"),
]);

export const applicationAttachment = pgTable("application_attachment", {
	id: text().primaryKey().notNull(),
	jobApplicationId: text("job_application_id").notNull(),
	jobRequirementId: text("job_requirement_id"),
	fileUrl: text("file_url").notNull(),
	fileName: text("file_name"),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobApplicationId],
			foreignColumns: [jobApplication.id],
			name: "application_attachment_job_application_id_job_application_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.jobRequirementId],
			foreignColumns: [jobRequirement.id],
			name: "application_attachment_job_requirement_id_job_requirement_id_fk"
		}),
]);

export const emailLogs = pgTable("email_logs", {
	id: text().primaryKey().notNull(),
	recipientEmail: text("recipient_email").notNull(),
	subject: text().notNull(),
	message: text().notNull(),
	status: text().default('SENT').notNull(),
	sentAt: timestamp("sent_at", { mode: 'string' }).defaultNow().notNull(),
});

export const jobRequirement = pgTable("job_requirement", {
	id: text().primaryKey().notNull(),
	name: text().notNull(),
	isMandatory: boolean("is_mandatory").default(true),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
	order: real().default(0).notNull(),
	acceptsMultiple: boolean("accepts_multiple").default(false),
	fileType: text("file_type").default('pdf').notNull(),
	jobPostingId: text("job_posting_id").notNull(),
	description: text(),
	fileTypes: jsonb("file_types").default(["pdf"]).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobPostingId],
			foreignColumns: [jobPosting.id],
			name: "job_requirement_job_posting_id_job_posting_id_fk"
		}).onDelete("cascade"),
]);

export const applicationFormItem = pgTable("application_form_item", {
	id: text().primaryKey().notNull(),
	groupId: text("group_id").notNull(),
	label: text().notNull(),
	fieldKey: text("field_key").notNull(),
	type: text().default('text').notNull(),
	isMandatory: boolean("is_mandatory").default(true).notNull(),
	description: text(),
	placeholder: text(),
	options: jsonb().default([]).notNull(),
	allowOther: boolean("allow_other").default(false).notNull(),
	autoFillEnabled: boolean("auto_fill_enabled").default(false).notNull(),
	autoFillRequirementName: text("auto_fill_requirement_name"),
	order: real().default(0).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
	aiIndicators: jsonb("ai_indicators").default([]).notNull(),
	isEnabled: boolean("is_enabled").default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.groupId],
			foreignColumns: [applicationFormGroup.id],
			name: "application_form_item_group_id_application_form_group_id_fk"
		}).onDelete("cascade"),
]);

export const applicationFormGroup = pgTable("application_form_group", {
	id: text().primaryKey().notNull(),
	jobPostingId: text("job_posting_id").notNull(),
	title: text().notNull(),
	description: text(),
	pageTitle: text("page_title"),
	order: real().default(0).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobPostingId],
			foreignColumns: [jobPosting.id],
			name: "application_form_group_job_posting_id_job_posting_id_fk"
		}).onDelete("cascade"),
]);

export const adminInvitation = pgTable("admin_invitation", {
	id: text().primaryKey().notNull(),
	email: text().notNull(),
	token: text().notNull(),
	role: userRole().notNull(),
	invitedBy: text("invited_by").notNull(),
	firstName: text("first_name").notNull(),
	middleInitial: text("middle_initial"),
	lastName: text("last_name").notNull(),
	expiresAt: timestamp("expires_at", { mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.invitedBy],
			foreignColumns: [user.id],
			name: "admin_invitation_invited_by_user_id_fk"
		}).onDelete("cascade"),
	unique("admin_invitation_email_unique").on(table.email),
	unique("admin_invitation_token_unique").on(table.token),
]);

export const jobApplication = pgTable("job_application", {
	id: text().primaryKey().notNull(),
	jobPostingId: text("job_posting_id"),
	status: applicationStatus().default('PENDING').notNull(),
	firstName: text("first_name").notNull(),
	middleInitial: text("middle_initial"),
	lastName: text("last_name").notNull(),
	email: text().notNull(),
	phone: text().notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
	batchId: text("batch_id"),
	image: text(),
}, (table) => [
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [hiringBatch.id],
			name: "job_application_batch_id_hiring_batch_id_fk"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.jobPostingId],
			foreignColumns: [jobPosting.id],
			name: "job_application_job_posting_id_job_posting_id_fk"
		}).onDelete("set null"),
]);

export const emailTemplate = pgTable("email_template", {
	id: text().primaryKey().notNull(),
	status: applicationStatus().notNull(),
	subject: text().notNull(),
	message: text().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("email_template_status_unique").on(table.status),
]);

export const jobQualification = pgTable("job_qualification", {
	id: text().primaryKey().notNull(),
	jobPostingId: text("job_posting_id").notNull(),
	name: text().notNull(),
	description: text(),
	weight: real().default(0).notNull(),
	order: real().default(0).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobPostingId],
			foreignColumns: [jobPosting.id],
			name: "job_qualification_job_posting_id_job_posting_id_fk"
		}).onDelete("cascade"),
]);

export const applicationQualificationScore = pgTable("application_qualification_score", {
	id: text().primaryKey().notNull(),
	jobApplicationId: text("job_application_id").notNull(),
	jobQualificationId: text("job_qualification_id").notNull(),
	rawScore: real("raw_score").default(0).notNull(),
	normalizedScore: real("normalized_score"),
	weightedScore: real("weighted_score"),
	evidence: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.jobApplicationId],
			foreignColumns: [jobApplication.id],
			name: "application_qualification_score_job_application_id_job_applicat"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.jobQualificationId],
			foreignColumns: [jobQualification.id],
			name: "application_qualification_score_job_qualification_id_job_qualif"
		}).onDelete("cascade"),
]);

export const applicationFormResponse = pgTable("application_form_response", {
	id: text().primaryKey().notNull(),
	jobApplicationId: text("job_application_id").notNull(),
	applicationFormItemId: text("application_form_item_id"),
	fieldKey: text("field_key").notNull(),
	value: jsonb().notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.applicationFormItemId],
			foreignColumns: [applicationFormItem.id],
			name: "application_form_response_application_form_item_id_application_"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.jobApplicationId],
			foreignColumns: [jobApplication.id],
			name: "application_form_response_job_application_id_job_application_id"
		}).onDelete("cascade"),
]);
