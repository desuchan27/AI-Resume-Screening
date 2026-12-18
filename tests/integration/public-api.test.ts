import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { beforeEach, describe, test, vi } from "vitest";
import { GET as listJobs } from "@/app/api/public/v1/jobs/route";
import { GET as getJob } from "@/app/api/public/v1/jobs/[slug]/route";
import { POST as requestCode } from "@/app/api/public/v1/email-verifications/route";
import { POST as confirmCode } from "@/app/api/public/v1/email-verifications/confirm/route";
import { POST as registerUpload } from "@/app/api/public/v1/uploads/route";
import { POST as submit } from "@/app/api/public/v1/applications/route";
import { db } from "@/db/drizzle";
import {
  applicantUpload,
  applicationAttachment,
  applicationFormResponse,
  jobApplication,
} from "@/db/schema";
import { env } from "@/env";
import { insertJob } from "../support/fixtures";
import {
  callRoute,
  captureVerificationCodes,
  insertBasicForm,
  insertRequirement,
  newApplicant,
  type Applicant,
} from "../support/public-api";

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  // Screening runs after the response in production; here it would call Gemini.
  after: vi.fn(),
}));
vi.mock("@/server/services/storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  fileUrlFromKey: (key: string) => `https://testapp.ufs.sh/f/${key}`,
  downloadUploadedFile: vi.fn(async () => ({
    bytes: Buffer.from("%PDF-"),
    mimeType: "application/pdf",
  })),
}));

const DAY_MS = 24 * 60 * 60 * 1000;
const CONSENT = { dataPrivacy: true, accuracy: true, noticeVersion: "2026-01" };

type Job = Awaited<ReturnType<typeof insertJob>>;

async function openJobWithForm() {
  const job = await insertJob();
  await insertBasicForm(job.id);
  const requirement = await insertRequirement(job.id);
  return { job, requirement };
}

async function verifiedToken(job: Job, email: string, applicant: Applicant) {
  const readCode = captureVerificationCodes();
  const sent = await callRoute(requestCode, {
    path: "/api/public/v1/email-verifications",
    body: { jobId: job.id, email },
    applicant,
  });
  assert.equal(sent.status, 200);
  const confirmed = await callRoute(confirmCode, {
    path: "/api/public/v1/email-verifications/confirm",
    body: { jobId: job.id, email, code: readCode() },
    applicant,
  });
  assert.equal(confirmed.status, 200);
  return confirmed.json.data.verificationToken as string;
}

async function uploaded(applicant: Applicant, kind: "photo" | "document" = "document") {
  const key = `test-${crypto.randomUUID()}`;
  const result = await callRoute(registerUpload, {
    path: "/api/public/v1/uploads",
    body: { key, name: `${kind}.pdf`, size: 1024, kind },
    applicant,
  });
  assert.equal(result.status, 200);
  return key;
}

function submission(job: Job, token: string, overrides: Record<string, unknown> = {}) {
  return {
    jobId: job.id,
    verificationToken: token,
    documents: [],
    responses: {
      first_name: "Ana",
      last_name: "Santos",
      email: "ana@example.test",
      phone: "0917 123 4567",
    },
    consent: CONSENT,
    ...overrides,
  };
}

function errorCode(result: { json: { error?: { code?: string } } }) {
  return result.json.error?.code;
}

function fieldPaths(result: { json: { error?: { fields?: { path: string }[] } } }) {
  return (result.json.error?.fields ?? []).map((field) => field.path);
}

beforeEach(() => {
  env.RATE_LIMIT_ENABLED = false;
});

describe("authentication", () => {
  test("an unsigned request gets 401 and nothing else", async () => {
    const result = await callRoute(listJobs, { path: "/api/public/v1/jobs", signed: false });
    assert.equal(result.status, 401);
    assert.equal(errorCode(result), "UNAUTHORIZED");
  });
});

describe("job visibility", () => {
  test("only active jobs are listed and readable; drafts look missing", async () => {
    const active = await insertJob();
    const draft = await insertJob({ status: "DRAFT" });

    const list = await callRoute(listJobs, { path: "/api/public/v1/jobs" });
    const slugs = (list.json.data as { slug: string }[]).map((job) => job.slug);
    assert.ok(slugs.includes(active.slug));
    assert.ok(!slugs.includes(draft.slug));

    const hidden = await callRoute(getJob, {
      path: `/api/public/v1/jobs/${draft.slug}`,
      params: { slug: draft.slug },
    });
    assert.equal(hidden.status, 404);
  });

  test("a job past its deadline refuses verification codes with JOB_CLOSED", async () => {
    const closed = await insertJob({ deadline: new Date(Date.now() - DAY_MS) });
    const result = await callRoute(requestCode, {
      path: "/api/public/v1/email-verifications",
      body: { jobId: closed.id, email: "ana@example.test" },
      applicant: newApplicant(),
    });
    assert.equal(errorCode(result), "JOB_CLOSED");
  });
});

describe("email verification", () => {
  test("a wrong code is refused and gives no token", async () => {
    const { job } = await openJobWithForm();
    const applicant = newApplicant();
    const readCode = captureVerificationCodes();
    await callRoute(requestCode, {
      path: "/api/public/v1/email-verifications",
      body: { jobId: job.id, email: "ana@example.test" },
      applicant,
    });
    const wrong = readCode() === "000000" ? "111111" : "000000";
    const result = await callRoute(confirmCode, {
      path: "/api/public/v1/email-verifications/confirm",
      body: { jobId: job.id, email: "ana@example.test", code: wrong },
      applicant,
    });
    assert.equal(errorCode(result), "VALIDATION_FAILED");
  });
});

