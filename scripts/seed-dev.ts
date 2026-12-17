import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import {
  account,
  aiAnalysis,
  applicationFormGroup,
  applicationFormItem,
  applicationFormResponse,
  jobApplication,
  jobPosting,
  jobQualification,
  jobRequirement,
  jobScoringBand,
  user,
} from "@/db/schema";
import { DEFAULT_BARS_SCORING_BANDS } from "@/lib/scoring-bands";
import { recomputeAndPersistSawScoresForJob } from "@/server/services/saw";
import type { ApplicationFormFieldType } from "@/types/application-form";
import type { AIScreeningResult } from "@/types/job";
import type { Role } from "@/lib/roles";

const APPLY = process.argv.includes("--apply");
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const SEED_PASSWORD = "dev-password-123";
const DAY_MS = 24 * 60 * 60 * 1000;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type SeedAdmin = {
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
};

type SeedQualification = { key: string; name: string; description: string; weight: number };

type SeedFormItem = {
  label: string;
  fieldKey: string;
  type: ApplicationFormFieldType;
  isMandatory: boolean;
  options?: string[];
  aiIndicators?: string[];
  autoFillFromResume?: boolean;
};

type SeedJob = {
  title: string;
  slug: string;
  description: string;
  status: "ACTIVE" | "DRAFT";
  deadlineInDays: number;
  qualifications: SeedQualification[];
};

type SeedApplicant = {
  firstName: string;
  middleInitial?: string;
  lastName: string;
  email: string;
  phone: string;
  appliedDaysAgo: number;
  answers: Record<string, string>;
  // Raw 0-100 scores per qualification key; omitted for an applicant who has not been analyzed yet.
  rawScores?: Record<string, { score: number; evidence: string }>;
};

const ADMINS: SeedAdmin[] = [
  { email: "superadmin@example.com", firstName: "Alex", lastName: "Rivera", role: "SUPERADMIN" },
  { email: "owner@example.com", firstName: "Sam", lastName: "Reyes", role: "OWNER" },
  { email: "admin@example.com", firstName: "Jamie", lastName: "Cruz", role: "ADMIN" },
];

const REQUIREMENTS = [
  {
    name: "Resume",
    description: "Upload your resume as a PDF.",
    isMandatory: true,
    acceptsMultiple: false,
    fileTypes: ["pdf"] as ("pdf" | "image")[],
  },
  {
    name: "Certificates",
    description: "Optional. Training or certification documents, PDF or image.",
    isMandatory: false,
    acceptsMultiple: true,
    fileTypes: ["pdf", "image"] as ("pdf" | "image")[],
  },
];

const FORM_GROUPS: { title: string; items: SeedFormItem[] }[] = [
  {
    title: "Personal Details",
    items: [
      {
        label: "First Name",
        fieldKey: "first_name",
        type: "text",
        isMandatory: true,
        autoFillFromResume: true,
      },
      {
        label: "Middle Initial",
        fieldKey: "middle_initial",
        type: "text",
        isMandatory: false,
        autoFillFromResume: true,
      },
      {
        label: "Last Name",
        fieldKey: "last_name",
        type: "text",
        isMandatory: true,
        autoFillFromResume: true,
      },
      {
        label: "Email",
        fieldKey: "email",
        type: "text",
        isMandatory: true,
        autoFillFromResume: true,
        aiIndicators: ["contains @ symbol", "contains valid email domain like gmail.com"],
      },
      {
        label: "Phone Number",
        fieldKey: "phone",
        type: "text",
        isMandatory: true,
        autoFillFromResume: true,
        aiIndicators: ["starts with 09", "has exactly 11 digits"],
      },
      {
        label: "Years of Experience",
        fieldKey: "years_of_experience",
        type: "text",
        isMandatory: true,
      },
    ],
  },
  {
    title: "Work Preferences",
    items: [
      {
        label: "Preferred Work Setup",
        fieldKey: "work_setup",
        type: "radio",
        isMandatory: true,
        options: ["On-site", "Hybrid", "Remote"],
      },
      {
        label: "Why do you want to join the team?",
        fieldKey: "motivation",
        type: "textarea",
        isMandatory: false,
      },
    ],
  },
];

