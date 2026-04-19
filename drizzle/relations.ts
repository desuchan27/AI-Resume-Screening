import { relations } from "drizzle-orm/relations";
import { jobApplication, aiAnalysis, user, account, jobPosting, pinnedJob, session, interviews, hiringBatch, applicationAttachment, jobRequirement, applicationFormGroup, applicationFormItem, adminInvitation, jobQualification, applicationQualificationScore, applicationFormResponse } from "./schema";

export const aiAnalysisRelations = relations(aiAnalysis, ({one}) => ({
	jobApplication: one(jobApplication, {
		fields: [aiAnalysis.jobApplicationId],
		references: [jobApplication.id]
	}),
}));

export const jobApplicationRelations = relations(jobApplication, ({one, many}) => ({
	aiAnalyses: many(aiAnalysis),
	interviews: many(interviews),
	applicationAttachments: many(applicationAttachment),
	hiringBatch: one(hiringBatch, {
		fields: [jobApplication.batchId],
		references: [hiringBatch.id]
	}),
	jobPosting: one(jobPosting, {
		fields: [jobApplication.jobPostingId],
		references: [jobPosting.id]
	}),
	applicationQualificationScores: many(applicationQualificationScore),
	applicationFormResponses: many(applicationFormResponse),
}));

export const accountRelations = relations(account, ({one}) => ({
	user: one(user, {
		fields: [account.userId],
		references: [user.id]
	}),
}));

export const userRelations = relations(user, ({many}) => ({
	accounts: many(account),
	pinnedJobs: many(pinnedJob),
	jobPostings: many(jobPosting),
	sessions: many(session),
	adminInvitations: many(adminInvitation),
}));

export const pinnedJobRelations = relations(pinnedJob, ({one}) => ({
	jobPosting: one(jobPosting, {
		fields: [pinnedJob.jobPostingId],
		references: [jobPosting.id]
	}),
	user: one(user, {
		fields: [pinnedJob.userId],
		references: [user.id]
	}),
}));

export const jobPostingRelations = relations(jobPosting, ({one, many}) => ({
	pinnedJobs: many(pinnedJob),
	user: one(user, {
		fields: [jobPosting.createdBy],
		references: [user.id]
	}),
	hiringBatches: many(hiringBatch),
	jobRequirements: many(jobRequirement),
	applicationFormGroups: many(applicationFormGroup),
	jobApplications: many(jobApplication),
	jobQualifications: many(jobQualification),
}));

export const sessionRelations = relations(session, ({one}) => ({
	user: one(user, {
		fields: [session.userId],
		references: [user.id]
	}),
}));

export const interviewsRelations = relations(interviews, ({one}) => ({
	jobApplication: one(jobApplication, {
		fields: [interviews.jobApplicationId],
		references: [jobApplication.id]
	}),
}));

export const hiringBatchRelations = relations(hiringBatch, ({one, many}) => ({
	jobPosting: one(jobPosting, {
		fields: [hiringBatch.jobPostingId],
		references: [jobPosting.id]
	}),
	jobApplications: many(jobApplication),
}));

export const applicationAttachmentRelations = relations(applicationAttachment, ({one}) => ({
	jobApplication: one(jobApplication, {
		fields: [applicationAttachment.jobApplicationId],
		references: [jobApplication.id]
	}),
	jobRequirement: one(jobRequirement, {
		fields: [applicationAttachment.jobRequirementId],
		references: [jobRequirement.id]
	}),
}));

export const jobRequirementRelations = relations(jobRequirement, ({one, many}) => ({
	applicationAttachments: many(applicationAttachment),
	jobPosting: one(jobPosting, {
		fields: [jobRequirement.jobPostingId],
		references: [jobPosting.id]
	}),
}));

export const applicationFormItemRelations = relations(applicationFormItem, ({one, many}) => ({
	applicationFormGroup: one(applicationFormGroup, {
		fields: [applicationFormItem.groupId],
		references: [applicationFormGroup.id]
	}),
	applicationFormResponses: many(applicationFormResponse),
}));

export const applicationFormGroupRelations = relations(applicationFormGroup, ({one, many}) => ({
	applicationFormItems: many(applicationFormItem),
	jobPosting: one(jobPosting, {
		fields: [applicationFormGroup.jobPostingId],
		references: [jobPosting.id]
	}),
}));

export const adminInvitationRelations = relations(adminInvitation, ({one}) => ({
	user: one(user, {
		fields: [adminInvitation.invitedBy],
		references: [user.id]
	}),
}));

export const jobQualificationRelations = relations(jobQualification, ({one, many}) => ({
	jobPosting: one(jobPosting, {
		fields: [jobQualification.jobPostingId],
		references: [jobPosting.id]
	}),
	applicationQualificationScores: many(applicationQualificationScore),
}));

export const applicationQualificationScoreRelations = relations(applicationQualificationScore, ({one}) => ({
	jobApplication: one(jobApplication, {
		fields: [applicationQualificationScore.jobApplicationId],
		references: [jobApplication.id]
	}),
	jobQualification: one(jobQualification, {
		fields: [applicationQualificationScore.jobQualificationId],
		references: [jobQualification.id]
	}),
}));

export const applicationFormResponseRelations = relations(applicationFormResponse, ({one}) => ({
	applicationFormItem: one(applicationFormItem, {
		fields: [applicationFormResponse.applicationFormItemId],
		references: [applicationFormItem.id]
	}),
	jobApplication: one(jobApplication, {
		fields: [applicationFormResponse.jobApplicationId],
		references: [jobApplication.id]
	}),
}));