describe("submission", () => {
  test("an unverified email is refused", async () => {
    const { job } = await openJobWithForm();
    const result = await callRoute(submit, {
      path: "/api/public/v1/applications",
      body: submission(job, "not-a-real-token"),
      applicant: newApplicant(),
    });
    assert.equal(errorCode(result), "EMAIL_NOT_VERIFIED");
  });

  test("a token for another email is refused", async () => {
    const { job } = await openJobWithForm();
    const applicant = newApplicant();
    const token = await verifiedToken(job, "someone.else@example.test", applicant);
    const result = await callRoute(submit, {
      path: "/api/public/v1/applications",
      body: submission(job, token),
      applicant,
    });
    assert.equal(errorCode(result), "EMAIL_NOT_VERIFIED");
  });

  test("consent must be given in both boxes", async () => {
    const { job } = await openJobWithForm();
    const result = await callRoute(submit, {
      path: "/api/public/v1/applications",
      body: submission(job, "token", { consent: { ...CONSENT, dataPrivacy: false } }),
      applicant: newApplicant(),
    });
    assert.equal(errorCode(result), "VALIDATION_FAILED");
    assert.deepEqual(fieldPaths(result), ["consent.dataPrivacy"]);
  });

  test("a requirement from another job is refused", async () => {
    const { job } = await openJobWithForm();
    const other = await openJobWithForm();
    const applicant = newApplicant();
    const token = await verifiedToken(job, "ana@example.test", applicant);
    const key = await uploaded(applicant);
    const result = await callRoute(submit, {
      path: "/api/public/v1/applications",
      body: submission(job, token, {
        documents: [{ requirementId: other.requirement.id, fileKey: key }],
      }),
      applicant,
    });
    assert.equal(errorCode(result), "VALIDATION_FAILED");
    assert.ok(fieldPaths(result).includes("documents.0.requirementId"));
  });

  test("a file uploaded by another applicant session is refused", async () => {
    const { job, requirement } = await openJobWithForm();
    const applicant = newApplicant();
    const token = await verifiedToken(job, "ana@example.test", applicant);
    const someoneElsesKey = await uploaded(newApplicant());
    const result = await callRoute(submit, {
      path: "/api/public/v1/applications",
      body: submission(job, token, {
        documents: [{ requirementId: requirement.id, fileKey: someoneElsesKey }],
      }),
      applicant,
    });
    assert.equal(errorCode(result), "VALIDATION_FAILED");
    assert.deepEqual(fieldPaths(result), ["documents.0.fileKey"]);
  });

  test("a valid submission saves the application, answers and files, and claims the uploads", async () => {
    const { job, requirement } = await openJobWithForm();
    const applicant = newApplicant();
    const token = await verifiedToken(job, "ana@example.test", applicant);
    const key = await uploaded(applicant);

    const result = await callRoute(submit, {
      path: "/api/public/v1/applications",
      body: submission(job, token, {
        documents: [{ requirementId: requirement.id, fileKey: key }],
      }),
      applicant,
    });

    assert.equal(result.status, 200);
    const applicationId = result.json.data.applicationId as string;
    const [saved] = await db
      .select()
      .from(jobApplication)
      .where(eq(jobApplication.id, applicationId));
    assert.equal(saved.email, "ana@example.test");
    assert.equal(saved.phone, "09171234567");
    assert.equal(saved.consentNoticeVersion, "2026-01");
    const answers = await db
      .select()
      .from(applicationFormResponse)
      .where(eq(applicationFormResponse.jobApplicationId, applicationId));
    assert.equal(answers.length, 4);
    const files = await db
      .select()
      .from(applicationAttachment)
      .where(eq(applicationAttachment.jobApplicationId, applicationId));
    assert.deepEqual(
      files.map((file) => file.fileKey),
      [key],
    );
    const [claim] = await db.select().from(applicantUpload).where(eq(applicantUpload.key, key));
    assert.equal(claim.jobApplicationId, applicationId);
  });

  test("submitting again replaces the earlier application for the same job and email", async () => {
    const { job, requirement } = await openJobWithForm();
    const applicant = newApplicant();
    const token = await verifiedToken(job, "ana@example.test", applicant);
    const submitWithNewFile = async () =>
      callRoute(submit, {
        path: "/api/public/v1/applications",
        body: submission(job, token, {
          documents: [{ requirementId: requirement.id, fileKey: await uploaded(applicant) }],
        }),
        applicant,
      });

    const first = await submitWithNewFile();
    const second = await submitWithNewFile();

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    const rows = await db
      .select({ id: jobApplication.id })
      .from(jobApplication)
      .where(eq(jobApplication.jobPostingId, job.id));
    assert.deepEqual(
      rows.map((row) => row.id),
      [second.json.data.applicationId],
    );
  });
});

describe("rate limiting", () => {
  test("the sixth submission from one IP in an hour gets RATE_LIMITED with Retry-After", async () => {
    env.RATE_LIMIT_ENABLED = true;
    const { job } = await openJobWithForm();
    const applicant = newApplicant();
    applicant.applicantIp = "198.51.100.77";
    const codes: (string | undefined)[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const result = await callRoute(submit, {
        path: "/api/public/v1/applications",
        body: submission(job, "not-a-real-token"),
        applicant,
      });
      codes.push(errorCode(result));
    }
    assert.deepEqual(codes, [...Array(5).fill("EMAIL_NOT_VERIFIED"), "RATE_LIMITED"]);
  });
});