const FRONTEND_JOB: SeedJob = {
  title: "Frontend Developer",
  slug: "frontend-developer",
  description:
    "Build and maintain the recruitment dashboard and applicant portal with React, Next.js and TypeScript. You will work with designers on accessible, responsive interfaces and with backend developers on API integration.",
  status: "ACTIVE",
  deadlineInDays: 30,
  qualifications: [
    {
      key: "react",
      name: "React and TypeScript experience",
      description: "Production experience with React, Next.js and TypeScript.",
      weight: 50,
    },
    {
      key: "ui",
      name: "UI and accessibility",
      description: "Responsive layouts, semantic HTML and WCAG basics.",
      weight: 30,
    },
    {
      key: "communication",
      name: "Communication",
      description: "Clear written and verbal communication with a team.",
      weight: 20,
    },
  ],
};

const DATA_ANALYST_JOB: SeedJob = {
  title: "Data Analyst",
  slug: "data-analyst",
  description:
    "Turn recruitment data into weekly reports and dashboards. You will write SQL, clean spreadsheets and present findings to hiring managers.",
  status: "DRAFT",
  deadlineInDays: 45,
  qualifications: [
    { key: "sql", name: "SQL", description: "Joins, aggregates and window functions.", weight: 40 },
    {
      key: "visualization",
      name: "Data visualization",
      description: "Dashboards in tools such as Looker Studio or Power BI.",
      weight: 35,
    },
    {
      key: "statistics",
      name: "Statistics",
      description: "Descriptive statistics and basic inference.",
      weight: 25,
    },
  ],
};

const FRONTEND_APPLICANTS: SeedApplicant[] = [
  {
    firstName: "Maria",
    middleInitial: "L",
    lastName: "Santos",
    email: "maria.santos@example.com",
    phone: "09171234501",
    appliedDaysAgo: 6,
    answers: {
      years_of_experience: "5",
      work_setup: "Hybrid",
      motivation: "I enjoy building tools that recruiters use every day.",
    },
    rawScores: {
      react: {
        score: 92,
        evidence:
          "Four years building Next.js dashboards in TypeScript; leads a component library.",
      },
      ui: {
        score: 85,
        evidence:
          "Ran an accessibility audit and fixed contrast and keyboard issues across the app.",
      },
      communication: {
        score: 80,
        evidence: "Writes design docs and presents sprint demos to stakeholders.",
      },
    },
  },
  {
    firstName: "Paolo",
    lastName: "Reyes",
    email: "paolo.reyes@example.com",
    phone: "09171234502",
    appliedDaysAgo: 4,
    answers: { years_of_experience: "3", work_setup: "Remote" },
    rawScores: {
      react: {
        score: 78,
        evidence: "Two React projects with TypeScript; no Next.js App Router experience listed.",
      },
      ui: { score: 60, evidence: "Responsive layouts with Tailwind; accessibility not mentioned." },
      communication: {
        score: 90,
        evidence: "Former technical support lead; mentors junior developers.",
      },
    },
  },
  {
    firstName: "Andrea",
    middleInitial: "M",
    lastName: "Villanueva",
    email: "andrea.villanueva@example.com",
    phone: "09171234503",
    appliedDaysAgo: 2,
    answers: {
      years_of_experience: "1",
      work_setup: "On-site",
      motivation: "I want to grow as a frontend developer.",
    },
    rawScores: {
      react: { score: 45, evidence: "React coursework and one internship project in JavaScript." },
      ui: { score: 70, evidence: "Design background; portfolio shows clean, consistent layouts." },
      communication: { score: 55, evidence: "Cover letter is clear but brief." },
    },
  },
  {
    firstName: "Miguel",
    lastName: "Garcia",
    email: "miguel.garcia@example.com",
    phone: "09171234504",
    appliedDaysAgo: 0,
    answers: { years_of_experience: "2", work_setup: "Hybrid" },
  },
];

