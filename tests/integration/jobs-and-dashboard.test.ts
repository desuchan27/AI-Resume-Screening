import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { beforeEach, describe, test, vi } from "vitest";
import { db } from "@/db/drizzle";
import { hiringBatch, jobApplication, jobPosting } from "@/db/schema";
import { formatBatchUrl } from "@/lib/batch-url";
import { createJob, deleteJob, pinJob, unpinJob, updateJob } from "@/server/actions/jobs";
import { getSession } from "@/server/auth/session";
import { getApplicantHistory, listApplicants } from "@/server/data/applicants";
import { getApplicationDetail, listApplicationsForJob } from "@/server/data/applications";
import { getBatch, listBatches } from "@/server/data/batches";
import { getDashboard, listPinnedJobIds } from "@/server/data/dashboard";
import { getJobBySlug, listJobs } from "@/server/data/jobs";
import { insertAdmin, insertAnalysis, insertApplication } from "../support/fixtures";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

type Session = Awaited<ReturnType<typeof getSession>>;

const NEW_JOB = {
  title: "Registered Nurse",
  description: "Ward nursing for the medical floor.",
  qualifications: [
    { name: "Education", weight: 60 },
    { name: "Experience", weight: 40 },
  ],
  postingRequirements: [{ name: "Resume", isMandatory: true, fileTypes: ["pdf" as const] }],
  applicationFormSchema: [
    {
      title: "Basic information",
      items: [
        { label: "First name", fieldKey: "first_name", type: "text" as const, isMandatory: true },
        { label: "Email", fieldKey: "email", type: "text" as const, isMandatory: true },
      ],
    },
  ],
  passingScore: 70,
  deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  status: "ACTIVE" as const,
};

function data<T>(result: { ok: true; data: T } | { ok: false; code: string }): T {
  assert.ok(result.ok, `action failed: ${JSON.stringify(result)}`);
  return result.data;
}

beforeEach(async () => {
  const admin = await insertAdmin("ADMIN");
  vi.mocked(getSession).mockResolvedValue({
    user: { id: admin.id, role: "ADMIN", email: admin.email, firstName: "Test" },
    session: { id: "session-1" },
  } as unknown as Session);
});

describe("job postings", () => {
  test("a new job gets a unique slug and keeps its criteria, requirements and form", async () => {
    const first = data(await createJob(NEW_JOB));
    const second = data(await createJob(NEW_JOB));
    assert.notEqual(first.slug, second.slug);

    const detail = await getJobBySlug(first.slug);
    assert.ok(detail);
    assert.deepEqual(
      detail.qualifications.map((q) => [q.name, q.weight]),
      [
        ["Education", 60],
        ["Experience", 40],
      ],
    );
    assert.deepEqual(
      detail.postingRequirements.map((r) => r.name),
      ["Resume"],
    );
    assert.ok((await listJobs()).some((job) => job.id === first.id));
  });

  test("invalid input is refused with field errors and nothing is saved", async () => {
    const before = (await db.select().from(jobPosting)).length;
    const result = await createJob({ ...NEW_JOB, title: "", passingScore: 300 });
    assert.equal(result.ok, false);
    assert.equal(!result.ok && result.code, "VALIDATION_FAILED");
    assert.equal((await db.select().from(jobPosting)).length, before);
  });

  test("closing a job archives its applications into a batch and settles the pending ones", async () => {
    const job = data(await createJob(NEW_JOB));
    const pending = await insertApplication(job.id);
    const qualified = await insertApplication(job.id, { status: "QUALIFIED" });

    data(await updateJob({ jobId: job.id, status: "CLOSED" }));

    const [batch] = await db.select().from(hiringBatch).where(eq(hiringBatch.jobPostingId, job.id));
    assert.ok(batch);
    const rows = await db
      .select({
        id: jobApplication.id,
        status: jobApplication.status,
        batchId: jobApplication.batchId,
      })
      .from(jobApplication)
      .where(eq(jobApplication.jobPostingId, job.id));
    const byId = new Map(rows.map((row) => [row.id, row]));
    assert.equal(byId.get(pending.id)?.status, "UNQUALIFIED");
    assert.equal(byId.get(qualified.id)?.status, "QUALIFIED");
    assert.ok(rows.every((row) => row.batchId === batch.id));

    const batches = await listBatches(job.slug);
    assert.equal(batches.length, 1);
    const archived = await getBatch(job.slug, formatBatchUrl(batch));
    assert.ok(archived, "the batch link built for the history page should open the batch");
  });

  test("updating a missing job reports NOT_FOUND", async () => {
    const result = await updateJob({ jobId: "missing", title: "Anything" });
    assert.equal(!result.ok && result.code, "NOT_FOUND");
  });

  test("pinning is per admin and idempotent; deleting removes the job", async () => {
    const job = data(await createJob(NEW_JOB));
    data(await pinJob({ jobId: job.id }));
    data(await pinJob({ jobId: job.id }));
    assert.ok((await listPinnedJobIds()).has(job.id));
    data(await unpinJob({ jobId: job.id }));
    assert.ok(!(await listPinnedJobIds()).has(job.id));

    data(await deleteJob({ jobId: job.id }));
    assert.equal(await getJobBySlug(job.slug), null);
  });
});

describe("reading applications", () => {
  test("the ranking, the detail page, the applicant list and the dashboard show a scored applicant", async () => {
    const job = data(await createJob(NEW_JOB));
    const application = await insertApplication(job.id, {
      email: "ana.reads@example.test",
      analysisStatus: "COMPLETED",
    });
    await insertAnalysis(application.id, { status: "QUALIFIED", summary: "Strong." });

    const ranked = await listApplicationsForJob(job.id);
    assert.deepEqual(
      ranked.map((row) => row.id),
      [application.id],
    );
    const detail = await getApplicationDetail(application.id);
    assert.equal(detail?.email, "ana.reads@example.test");

    assert.ok((await listApplicants()).some((row) => row.email === "ana.reads@example.test"));
    const history = await getApplicantHistory("ana.reads@example.test");
    assert.ok(history);

    const dashboard = await getDashboard();
    assert.ok(dashboard);
  });

  test("reads refuse a visitor without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    await assert.rejects(() => listJobs(), { name: "AuthError" });
    await assert.rejects(() => getDashboard(), { name: "AuthError" });
  });
});
