import assert from "node:assert/strict";
import { beforeEach, test, vi } from "vitest";
import { POST as prefill } from "@/app/api/public/v1/applications/prefill/route";
import { POST as registerUpload } from "@/app/api/public/v1/uploads/route";
import { db } from "@/db/drizzle";
import { applicationFormGroup, applicationFormItem } from "@/db/schema";
import { env } from "@/env";
import { insertJob } from "../support/fixtures";
import {
  callRoute,
  insertBasicForm,
  insertRequirement,
  newApplicant,
  type Applicant,
} from "../support/public-api";

const gemini = vi.hoisted(() => ({ configured: true, generateContent: vi.fn() }));

vi.mock("@/server/services/gemini", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isGeminiConfigured: () => gemini.configured,
  getGeminiClient: () => ({ models: { generateContent: gemini.generateContent } }),
}));
vi.mock("@/server/services/storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  downloadUploadedFile: vi.fn(async () => ({
    bytes: Buffer.from("%PDF-"),
    mimeType: "application/pdf",
  })),
}));

const RESUME_TEXT = "ANA B. SANTOS\nana.santos@example.test\n0917 123 4567\nCivil status: single";

type Part = { text?: string; inlineData?: unknown };

async function jobWithForm() {
  const job = await insertJob();
  await insertBasicForm(job.id);
  const [group] = await db.select().from(applicationFormGroup);
  await db.insert(applicationFormItem).values({
    id: crypto.randomUUID(),
    groupId: group.id,
    label: "Civil status",
    fieldKey: "civil_status",
    type: "radio",
    options: ["Single", "Married"],
    autoFillEnabled: true,
    order: 10,
  });
  return { job, requirement: await insertRequirement(job.id) };
}

async function uploaded(applicant: Applicant) {
  const key = `test-${crypto.randomUUID()}`;
  await callRoute(registerUpload, {
    path: "/api/public/v1/uploads",
    body: { key, name: "resume.pdf", size: 2048, kind: "document" },
    applicant,
  });
  return key;
}

function prefillRequest(jobId: string, documents: unknown[], applicant: Applicant) {
  return callRoute(prefill, {
    path: "/api/public/v1/applications/prefill",
    body: { jobId, documents },
    applicant,
  });
}

beforeEach(() => {
  env.RATE_LIMIT_ENABLED = false;
  gemini.configured = true;
  gemini.generateContent.mockReset();
  gemini.generateContent.mockImplementation(async (request: { contents: { parts: Part[] }[] }) => {
    const parts = request.contents.flatMap((content) => content.parts);
    if (parts.some((part) => part.inlineData)) return { text: RESUME_TEXT };
    return {
      text: JSON.stringify({
        values: [
          { fieldKey: "first_name", value: "Ana" },
          { fieldKey: "last_name", value: "Santos" },
          { fieldKey: "civil_status", value: "single" },
        ],
      }),
    };
  });
});

test("values found in the applicant's own upload fill the first form page", async () => {
  const { job, requirement } = await jobWithForm();
  const applicant = newApplicant();
  const fileKey = await uploaded(applicant);

  const result = await prefillRequest(
    job.id,
    [{ requirementId: requirement.id, fileKey }],
    applicant,
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.json.data.values, {
    first_name: "Ana",
    last_name: "Santos",
    email: "ana.santos@example.test",
    // Kept as written; the submit step normalises it.
    phone: "0917 123 4567",
    civil_status: "Single",
  });
});

test("without Gemini, prefill answers with no values instead of failing", async () => {
  gemini.configured = false;
  const { job, requirement } = await jobWithForm();
  const applicant = newApplicant();
  const fileKey = await uploaded(applicant);

  const result = await prefillRequest(
    job.id,
    [{ requirementId: requirement.id, fileKey }],
    applicant,
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.json.data.values, {});
  assert.equal(gemini.generateContent.mock.calls.length, 0);
});

test("someone else's upload or another job's requirement is refused before Gemini runs", async () => {
  const { job, requirement } = await jobWithForm();
  const other = await jobWithForm();
  const applicant = newApplicant();
  const mine = await uploaded(applicant);
  const theirs = await uploaded(newApplicant());

  const foreignFile = await prefillRequest(
    job.id,
    [{ requirementId: requirement.id, fileKey: theirs }],
    applicant,
  );
  const foreignRequirement = await prefillRequest(
    job.id,
    [{ requirementId: other.requirement.id, fileKey: mine }],
    applicant,
  );

  assert.equal(foreignFile.json.error.code, "VALIDATION_FAILED");
  assert.equal(foreignRequirement.json.error.code, "VALIDATION_FAILED");
  assert.equal(gemini.generateContent.mock.calls.length, 0);
});

test("an IP is limited to 10 prefill calls in 10 minutes", async () => {
  env.RATE_LIMIT_ENABLED = true;
  const applicant = { ...newApplicant(), applicantIp: "198.51.100.88" };
  const codes: string[] = [];
  for (let attempt = 0; attempt < 11; attempt += 1) {
    const result = await prefillRequest(
      "missing-job",
      [{ requirementId: "r", fileKey: "k" }],
      applicant,
    );
    codes.push(result.json.error.code);
  }
  assert.deepEqual(codes, [...Array(10).fill("NOT_FOUND"), "RATE_LIMITED"]);
});
