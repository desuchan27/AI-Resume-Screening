import { normalizeFieldKey } from "@/lib/form-fields";
import { ApplicantMessageButton } from "@/components/applicant/applicant-message-button";
import { ApplicantStatusControls } from "@/components/applicant/applicant-status-controls";
import { AnalysisSection } from "@/components/applicant/detail/analysis-section";
import { DocumentList } from "@/components/applicant/detail/document-list";
import { InterviewDetails } from "@/components/applicant/interview-details";
import { Separator } from "@/components/ui/separator";
import { ApplicationStatusBadge } from "@/components/application/application-status-badge";
import { SawMcdmFormulaModalButton } from "@/components/screening/saw-mcdm-formula-modal-button";
import { ScoreBar } from "@/components/screening/score-bar";
import { SetBreadcrumb } from "@/components/layout/set-breadcrumb";

import { findFirstStringByPattern,formatResponseValue } from "@/lib/application-responses";
import { formatBatchUrl } from "@/lib/batch-url";
import { clampScore,scoreBarColor } from "@/lib/score-styles";
import { getApplicationDetail } from "@/server/data/applications";
import { getInterviewForApplication } from "@/server/data/interviews";
import { getJobBySlug } from "@/server/data/jobs";
import {
Calendar,
ChevronLeft,
Mail,
Phone,
ShieldCheck,
User
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function ApplicantDetailPage({
  params,
}: {
  params: Promise<{ slug: string; applicantId: string }>;
}) {
  const { slug, applicantId: rawApplicantId } = await params;
  const applicantId = decodeURIComponent(rawApplicantId).split(":")[0].trim();

  const [job, app, interview] = await Promise.all([
    getJobBySlug(slug),
    getApplicationDetail(applicantId),
    getInterviewForApplication(applicantId),
  ]);
  if (!job || !app) notFound();

  // Guard against URL tampering/mismatched slugs.
  if (app.jobPostingId && app.jobPostingId !== job.id) {
    notFound();
  }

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

  const overallBarColorClass = scoreBarColor(overallScore);

  const hasAIAssessmentBars = overallScore !== null || qualificationScoreRows.length > 0;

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
                              barColorClass={scoreBarColor(row.score)}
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
                    interview={interview}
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
              <AnalysisSection app={app} analysisData={analysisData} aiSummaryStats={aiSummaryStats} />

              {/* Documents */}
              <DocumentList app={app} analysisData={analysisData} />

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