function assertLocalDatabase(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Run with --env-file=.env.local");
  }
  const host = new URL(url).hostname;
  // The seed adds fake admins with a known password, so it must never reach a shared or production database.
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(
      `Refusing to seed ${host}: the seed only runs against a local database (localhost).`,
    );
  }
  return host;
}

async function insertAdmins(tx: Tx): Promise<Map<string, string>> {
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const idsByEmail = new Map<string, string>();

  for (const admin of ADMINS) {
    const userId = crypto.randomUUID();
    await tx.insert(user).values({
      id: userId,
      name: `${admin.firstName} ${admin.lastName}`,
      firstName: admin.firstName,
      lastName: admin.lastName,
      email: admin.email,
      emailVerified: true,
      role: admin.role,
    });
    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });
    idsByEmail.set(admin.email, userId);
  }

  return idsByEmail;
}

async function insertJob(
  tx: Tx,
  job: SeedJob,
  createdBy: string,
): Promise<{
  jobId: string;
  qualificationIds: Map<string, string>;
  formItemIds: Map<string, string>;
}> {
  const jobId = crypto.randomUUID();
  await tx.insert(jobPosting).values({
    id: jobId,
    title: job.title,
    slug: job.slug,
    description: job.description,
    status: job.status,
    deadline: new Date(Date.now() + job.deadlineInDays * DAY_MS),
    passingScore: 75,
    createdBy,
  });

  await tx
    .insert(jobScoringBand)
    .values(
      DEFAULT_BARS_SCORING_BANDS.map((band, order) => ({
        id: crypto.randomUUID(),
        jobPostingId: jobId,
        ...band,
        order,
      })),
    );

  const qualificationIds = new Map<string, string>();
  await tx.insert(jobQualification).values(
    job.qualifications.map((qualification, order) => {
      const id = crypto.randomUUID();
      qualificationIds.set(qualification.key, id);
      return {
        id,
        jobPostingId: jobId,
        name: qualification.name,
        description: qualification.description,
        weight: qualification.weight,
        order,
      };
    }),
  );

  await tx.insert(jobRequirement).values(
    REQUIREMENTS.map((requirement, order) => ({
      id: crypto.randomUUID(),
      jobPostingId: jobId,
      ...requirement,
      fileType: requirement.fileTypes[0],
      order,
    })),
  );

  const formItemIds = new Map<string, string>();
  for (const [groupOrder, group] of FORM_GROUPS.entries()) {
    const groupId = crypto.randomUUID();
    await tx.insert(applicationFormGroup).values({
      id: groupId,
      jobPostingId: jobId,
      title: group.title,
      pageTitle: group.title,
      order: groupOrder,
    });
    await tx.insert(applicationFormItem).values(
      group.items.map((item, order) => {
        const id = crypto.randomUUID();
        formItemIds.set(item.fieldKey, id);
        return {
          id,
          groupId,
          label: item.label,
          fieldKey: item.fieldKey,
          type: item.type,
          isMandatory: item.isMandatory,
          options: item.options ?? [],
          aiIndicators: item.aiIndicators ?? [],
          autoFillEnabled: item.autoFillFromResume ?? false,
          autoFillRequirementName: item.autoFillFromResume ? "Resume" : null,
          order,
        };
      }),
    );
  }

  return { jobId, qualificationIds, formItemIds };
}

function buildSampleAnalysis(
  applicant: SeedApplicant,
  job: SeedJob,
  qualificationIds: Map<string, string>,
): AIScreeningResult | null {
  if (!applicant.rawScores) {
    return null;
  }
  const rawScores = applicant.rawScores;
  return {
    score: 0,
    status: "WAITLISTED",
    title: "Qualification-Based Screening Summary",
    description: `Sample analysis (seed data) for ${applicant.firstName} ${applicant.lastName}.`,
    documentAnalysis: [],
    criteriaAnalysis: { mandatoryCriteria: [], softSkills: [] },
    qualificationAnalysis: job.qualifications.map((qualification) => ({
      qualificationId: qualificationIds.get(qualification.key),
      qualification: qualification.name,
      rawScore: rawScores[qualification.key]?.score ?? 0,
      evidence: rawScores[qualification.key]?.evidence ?? "",
    })),
    redFlagAnalysis: [],
    overallAnalysis: "Generated by scripts/seed-dev.ts, not by Gemini.",
    conclusion: "Use this qualification scoring as input for SAW ranking and final HR review.",
  };
}

