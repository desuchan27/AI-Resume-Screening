import { DocumentAuthenticityBadge } from "@/components/applicant/document-authenticity-badge";
import { documentCardStyles } from "@/lib/score-styles";
import { getApplicationDetail } from "@/server/data/applications";
import {
FileText
} from "lucide-react";

type ApplicationDetail = NonNullable<Awaited<ReturnType<typeof getApplicationDetail>>>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the stored AI result JSON is untyped until ARCH-06
export function DocumentList({ app, analysisData }: { app: ApplicationDetail; analysisData: any }) {
  return (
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
              documentCardStyles(authenticityScore);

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
  );
}
