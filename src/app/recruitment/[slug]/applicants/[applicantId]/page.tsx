import { getApplicationById } from "@/server/application";
import { getJobBySlug } from "@/server/job";
import { getInterviewByApplicationId } from "@/server/interview";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ApplicantMessageButton } from "@/components/applicant/applicant-message-button";
import {
  ChevronLeft,
  User,
  Mail,
  Phone,
  Calendar,
  FileText,
  CheckCircle,
  X,
  ShieldCheck,
} from "lucide-react";
import { SetBreadcrumb } from "@/components/ui/set-breadcrumb";
import { ApplicantStatusControls } from "@/components/applicant/applicant-status-controls";
import { ApplicationStatusBadge } from "@/components/ui/application-status-badge";
import Separator from "@/components/layout/separator";
import { DocumentAuthenticityBadge } from "@/components/applicant/document-authenticity-badge";
import { RedFlagCard } from "@/components/applicant/red-flag-card";
import { AnalysisBadge } from "@/components/ui/analysis-badge";
import { AISummaryStats } from "@/components/applicant/ai-summary-stats";
import { ScoreBar } from "@/components/ui/score-bar";
import { formatBatchUrl } from "@/lib/batch-utils";
import { InterviewDetails } from "@/components/applicant/interview-details";
import { SawMcdmFormulaModalButton } from "@/components/ui/saw-mcdm-formula-modal-button";

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function formatResponseValue(value: unknown): string {
  if (value === null || value === undefined) return "N/A";

  if (Array.isArray(value)) {
    const cleaned = value
      .map((entry) => (typeof entry === "string" ? entry.trim() : String(entry).trim()))
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned.join(", ") : "N/A";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "N/A";
  }

  if (typeof value === "string") {
    const cleaned = value.trim();
    return cleaned || "N/A";
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "N/A";
    }
  }

  return "N/A";
}

function findFirstStringByPattern(
  values: Record<string, unknown>,
  pattern: RegExp,
): string {
  for (const value of Object.values(values)) {
    if (typeof value !== "string") continue;
    const cleaned = value.trim();
    if (!cleaned) continue;
    if (pattern.test(cleaned)) return cleaned;
  }

  return "N/A";
}