async function insertApplicants(
  tx: Tx,
  job: SeedJob,
  jobId: string,
  qualificationIds: Map<string, string>,
  formItemIds: Map<string, string>,
  applicants: SeedApplicant[],
): Promise<void> {
  for (const applicant of applicants) {
    const applicationId = crypto.randomUUID();
    const appliedAt = new Date(Date.now() - applicant.appliedDaysAgo * DAY_MS);
    await tx.insert(jobApplication).values({
      id: applicationId,
      jobPostingId: jobId,
      firstName: applicant.firstName,
      middleInitial: applicant.middleInitial ?? null,
      lastName: applicant.lastName,
      email: applicant.email,
      phone: applicant.phone,
      createdAt: appliedAt,
    });

    const responses: Record<string, string> = {
      first_name: applicant.firstName,
      middle_initial: applicant.middleInitial ?? "",
      last_name: applicant.lastName,
      email: applicant.email,
      phone: applicant.phone,
      ...applicant.answers,
    };
    await tx.insert(applicationFormResponse).values(
      Object.entries(responses)
        .filter(([, value]) => value !== "")
        .map(([fieldKey, value]) => ({
          id: crypto.randomUUID(),
          jobApplicationId: applicationId,
          applicationFormItemId: formItemIds.get(fieldKey) ?? null,
          fieldKey,
          value,
        })),
    );

    const analysis = buildSampleAnalysis(applicant, job, qualificationIds);
    if (analysis) {
      await tx.insert(aiAnalysis).values({
        id: crypto.randomUUID(),
        jobApplicationId: applicationId,
        score: 0,
        analysis: `${analysis.description}\n\n${analysis.overallAnalysis}`,
        resultJson: analysis,
      });
    }
  }
}

async function seedDev(): Promise<void> {
  const host = assertLocalDatabase();
  console.log(`database host: ${host}`);

  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, ADMINS[0].email))
    .limit(1);
  if (existing) {
    console.log("Already seeded (superadmin@example.com exists). Nothing to do.");
    return;
  }

  const analyzedCount = FRONTEND_APPLICANTS.filter((applicant) => applicant.rawScores).length;
  console.log(`admins: ${ADMINS.map((admin) => `${admin.email} (${admin.role})`).join(", ")}`);
  console.log(
    `jobs: ${FRONTEND_JOB.title} (${FRONTEND_JOB.status}), ${DATA_ANALYST_JOB.title} (${DATA_ANALYST_JOB.status})`,
  );
  console.log(
    `applications: ${FRONTEND_APPLICANTS.length} on ${FRONTEND_JOB.title}, ${analyzedCount} with a sample analysis`,
  );

  if (!APPLY) {
    console.log("\nDry run: nothing written. Pass --apply to seed.");
    return;
  }

  const frontendJobId = await db.transaction(async (tx) => {
    const adminIds = await insertAdmins(tx);
    const createdBy = adminIds.get(ADMINS[0].email)!;
    const frontend = await insertJob(tx, FRONTEND_JOB, createdBy);
    await insertJob(tx, DATA_ANALYST_JOB, createdBy);
    await insertApplicants(
      tx,
      FRONTEND_JOB,
      frontend.jobId,
      frontend.qualificationIds,
      frontend.formItemIds,
      FRONTEND_APPLICANTS,
    );
    return frontend.jobId;
  });

  await recomputeAndPersistSawScoresForJob(frontendJobId);

  console.log(
    `\nSeeded. Sign in at /login with any seeded account (owner, superadmin or admin) and the password "${SEED_PASSWORD}".`,
  );
}

seedDev()
  .catch((error) => {
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end());
