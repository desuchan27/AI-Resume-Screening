import { ensureApplicationFormSchema,normalizeApplicationFormSchema } from "@/components/job/job-form/form-field-schema";
import { type EditableStatus,type FetchedJob,type FetchedQualification,type FetchedRequirement,type QualificationInput,type RequirementInput } from "@/components/job/job-form/job-form-types";
import { DEFAULT_BARS_SCORING_BANDS } from "@/lib/scoring-bands";
import type { JobDetail } from "@/server/data/jobs";

export const createEmptyQualification = (): QualificationInput => ({
  localId: crypto.randomUUID(),
  name: "",
  description: "",
  weight: 0,
});

export const createEmptyRequirement = (): RequirementInput => ({
  localId: crypto.randomUUID(),
  name: "",
  description: "",
  isMandatory: true,
  acceptsMultiple: false,
  fileTypes: ["pdf"],
});

export const safeWeight = (value: number) =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

export const clampPercentage = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

export const getMaxWeightForQualification = (
  qualifications: QualificationInput[],
  localId: string,
) => {
  const othersTotal = qualifications.reduce(
    (sum, q) => (q.localId === localId ? sum : sum + safeWeight(q.weight)),
    0,
  );
  return Math.max(0, 100 - othersTotal);
};

// The page loads the job on the server; this maps it into the form's editable state.
export function formStateFromJob(job: JobDetail) {
  const fetchedJob = job as FetchedJob;
  const fetchedPassingScore =
    typeof fetchedJob.passingScore === "number"
      ? fetchedJob.passingScore
      : 75;

  const mappedRequirements =
    job.postingRequirements?.map((r: FetchedRequirement) => ({
      localId: r.id || crypto.randomUUID(),
      name: r.name || "",
      description: r.description || "",
      isMandatory: r.isMandatory ?? true,
      acceptsMultiple: r.acceptsMultiple ?? false,
      fileTypes:
        Array.isArray(r.fileTypes) && r.fileTypes.length > 0
          ? r.fileTypes
          : [((r.fileType || "pdf") as "image" | "pdf")],
    })) || [];

  const mappedRequirementNameOptions = Array.from(
    new Set(
      mappedRequirements
        .map((requirement) => requirement.name.trim())
        .filter(Boolean),
    ),
  );

  const mappedData = {
    title: job.title || "",
    description: job.description || "",
    scoringBands: (fetchedJob.scoringBands && fetchedJob.scoringBands.length > 0)
      ? fetchedJob.scoringBands.map((b) => ({ ...b, localId: crypto.randomUUID() }))
      : DEFAULT_BARS_SCORING_BANDS.map((b) => ({ ...b, localId: crypto.randomUUID() })),
    passingScore: String(
      clampPercentage(fetchedPassingScore),
    ),
    qualifications:
      job.qualifications?.map((q: FetchedQualification) => ({
        localId: q.id || crypto.randomUUID(),
        name: q.name || "",
        description: q.description || "",
        weight: Number(q.weight || 0),
      })) || [],
    postingRequirements: mappedRequirements,
    applicationFormSchema: ensureApplicationFormSchema(
      normalizeApplicationFormSchema(job.applicationFormSchema),
      mappedRequirementNameOptions,
    ),
    status: ((job.status === "ACTIVE" || job.status === "CLOSED")
      ? job.status
      : "DRAFT") as EditableStatus,
    deadline: job.deadline
      ? new Date(job.deadline).toISOString().split("T")[0]
      : "",
  };
  return mappedData;
}