export default async function ApplicantDetailPage({
  params,
}: {
  params: Promise<{ slug: string; applicantId: string }>;
}) {
  const { slug, applicantId: rawApplicantId } = await params;
  const applicantId = decodeURIComponent(rawApplicantId).split(":")[0].trim();

  // Fetch job and application data
  const [jobResult, applicationResult, interviewResult] = await Promise.all([
    getJobBySlug({ slug }),
    getApplicationById({ applicationId: applicantId }),
    getInterviewByApplicationId({ applicationId: applicantId }),
  ]);

  if (!jobResult.ok) {
    if (jobResult.code === "NOT_FOUND") {
      notFound();
    }
    throw new Error(jobResult.message);
  }

  if (!applicationResult.ok) {
    if (applicationResult.code === "NOT_FOUND") {
      notFound();
    }
    throw new Error(applicationResult.message);
  }

  const job = jobResult.data;
  const app = applicationResult.data;

  // Guard against URL tampering/mismatched slugs.
  if (app.jobPostingId && app.jobPostingId !== job.id) {
    notFound();
  }

  const interview = interviewResult.ok ? interviewResult.data : null;

  const schemaGroups = Array.isArray(job.applicationFormSchema)
    ? [...job.applicationFormSchema].sort((a, b) => (a.order || 0) - (b.order || 0))
    : [];

  const dynamicResponsesRaw =
    app.applicationFormResponses &&
    typeof app.applicationFormResponses === "object" &&
    !Array.isArray(app.applicationFormResponses)
      ? (app.applicationFormResponses as Record<string, unknown>)
      : {};

  const responseValuesByKey: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(dynamicResponsesRaw)) {
    const normalized = normalizeFieldKey(key);
    if (!normalized) continue;
    responseValuesByKey[normalized] = value;
  }

  const resolvedEmail = findFirstStringByPattern(
    responseValuesByKey,
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  );
  const resolvedPhone = findFirstStringByPattern(
    responseValuesByKey,
    /^\+?[\d\s()\-]{7,}$/,
  );
  // Messages go to the address on the application, which is the one the server sends to.
  const messagingEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(app.email ?? "") ? app.email : null;

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  // Extended breadcrumb with applicant name
  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: job.title, href: `/recruitment/${slug}` },
    { label: app.name },
  ];

  // Process AI Analysis data (cast from unknown jsonb type)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const analysisData = app.analysisResultJson as any;

  // Compute AI summary stats
  let aiSummaryStats = null;
  if (analysisData) {
    const documentAnalysis: Array<{ authenticityScore?: number }> = Array.isArray(
      analysisData.documentAnalysis,
    )
      ? analysisData.documentAnalysis
      : [];

    const redFlagAnalysis: Array<{ detected?: boolean; severity?: string }> = Array.isArray(
      analysisData.redFlagAnalysis,
    )
      ? analysisData.redFlagAnalysis
      : [];

    const avgAuthenticityScore =
      documentAnalysis.length > 0
        ? documentAnalysis.reduce(
            (sum: number, doc) => sum + (doc.authenticityScore || 0),
            0,
          ) / documentAnalysis.length
        : undefined;

    const redFlagsDetected = redFlagAnalysis.filter(
      (flag) => Boolean(flag.detected),
    ).length;
    const highSeverityFlags = redFlagAnalysis.filter(
      (flag) => Boolean(flag.detected) && flag.severity === "HIGH",
    ).length;

    aiSummaryStats = {
      overallScore: analysisData.score || 0,
      totalDocuments: documentAnalysis.length,
      averageAuthenticityScore: avgAuthenticityScore,
      redFlagsDetected: redFlagsDetected,
      highSeverityFlags: highSeverityFlags,
    };
  }

  const clampScore = (value: number) => Math.max(0, Math.min(100, value));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const jobAny = job as any;
  const jobPassingScore: number =
    typeof jobAny.passingScore === "number" && Number.isFinite(jobAny.passingScore)
      ? jobAny.passingScore
      : 75;

  const jobScoringBands: { minScore: number; maxScore: number; label: string; description: string }[] =
    Array.isArray(jobAny.scoringBands) ? jobAny.scoringBands : [];

  const jobQualifications: { name: string; weight: number }[] = Array.isArray(jobAny.qualifications)
    ? jobAny.qualifications.map((q: { name?: string; weight?: number }) => ({
        name: String(q.name || "").trim(),
        weight: Number(q.weight || 0),
      }))
    : [];

  const overallScore =
    typeof app.grade === "number" && Number.isFinite(app.grade)
      ? clampScore(app.grade)
      : typeof analysisData?.score === "number" && Number.isFinite(analysisData.score)
        ? clampScore(analysisData.score)
        : null;

  const qualificationScoreRows = (() => {
    const rows: Array<{ label: string; score: number }> = [];

    const persistedScores = Array.isArray((app as { qualificationScores?: unknown }).qualificationScores)
      ? ((app as { qualificationScores?: Array<{ qualification?: unknown; rawScore?: unknown }> }).qualificationScores || [])
      : [];

    for (const entry of persistedScores) {
      const label = String(entry?.qualification || "").trim();
      const parsedScore = Number(entry?.rawScore ?? NaN);
      if (!label || !Number.isFinite(parsedScore)) continue;
      rows.push({
        label,
        score: Number(clampScore(parsedScore).toFixed(2)),
      });
    }

    if (rows.length > 0) {
      return rows;
    }

    if (Array.isArray(analysisData?.qualificationAnalysis)) {
      for (const entry of analysisData.qualificationAnalysis) {
        const label = String(entry?.qualification || "").trim();
        const parsedScore = Number(entry?.rawScore ?? NaN);
        if (!label || !Number.isFinite(parsedScore)) continue;
        rows.push({
          label,
          score: Number(clampScore(parsedScore).toFixed(2)),
        });
      }
    }

    if (rows.length === 0 && analysisData?.saw && typeof analysisData.saw === "object") {
      for (const [label, rawScore] of Object.entries(analysisData.saw.rawScores || {})) {
        const parsedScore = Number(rawScore);
        if (!label || !Number.isFinite(parsedScore)) continue;
        rows.push({
          label,
          score: Number(clampScore(parsedScore).toFixed(2)),
        });
      }
    }

    return rows;
  })();

  const qualificationsWithScores = jobQualifications.map((q) => {
    const match = qualificationScoreRows.find(
      (r) => r.label.toLowerCase() === q.name.toLowerCase(),
    );
    return { name: q.name, weight: q.weight, rawScore: match?.score ?? null };
  });

  const resolveAssessmentBarColor = (score: number | null) => {
    if (score === null) return "bg-slate-400";
    if (score < 40) return "bg-red-500";
    if (score < 70) return "bg-amber-500";
    return "bg-green-500";
  };

  const overallBarColorClass = resolveAssessmentBarColor(overallScore);

  const hasAIAssessmentBars = overallScore !== null || qualificationScoreRows.length > 0;

  // Helper to map numeric scores to color classes (red → amber → green)
  const getScoreColor = (score: number | undefined) => {
    if (score === undefined || score === null)
      return "bg-white border-slate-200";
    if (score < 40) return "bg-red-50 border-red-300";
    return "bg-white border-slate-200";
  };

  const getBarColor = (score: number | undefined) => {
    if (score === undefined || score === null) return "bg-slate-400";
    if (score < 40) return "bg-red-500";
    if (score < 70) return "bg-amber-500";
    return "bg-green-500";
  };

  const getDocumentCardStyles = (score: number | undefined) => {
    if (score === undefined || score === null) {
      return {
        container: "border border-slate-200 bg-white",
        iconColor: "text-slate-400",
      };
    }

    if (score < 50) {
      return {
        container: "border border-red-300 bg-red-50",
        iconColor: "text-red-500",
      };
    }

    if (score < 70) {
      return {
        container: "border border-slate-200 bg-white",
        iconColor: "text-amber-500",
      };
    }

    return {
      container: "border border-slate-200 bg-white",
      iconColor: "text-green-500",
    };
  };

  return (
    <>
      <SetBreadcrumb items={breadcrumbItems} />
      {/* Main Content */}
      <div className="min-h-screen">
        {/* Back Button */}

        {/* Main Content */}
        <div className="max-w-7xl mx-auto px-8 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-[2rem]">
            {/* Left Column - Applicant Info */}
            <div className="lg:col-span-1">
              <div className="sticky top-8 flex flex-col gap-[2rem] max-h-[calc(100vh-4rem)] overflow-y-auto bg-white rounded-lg border border-slate-200 p-[2rem]">
                <Link
                  href={
                    app.batchId && app.batchClosedAt && app.batchJobSlugSnapshot
                      ? `/history/${app.batchJobSlugSnapshot}/${formatBatchUrl({ closedAt: new Date(app.batchClosedAt), id: app.batchId })}`
                      : `/recruitment/${slug}`
                  }
                  className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 transition-colors w-fit hover:border-b"
                >
                  <ChevronLeft className="w-4 h-4" />
                  {app.batchId ? "Back to History" : "Back to Applicants"}
                </Link>
                <div className="flex flex-col gap-[0.5rem]">
                  {/* Avatar */}
                  <div className="flex justify-center">
                    {app.image ? (
                      <img
                        src={app.image}
                        alt={app.name}
                        className="w-32 h-32 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-32 h-32 rounded-full bg-slate-200 flex items-center justify-center">
                        <User className="w-16 h-16 text-slate-500" />
                      </div>
                    )}
                  </div>
                  {/* Name */}
                  <h1 className="text-2xl font-bold text-center text-slate-900">
                    {app.name}
                  </h1>
                  {/* Status Badge */}
                  <div className="flex justify-center">
                    <ApplicationStatusBadge
                      status={app.status}
                      variant="profile"
                    />
                  </div>
                </div>

                {/* Contact Info */}
                <div className="flex flex-col gap-[1rem]">
                  <div className="flex items-center gap-3 text-slate-600">
                    <Mail className="w-5 h-5 flex-shrink-0" />
                    {resolvedEmail !== "N/A" ? (
                      <a
                        href={`mailto:${resolvedEmail}`}
                        className="hover:text-slate-900 break-all"
                      >
                        {resolvedEmail}
                      </a>
                    ) : (
                      <span>N/A</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <Phone className="w-5 h-5 flex-shrink-0" />
                    {resolvedPhone !== "N/A" ? (
                      <a
                        href={`tel:${resolvedPhone}`}
                        className="hover:text-slate-900"
                      >
                        {resolvedPhone}
                      </a>
                    ) : (
                      <span>N/A</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <Calendar className="w-5 h-5 flex-shrink-0" />
                    <span>Applied {formatDate(app.submittedAt)}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <ShieldCheck className="w-5 h-5 flex-shrink-0" />
                    <span>
                      {app.consentGivenAt
                        ? `Consented on ${formatDate(app.consentGivenAt)} (notice ${app.consentNoticeVersion ?? "unknown"})`
                        : "No recorded privacy consent (applied before consent was captured)"}
                    </span>
                  </div>
                </div>

                <Separator />

                {/* AI Score */}
                {hasAIAssessmentBars && (
                  <div className="flex flex-col gap-[1rem]">
                    <h3 className="text-sm font-medium text-slate-600 text-center">
                      AI Assessment
                    </h3>
                    <div className="space-y-4">
                      <ScoreBar
                        label="Overall Score"
                        percent={overallScore ?? 0}
                        barColorClass={overallBarColorClass}
                        heightClassName="h-3"
                        badge={
                          <span className="text-xs font-semibold text-slate-700">
                            {overallScore !== null ? `${overallScore.toFixed(2)}/100` : "N/A"}
                          </span>
                        }
                      />

                      {qualificationScoreRows.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-600">
                            Qualification Scores
                          </p>
                          {qualificationScoreRows.map((row, index) => (
                            <ScoreBar
                              key={`${row.label}-${index}`}
                              label={row.label}
                              percent={row.score}
                              barColorClass={resolveAssessmentBarColor(row.score)}
                              heightClassName="h-3"
                              badge={
                                <span className="text-xs font-semibold text-slate-700">
                                  {row.score.toFixed(2)}%
                                </span>
                              }
                            />
                          ))}
                        </div>
                      )}

                      <div className="pt-1">
                        <SawMcdmFormulaModalButton
                          qualifications={qualificationsWithScores}
                          scoringBands={jobScoringBands}
                          overallScore={overallScore}
                          passingScore={jobPassingScore}
                        />
                      </div>

                      {app.gradeLabel && (
                        <p className="text-xs text-center font-medium text-slate-600">
                          {app.gradeLabel}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {messagingEmail && (
                  <ApplicantMessageButton
                    applicantId={app.id}
                    applicantEmail={messagingEmail}
                    applicantName={app.name}
                    currentStatus={app.status}
                    jobTitle={job.title}
                  />
                )}
              </div>
            </div>

            {/* Right Column - Details */}
            <div className="lg:col-span-2 space-y-6">
              <InterviewDetails
                applicationId={app.id}
                interview={interview}
                status={app.status}
              />

                {schemaGroups.length > 0 ? (
                  schemaGroups.map((group) => (
                    <div
                      key={group.id}
                      className="flex flex-col gap-[1rem] bg-white rounded-lg border border-slate-200 p-[2rem]"
                    >
                      <h2 className="text-xl font-bold text-slate-900">
                        {group.pageTitle || group.title}
                      </h2>
                      {group.description && (
                        <p className="text-sm text-slate-600">{group.description}</p>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {(group.items || []).map((item) => {
                          const itemKey = normalizeFieldKey(item.fieldKey || item.label || "");
                          const rawValue = itemKey ? responseValuesByKey[itemKey] : undefined;
                          const displayValue = formatResponseValue(rawValue);
                          const isWide = item.type === "textarea" || displayValue.length > 100;

                          return (
                            <div
                              key={item.id}
                              className={isWide ? "md:col-span-2" : undefined}
                            >
                              <label className="text-sm font-medium text-slate-600">
                                {item.label}
                                {item.isMandatory ? " *" : " (optional)"}
                              </label>
                              <p
                                className={`text-slate-900 ${
                                  item.type === "textarea" ? "whitespace-pre-wrap" : ""
                                }`}
                              >
                                {displayValue}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col gap-[1rem] bg-white rounded-lg border border-slate-200 p-[2rem]">
                    <h2 className="text-xl font-bold text-slate-900">Application Details</h2>
                    <p className="text-slate-600">
                      No form schema is available for this posting.
                    </p>
                  </div>
                )}
              {/* AI Analysis */}
              <div className="flex flex-col gap-[1rem] bg-white rounded-lg border border-slate-200 p-[2rem]">
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-bold text-slate-900">AI Analysis</h2>
                  {app.analysisStatus === "PENDING" && <AnalysisBadge variant="info" text="Analysis running" />}
                  {app.analysisStatus === "FAILED" && <AnalysisBadge variant="error" text="Analysis failed" />}
                  {analysisData?.injectionSuspected && (
                    <AnalysisBadge variant="warning" text="Possible manipulation attempt" />
                  )}
                </div>

                {aiSummaryStats && (
                  <div className="space-y-6">
                    <AISummaryStats
                      overallScore={aiSummaryStats.overallScore}
                      totalDocuments={aiSummaryStats.totalDocuments}
                      averageAuthenticityScore={
                        aiSummaryStats.averageAuthenticityScore
                      }
                      redFlagsDetected={aiSummaryStats.redFlagsDetected}
                      highSeverityFlags={aiSummaryStats.highSeverityFlags}
                    />
                  </div>
                )}

                {analysisData ? (
                  <div className="space-y-6">
                    {analysisData.title && (
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900">
                          {analysisData.title}
                        </h3>
                        {analysisData.description && (
                          <p className="text-slate-600 mt-2">
                            {analysisData.description}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Overall Analysis */}
                    {analysisData.overallAnalysis && (
                      <div className="mt-4">
                        <h4 className="text-sm font-semibold text-slate-700 mb-2">
                          Overall Assessment
                        </h4>
                        <p className="text-slate-600 leading-relaxed">
                          {analysisData.overallAnalysis}
                        </p>
                      </div>
                    )}

                    {/* Mandatory Criteria */}
                    {analysisData.criteriaAnalysis?.mandatoryCriteria &&
                      analysisData.criteriaAnalysis.mandatoryCriteria.length >
                        0 && (
                        <div className="mt-6">
                          <h4 className="text-sm font-semibold text-slate-700 mb-3">
                            Mandatory Criteria
                          </h4>
                          <div className="space-y-3">
                            {analysisData.criteriaAnalysis.mandatoryCriteria.map(
                              // eslint-disable-next-line @typescript-eslint/no-explicit-any
                              (criteria: any, idx: number) => (
                                <div
                                  key={idx}
                                  className={`p-4 rounded-lg ${
                                    criteria.matched
                                      ? "border border-slate-200 bg-white"
                                      : "border border-red-500 border-l-4 bg-red-50"
                                  }`}
                                >
                                  <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                      <p className="font-medium text-slate-900">
                                        {criteria.criteria}
                                      </p>
                                      <p className="text-sm text-slate-600 mt-1">
                                        {criteria.evidence}
                                      </p>
                                    </div>
                                    <div className="ml-4 flex items-center gap-2">
                                      <AnalysisBadge
                                        variant={
                                          criteria.matched ? "success" : "error"
                                        }
                                        text={
                                          criteria.matched ? "Met" : "Not Met"
                                        }
                                      />
                                      {criteria.matched ? (
                                        <CheckCircle className="w-5 h-5 text-green-600" />
                                      ) : (
                                        <X className="w-5 h-5 text-red-600" />
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      )}

                    {/* Soft Skills */}
                    {analysisData.criteriaAnalysis?.softSkills &&
                      analysisData.criteriaAnalysis.softSkills.length > 0 && (
                        <div className="mt-6">
                          <h4 className="text-sm font-semibold text-slate-700 mb-3">
                            Soft Skills Assessment
                          </h4>
                          <div className="space-y-3">
                            {analysisData.criteriaAnalysis.softSkills.map(
                              // eslint-disable-next-line @typescript-eslint/no-explicit-any
                              (skill: any, idx: number) => (
                                <div
                                  key={idx}
                                  className={`p-4 rounded-lg border ${getScoreColor(skill.score)}`}
                                >
                                  <div>
                                    <p className="font-medium text-slate-900">
                                      {skill.skill}
                                    </p>
                                    <p className="text-sm text-slate-600 mt-1">
                                      {skill.evidence}
                                    </p>
                                  </div>
                                  <div className="mt-4">
                                    <ScoreBar
                                      label="Score"
                                      percent={skill.score ?? 0}
                                      barColorClass={getBarColor(skill.score)}
                                      badge={
                                        <span className="text-xs font-semibold text-slate-700">
                                          {skill.score}/100
                                        </span>
                                      }
                                    />
                                  </div>
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      )}

                    {/* Red Flags Analysis */}
                    {analysisData.redFlagAnalysis &&
                      analysisData.redFlagAnalysis.length > 0 && (
                        <div className="mt-6">
                          <h4 className="text-sm font-semibold text-slate-700 mb-3">
                            Red Flags Analysis
                          </h4>
                          <div className="space-y-3">
                            {analysisData.redFlagAnalysis.map(
                              // eslint-disable-next-line @typescript-eslint/no-explicit-any
                              (flag: any, idx: number) => (
                                <RedFlagCard
                                  key={idx}
                                  trait={flag.trait}
                                  detected={flag.detected}
                                  evidence={flag.evidence}
                                  severity={flag.severity}
                                />
                              ),
                            )}
                          </div>
                        </div>
                      )}
                  </div>
                ) : (
                  <div className="prose prose-slate max-w-none">
                    <p className="text-slate-700 whitespace-pre-wrap">
                      {app.analysisStatus === "PENDING"
                        ? "The analysis is still running. Refresh this page in a minute."
                        : app.analysisStatus === "FAILED"
                          ? "The analysis didn't finish (or AI analysis isn't configured). Use Re-analyze to try again."
                          : app.analysis}
                    </p>
                  </div>
                )}
              </div>

              {/* Documents */}
              <div className="flex flex-col gap-[1rem] bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900">Documents</h2>
                {app.attachments && app.attachments.length > 0 ? (
                  <div className="space-y-3">
                    {app.attachments.map((attachment) => {
                      // Find AI analysis for this document if it exists
                      // The AI analysis fileName format: "RequirementName - OriginalFileName" for multiple files
                      // or just "RequirementName" for single files
                      const documentAnalysis = analysisData
                        ? analysisData.documentAnalysis?.find(
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            (doc: any) => {
                              // For multiple files: AI analysis uses format "Requirement - FileName"
                              if (
                                attachment.fileName &&
                                attachment.requirementName
                              ) {
                                const expectedName = `${attachment.requirementName} - ${attachment.fileName}`;
                                if (doc.fileName === expectedName) {
                                  return true;
                                }
                              }

                              // For single files: AI analysis uses just the requirement name
                              if (doc.fileName === attachment.requirementName) {
                                return true;
                              }

                              // Fallback: check if the document filename ends with our attachment filename
                              if (
                                attachment.fileName &&
                                doc.fileName &&
                                doc.fileName.endsWith(attachment.fileName)
                              ) {
                                return true;
                              }

                              return false;
                            },
                          )
                        : null;

                      const authenticityScore =
                        documentAnalysis?.authenticityScore;
                      const cardStyles =
                        getDocumentCardStyles(authenticityScore);

                      return (
                        <div
                          key={attachment.id}
                          className={`rounded-lg overflow-hidden ${cardStyles.container}`}
                        >
                          <div className="p-4 space-y-3">
                            {/* Document Header */}
                            <div className="flex items-start justify-between">
                              <div className="flex items-center gap-3 flex-1">
                                <FileText className="w-5 h-5 text-gray-600 flex-shrink-0" />
                                <div className="flex-1">
                                  <p className="font-medium text-slate-900">
                                    {/* Show clean requirement name, with file number for multiple files */}
                                    {attachment.requirementName}
                                    {app.attachments.filter(
                                      (att) =>
                                        att.requirementName ===
                                        attachment.requirementName,
                                    ).length > 1 && (
                                      <span className="text-sm text-slate-500 ml-1">
                                        (File{" "}
                                        {
                                          app.attachments.filter(
                                            (att) =>
                                              att.requirementName ===
                                                attachment.requirementName &&
                                              app.attachments.indexOf(att) <=
                                                app.attachments.indexOf(
                                                  attachment,
                                                ),
                                          ).length
                                        }
                                        )
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>
                              <a
                                href={attachment.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline flex-shrink-0"
                              >
                                View
                                <svg
                                  className="w-4 h-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                  />
                                </svg>
                              </a>
                            </div>

                            {/* Document Analysis */}
                            {documentAnalysis && (
                              <div className="space-y-3 pt-3 border-t border-slate-200">
                                {/* Authenticity Badge */}
                                {documentAnalysis.authenticityScore !==
                                  undefined && (
                                  <DocumentAuthenticityBadge
                                    score={documentAnalysis.authenticityScore}
                                    issues={
                                      documentAnalysis.authenticityIssues || []
                                    }
                                    fileName={attachment.requirementName}
                                  />
                                )}

                                {/* AI Analysis Text */}
                                {(documentAnalysis.analysis ||
                                  documentAnalysis.summary ||
                                  documentAnalysis.findings) && (
                                  <div>
                                    <p className="text-sm font-medium text-slate-700 mb-1">
                                      Analysis
                                    </p>
                                    <p className="text-sm text-slate-600 leading-relaxed">
                                      {documentAnalysis.analysis ||
                                        documentAnalysis.summary ||
                                        documentAnalysis.findings}
                                    </p>
                                  </div>
                                )}

                                {/* Photo Verification (Only if photo was found) */}
                                {documentAnalysis.photoVerification
                                  ?.documentContainsPhoto && (
                                  <div className="p-3 bg-slate-50 rounded border border-slate-200">
                                    <p className="text-xs font-semibold text-slate-700 mb-1.5">
                                      Photo Verification
                                    </p>
                                    <div className="flex items-start gap-2">
                                      <div className="flex-1">
                                        {documentAnalysis.photoVerification
                                          .similarityToApplicant && (
                                          <p className="text-sm">
                                            <span className="font-medium">
                                              Similarity:
                                            </span>{" "}
                                            <span
                                              className={
                                                documentAnalysis
                                                  .photoVerification
                                                  .similarityToApplicant ===
                                                "MATCH"
                                                  ? "text-green-700 font-semibold"
                                                  : documentAnalysis
                                                        .photoVerification
                                                        .similarityToApplicant ===
                                                      "LIKELY_MATCH"
                                                    ? "text-green-600"
                                                    : documentAnalysis
                                                          .photoVerification
                                                          .similarityToApplicant ===
                                                        "MISMATCH"
                                                      ? "text-red-700 font-semibold"
                                                      : "text-yellow-700"
                                              }
                                            >
                                              {documentAnalysis.photoVerification.similarityToApplicant.replace(
                                                "_",
                                                " ",
                                              )}
                                              {documentAnalysis
                                                .photoVerification
                                                .confidence !== undefined &&
                                                ` (${documentAnalysis.photoVerification.confidence}%)`}
                                            </span>
                                          </p>
                                        )}
                                        {documentAnalysis.photoVerification
                                          .concerns?.length > 0 && (
                                          <div className="mt-2">
                                            <p className="text-xs font-medium text-amber-900 mb-1">
                                              Concerns:
                                            </p>
                                            <ul className="list-disc list-inside text-xs text-amber-700 space-y-0.5">
                                              {documentAnalysis.photoVerification.concerns.map(
                                                (
                                                  concern: string,
                                                  i: number,
                                                ) => (
                                                  <li key={i}>{concern}</li>
                                                ),
                                              )}
                                            </ul>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-slate-500">No documents uploaded</p>
                )}
              </div>

              {/* Conclusion - Rendered last after Documents */}
              {analysisData && analysisData.conclusion && (
                <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                  <h4 className="text-lg font-bold text-slate-900 mb-4">
                    Conclusion
                  </h4>
                  <p className="text-slate-700 leading-relaxed">
                    {analysisData.conclusion}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Status Controls - Fixed at bottom */}
        <div className="mt-8">
          <ApplicantStatusControls
            applicationId={applicantId}
            initialStatus={app.status}
            isArchived={!!app.batchId}
          />
        </div>
      </div>
    </>
  );
}
