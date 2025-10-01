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

export const userRoleEnum = pgEnum("user_role", ["ADMIN", "SUPERADMIN"]);

// template placeholder to copypaste for new schema
// export const template = pgTable("template", {
//   id: text("id").primaryKey(),
//   name: text("name").notNull(),
//   createdAt: timestamp("created_at").defaultNow().notNull(),
//   updatedAt: timestamp("updated_at")
//     .defaultNow()
//     .$onUpdate(() => /* @__PURE__ */ new Date())
//     .notNull(),
// })

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  firstName: text("firstName").notNull(),
  middleInitial: text("middle_initial"),
  lastName: text("last_name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  role: userRoleEnum("role").default("ADMIN").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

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
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const jobPosting = pgTable("job_posting", {
  id: text("id").primaryKey(),
  position: text("position").notNull(),
  description: text("description"),
  isOpen: boolean("is_open").default(true),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const jobRequirement = pgTable("job_requirement", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  requirement: text("requirement").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const jobApplication = pgTable("job_application", {
  id: text("id").primaryKey(),
  jobPostingId: text("job_posting_id")
    .notNull()
    .references(() => jobPosting.id, { onDelete: "cascade" }),
  // aiAnalysis: text("ai_analysis_id")
  //   .notNull()
  //   .unique()
  //   .references(() => aiAnalysis.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  middleInitial: text("middle_initial"),
  lastName: text("last_name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  // todo: requirement pdf upload in the later run
});

export const aiAnalysis = pgTable("ai_analysis", {
  id: text("id").primaryKey(),
  jobApplicationId: text("job_application_id")
    .notNull()
    .unique()
    .references(() => jobApplication.id, { onDelete: "cascade" }),
  resultJson: jsonb("result_json").notNull(),
  analysis: text("analysis").notNull(),
  score: real("score").notNull(),
  // score: real("score").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const jobPostingRelations = relations(jobPosting, ({ many }) => ({
  requirements: many(jobRequirement),
  applications: many(jobApplication),
}));

export const jobRequirementRelations = relations(jobRequirement, ({ one }) => ({
  jobPosting: one(jobPosting, {
    fields: [jobRequirement.jobPostingId],
    references: [jobPosting.id],
  }),
}));

export const JobApplicationRelations = relations(jobApplication, ({ one }) => ({
  jobPosting: one(jobPosting, {
    fields: [jobApplication.jobPostingId],
    references: [jobPosting.id],
  }),
}));

// kulangs/notes:
// - how to handle filtering sa qualified, outstanding, and unqualified applicant
// - should i create separate db for results?

export const schema = {
  user,
  session,
  verification,
  jobPosting,
  jobRequirement,
  jobPostingRelations,
  jobRequirementRelations,
  JobApplicationRelations,
};
