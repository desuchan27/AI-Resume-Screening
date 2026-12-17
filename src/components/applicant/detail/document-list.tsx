import { DocumentAuthenticityBadge } from "@/components/applicant/document-authenticity-badge";
import { documentCardStyles } from "@/lib/score-styles";
import { type getApplicationDetail } from "@/server/data/applications";
import { FileText } from "lucide-react";

type ApplicationDetail = NonNullable<Awaited<ReturnType<typeof getApplicationDetail>>>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- stored AI results have had several shapes; typing them is follow-up work
export function DocumentList({ app, analysisData }: { app: ApplicationDetail; analysisData: any }) {
  return (
    <div className="flex flex-col gap-[1rem] rounded-lg border border-slate-200 bg-white p-[2rem]">
      <h2 className="text-xl font-bold text-slate-900">Documents</h2>
      {app.attachments && app.attachments.length > 0 ? (
        <div className="space-y-3">
          {app.attachments.map((attachment) => {
            // The AI analysis fileName format: "RequirementName - OriginalFileName" for multiple files
            // or just "RequirementName" for single files
            const documentAnalysis = analysisData
              ? analysisData.documentAnalysis?.find(
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- items of the untyped stored AI result
                  (doc: any) => {
                    // For multiple files: AI analysis uses format "Requirement - FileName"
                    if (attachment.fileName && attachment.requirementName) {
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

            const authenticityScore = documentAnalysis?.authenticityScore;
            const cardStyles = documentCardStyles(authenticityScore);

            return (
              <div
                key={attachment.id}
                className={`overflow-hidden rounded-lg ${cardStyles.container}`}
              >
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex flex-1 items-center gap-3">
                      <FileText className="h-5 w-5 flex-shrink-0 text-gray-600" />
                      <div className="flex-1">
                        <p className="font-medium text-slate-900">
                          {/* Show clean requirement name, with file number for multiple files */}
                          {attachment.requirementName}
                          {app.attachments.filter(
                            (att) => att.requirementName === attachment.requirementName,
                          ).length > 1 && (
                            <span className="ml-1 text-sm text-slate-500">
                              (File{" "}
                              {
                                app.attachments.filter(
                                  (att) =>
                                    att.requirementName === attachment.requirementName &&
                                    app.attachments.indexOf(att) <=
                                      app.attachments.indexOf(attachment),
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
                      className="inline-flex flex-shrink-0 items-center gap-2 px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      View
                      <svg
                        className="h-4 w-4"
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

                  {documentAnalysis && (
                    <div className="space-y-3 border-t border-slate-200 pt-3">
                      {documentAnalysis.authenticityScore !== undefined && (
                        <DocumentAuthenticityBadge
                          score={documentAnalysis.authenticityScore}
                          issues={documentAnalysis.authenticityIssues || []}
                          fileName={attachment.requirementName}
                        />
                      )}

                      {(documentAnalysis.analysis ||
                        documentAnalysis.summary ||
                        documentAnalysis.findings) && (
                        <div>
                          <p className="mb-1 text-sm font-medium text-slate-700">Analysis</p>
                          <p className="text-sm leading-relaxed text-slate-600">
                            {documentAnalysis.analysis ||
                              documentAnalysis.summary ||
                              documentAnalysis.findings}
                          </p>
                        </div>
                      )}

                      {/* Photo Verification (Only if photo was found) */}
                      {documentAnalysis.photoVerification?.documentContainsPhoto && (
                        <div className="rounded border border-slate-200 bg-slate-50 p-3">
                          <p className="mb-1.5 text-xs font-semibold text-slate-700">
                            Photo Verification
                          </p>
                          <div className="flex items-start gap-2">
                            <div className="flex-1">
                              {documentAnalysis.photoVerification.similarityToApplicant && (
                                <p className="text-sm">
                                  <span className="font-medium">Similarity:</span>{" "}
                                  <span
                                    className={
                                      documentAnalysis.photoVerification.similarityToApplicant ===
                                      "MATCH"
                                        ? "font-semibold text-green-700"
                                        : documentAnalysis.photoVerification
                                              .similarityToApplicant === "LIKELY_MATCH"
                                          ? "text-green-600"
                                          : documentAnalysis.photoVerification
                                                .similarityToApplicant === "MISMATCH"
                                            ? "font-semibold text-red-700"
                                            : "text-yellow-700"
                                    }
                                  >
                                    {documentAnalysis.photoVerification.similarityToApplicant.replace(
                                      "_",
                                      " ",
                                    )}
                                    {documentAnalysis.photoVerification.confidence !== undefined &&
                                      ` (${documentAnalysis.photoVerification.confidence}%)`}
                                  </span>
                                </p>
                              )}
                              {documentAnalysis.photoVerification.concerns?.length > 0 && (
                                <div className="mt-2">
                                  <p className="mb-1 text-xs font-medium text-amber-900">
                                    Concerns:
                                  </p>
                                  <ul className="list-inside list-disc space-y-0.5 text-xs text-amber-700">
                                    {documentAnalysis.photoVerification.concerns.map(
                                      (concern: string, i: number) => (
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
  );
}
