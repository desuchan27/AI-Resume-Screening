import { getApplicationById } from "@/server/application";
import { getJobBySlug } from "@/server/job";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  User,
  Mail,
  Phone,
  Calendar,
  FileText,
} from "lucide-react";
import { SetBreadcrumb } from "@/components/ui/set-breadcrumb";
import { ApplicantStatusControls } from "@/components/applicant/applicant-status-controls";
import { ApplicationStatusBadge } from "@/components/ui/application-status-badge";
import { ScoreCircle } from "@/components/ui/score-circle";
import Separator from "@/components/layout/separator";
import { DocumentAuthenticityBadge } from "@/components/applicant/document-authenticity-badge";
import { RedFlagCard } from "@/components/applicant/red-flag-card";
import { AISummaryStats } from "@/components/applicant/ai-summary-stats";

export default async function ApplicantDetailPage({
  params,
}: {
  params: Promise<{ slug: string; applicantId: string }>;
}) {
  const { slug, applicantId } = await params;

  // Fetch job and application data
  const [jobResult, applicationResult] = await Promise.all([
    getJobBySlug(slug),
    getApplicationById(applicantId),
  ]);

  if (!jobResult.success || !jobResult.job) {
    notFound();
  }

  if (!applicationResult.success || !applicationResult.application) {
    notFound();
  }

  const job = jobResult.job;
  const app = applicationResult.application;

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
                  href={`/recruitment/${slug}`}
                  className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 transition-colors w-fit hover:border-b"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back to Applicants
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
                    <a
                      href={`mailto:${app.email}`}
                      className="hover:text-slate-900 break-all"
                    >
                      {app.email}
                    </a>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <Phone className="w-5 h-5 flex-shrink-0" />
                    <a
                      href={`tel:${app.phone}`}
                      className="hover:text-slate-900"
                    >
                      {app.phone}
                    </a>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <Calendar className="w-5 h-5 flex-shrink-0" />
                    <span>Applied {formatDate(app.submittedAt)}</span>
                  </div>
                </div>

                <Separator />

                {/* AI Score */}
                {app.grade !== null && app.grade !== undefined && (
                  <div className="flex flex-col gap-[1rem]">
                    <h3 className="text-sm font-medium text-slate-600 mb-4 text-center">
                      AI Assessment
                    </h3>
                    <div className="flex justify-center">
                      <ScoreCircle score={app.grade} label={app.gradeLabel} />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column - Details */}
            <div className="lg:col-span-2 space-y-6">
              {/* Personal Information */}
              <div className="flex flex-col gap-[1rem] bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-4">
                  Personal Information
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      First Name
                    </label>
                    <p className="text-slate-900">{app.firstName}</p>
                  </div>
                  {app.middleInitial && (
                    <div>
                      <label className="text-sm font-medium text-slate-600">
                        Middle Initial
                      </label>
                      <p className="text-slate-900">{app.middleInitial}</p>
                    </div>
                  )}
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Last Name
                    </label>
                    <p className="text-slate-900">{app.lastName}</p>
                  </div>
                </div>
              </div>

              {/* Application Responses */}
              <div className="flex flex-col gap-[1rem] bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-[0.5rem]">
                  Application Responses
                </h2>
                <div className="flex flex-col gap-[1rem]">
                  <div className="flex flex-col md:flex-row gap-[1rem] gap-x-[1.5rem]">
                    <div>
                      <label className="text-sm font-medium text-slate-600">
                        Willing to be assigned in Butuan?
                      </label>
                      <p className="text-slate-900">
                        {app.willingToBeAssignedInButuan}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-slate-600">
                        Willing to start ASAP?
                      </label>
                      <p className="text-slate-900">
                        {String(app.willingToStartASAP)}
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Why should we hire you?
                    </label>
                    <p className="text-slate-900 whitespace-pre-wrap">
                      {String(app.whyShouldWeHireYou)}
                    </p>
                  </div>
                </div>
              </div>

              {/* AI Analysis */}
              <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-6">
                  AI Analysis
                </h2>
                
                {app.analysisResultJson ? (
                  <div className="space-y-6">
                    {/* AI Summary Stats */}
                    {(() => {
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const result = app.analysisResultJson as any;
                      const documentAnalysis = result.documentAnalysis || [];
                      const redFlagAnalysis = result.redFlagAnalysis || [];
                      
                      const avgAuthenticityScore = documentAnalysis.length > 0
                        ? documentAnalysis.reduce((sum: number, doc: any) => sum + (doc.authenticityScore || 0), 0) / documentAnalysis.length
                        : undefined;
                      
                      const redFlagsDetected = redFlagAnalysis.filter((flag: any) => flag.detected).length;
                      const highSeverityFlags = redFlagAnalysis.filter((flag: any) => flag.detected && flag.severity === "HIGH").length;

                      return (
                        <AISummaryStats
                          overallScore={result.score || 0}
                          totalDocuments={documentAnalysis.length}
                          averageAuthenticityScore={avgAuthenticityScore}
                          redFlagsDetected={redFlagsDetected}
                          highSeverityFlags={highSeverityFlags}
                        />
                      );
                    })()}
                  </div>
                ) : null}
                
                {app.analysisResultJson ? (
                  <div className="space-y-6">
                    {/* Title and Status */}
                    {(() => {
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const result = app.analysisResultJson as any;
                      return (
                        <>
                          {result.status && (
                             <div className="mb-2">
                                <span className={`px-3 py-1 text-sm font-bold rounded-full ${
                                    result.status === "QUALIFIED" ? "bg-green-100 text-green-700" :
                                    result.status === "UNQUALIFIED" ? "bg-red-100 text-red-700" :
                                    "bg-yellow-100 text-yellow-700"
                                }`}>
                                    {result.status}
                                </span>
                             </div>
                          )}

                          {result.title && (
                            <div>
                              <h3 className="text-lg font-semibold text-slate-900">
                                {result.title}
                              </h3>
                              {result.description && (
                                <p className="text-slate-600 mt-2">
                                  {result.description}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Overall Analysis */}
                          {result.overallAnalysis && (
                            <div className="mt-4">
                              <h4 className="text-sm font-semibold text-slate-700 mb-2">
                                Overall Assessment
                              </h4>
                              <p className="text-slate-600 leading-relaxed">
                                {result.overallAnalysis}
                              </p>
                            </div>
                          )}

                          {/* Mandatory Criteria */}
                          {result.criteriaAnalysis?.mandatoryCriteria && 
                           result.criteriaAnalysis.mandatoryCriteria.length > 0 && (
                            <div className="mt-6">
                              <h4 className="text-sm font-semibold text-slate-700 mb-3">
                                Mandatory Criteria
                              </h4>
                              <div className="space-y-3">
                                {result.criteriaAnalysis.mandatoryCriteria.map(
                                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                  (criteria: any, idx: number) => (
                                    <div
                                      key={idx}
                                      className={`p-4 rounded-lg border-l-4 ${
                                        criteria.matched
                                          ? "bg-green-50 border-green-500"
                                          : "bg-red-50 border-red-500"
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
                                          <span
                                            className={`px-2 py-1 text-xs font-medium rounded ${
                                              criteria.matched
                                                ? "bg-green-100 text-green-700"
                                                : "bg-red-100 text-red-700"
                                            }`}
                                          >
                                            {criteria.matched ? "✓ Met" : "✗ Not Met"}
                                          </span>
                                          {criteria.confidence !== undefined && (
                                            <span className="text-xs text-slate-500">
                                              {Math.round(criteria.confidence * 100)}%
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                          {/* Soft Skills */}
                          {result.criteriaAnalysis?.softSkills && 
                           result.criteriaAnalysis.softSkills.length > 0 && (
                            <div className="mt-6">
                              <h4 className="text-sm font-semibold text-slate-700 mb-3">
                                Soft Skills Assessment
                              </h4>
                              <div className="space-y-3">
                                {result.criteriaAnalysis.softSkills.map(
                                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                  (skill: any, idx: number) => (
                                    <div
                                      key={idx}
                                      className="p-4 bg-slate-50 rounded-lg"
                                    >
                                      <div className="flex items-start justify-between">
                                        <div className="flex-1">
                                          <p className="font-medium text-slate-900">
                                            {skill.skill}
                                          </p>
                                          <p className="text-sm text-slate-600 mt-1">
                                            {skill.evidence}
                                          </p>
                                        </div>
                                        <div className="ml-4">
                                          <div className="flex items-center gap-2">
                                            <span className="text-lg font-bold text-slate-900">
                                              {skill.score}
                                            </span>
                                            <span className="text-sm text-slate-500">
                                              / 100
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                          {/* Red Flags Analysis */}
                          {result.redFlagAnalysis && result.redFlagAnalysis.length > 0 && (
                            <div className="mt-6">
                              <h4 className="text-sm font-semibold text-slate-700 mb-3">
                                Red Flags Analysis
                              </h4>
                              <div className="space-y-3">
                                {result.redFlagAnalysis.map(
                                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                  (flag: any, idx: number) => (
                                    <RedFlagCard
                                      key={idx}
                                      trait={flag.trait}
                                      detected={flag.detected}
                                      evidence={flag.evidence}
                                      severity={flag.severity}
                                    />
                                  )
                                )}
                              </div>
                            </div>
                          )}


                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="prose prose-slate max-w-none">
                    <p className="text-slate-700 whitespace-pre-wrap">
                      {app.analysis}
                    </p>
                  </div>
                )}
              </div>

              {/* Documents */}
              <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-4">
                  Documents
                </h2>
                {app.attachments && app.attachments.length > 0 ? (
                  <div className="space-y-3">
                    {app.attachments.map((attachment, index) => {
                      // Find AI analysis for this document if it exists
                      const documentAnalysis = app.analysisResultJson
                        ? (() => {
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            const result = app.analysisResultJson as any;
                            return result.documentAnalysis?.find(
                              // eslint-disable-next-line @typescript-eslint/no-explicit-any
                              (doc: any) =>
                                doc.documentType === attachment.requirementName ||
                                doc.fileName === attachment.requirementName ||
                                doc.fileName === attachment.fileName ||
                                doc.documentIndex === index
                            );
                          })()
                        : null;

                      return (
                        <div
                          key={attachment.id}
                          className="border border-slate-200 rounded-lg overflow-hidden"
                        >
                          <div className="p-4 space-y-3">
                            {/* Document Header */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3 flex-1">
                                <FileText className="w-5 h-5 text-slate-400 flex-shrink-0" />
                                <div className="flex-1">
                                  <p className="font-medium text-slate-900">
                                    {attachment.requirementName}
                                  </p>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {attachment.fileName}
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
                                {documentAnalysis.authenticityScore !== undefined && (
                                  <DocumentAuthenticityBadge
                                    score={documentAnalysis.authenticityScore}
                                    issues={documentAnalysis.authenticityIssues || []}
                                    fileName={attachment.requirementName}
                                  />
                                )}

                                {/* AI Analysis Text */}
                                {(documentAnalysis.analysis || documentAnalysis.summary || documentAnalysis.findings) && (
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
                                {documentAnalysis.photoVerification?.documentContainsPhoto && (
                                  <div className="p-3 bg-slate-50 rounded border border-slate-200">
                                    <p className="text-xs font-semibold text-slate-700 mb-1.5">
                                      Photo Verification
                                    </p>
                                    <div className="flex items-start gap-2">
                                      <div className="flex-1">
                                        {documentAnalysis.photoVerification.similarityToApplicant && (
                                          <p className="text-sm">
                                            <span className="font-medium">Similarity:</span>{' '}
                                            <span className={
                                              documentAnalysis.photoVerification.similarityToApplicant === 'MATCH'
                                                ? 'text-green-700 font-semibold'
                                                : documentAnalysis.photoVerification.similarityToApplicant === 'LIKELY_MATCH'
                                                ? 'text-green-600'
                                                : documentAnalysis.photoVerification.similarityToApplicant === 'MISMATCH'
                                                ? 'text-red-700 font-semibold'
                                                : 'text-yellow-700'
                                            }>
                                              {documentAnalysis.photoVerification.similarityToApplicant.replace('_', ' ')}
                                              {documentAnalysis.photoVerification.confidence !== undefined && 
                                                ` (${documentAnalysis.photoVerification.confidence}%)`
                                              }
                                            </span>
                                          </p>
                                        )}
                                        {documentAnalysis.photoVerification.concerns?.length > 0 && (
                                          <div className="mt-2">
                                            <p className="text-xs font-medium text-amber-900 mb-1">Concerns:</p>
                                            <ul className="list-disc list-inside text-xs text-amber-700 space-y-0.5">
                                              {documentAnalysis.photoVerification.concerns.map((concern: string, i: number) => (
                                                <li key={i}>{concern}</li>
                                              ))}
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
              {app.analysisResultJson && (() => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const result = app.analysisResultJson as any;
                if (result.conclusion) {
                  return (
                    <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                      <h4 className="text-lg font-bold text-slate-900 mb-4">
                        Conclusion
                      </h4>
                      <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                        <p className="text-slate-700 leading-relaxed">
                          {result.conclusion}
                        </p>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}
            </div>
          </div>
        </div>

        {/* Status Controls - Fixed at bottom */}
        <div className="mt-8">
          <ApplicantStatusControls
            applicationId={applicantId}
            initialStatus={app.status}
          />
        </div>
      </div>
    </>
  );
}
