import type { ComponentProps } from "react";
import { AISummaryStats } from "@/components/applicant/ai-summary-stats";
import { RedFlagCard } from "@/components/applicant/red-flag-card";
import { AnalysisBadge } from "@/components/screening/analysis-badge";
import { ScoreBar } from "@/components/screening/score-bar";
import { scoreBarColor,scoreCardColor } from "@/lib/score-styles";
import { type getApplicationDetail } from "@/server/data/applications";
import {
CheckCircle,
X
} from "lucide-react";

type ApplicationDetail = NonNullable<Awaited<ReturnType<typeof getApplicationDetail>>>;

export function AnalysisSection({
  app,
  analysisData,
  aiSummaryStats,
}: {
  app: ApplicationDetail;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- stored AI results have had several shapes; typing them is follow-up work
  analysisData: any;
  aiSummaryStats: ComponentProps<typeof AISummaryStats> | null;
}) {
  return (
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

          {analysisData.criteriaAnalysis?.mandatoryCriteria &&
            analysisData.criteriaAnalysis.mandatoryCriteria.length >
              0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-slate-700 mb-3">
                  Mandatory Criteria
                </h4>
                <div className="space-y-3">
                  {analysisData.criteriaAnalysis.mandatoryCriteria.map(
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- items of the untyped stored AI result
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

          {analysisData.criteriaAnalysis?.softSkills &&
            analysisData.criteriaAnalysis.softSkills.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-slate-700 mb-3">
                  Soft Skills Assessment
                </h4>
                <div className="space-y-3">
                  {analysisData.criteriaAnalysis.softSkills.map(
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- items of the untyped stored AI result
                    (skill: any, idx: number) => (
                      <div
                        key={idx}
                        className={`p-4 rounded-lg border ${scoreCardColor(skill.score)}`}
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
                            barColorClass={scoreBarColor(skill.score)}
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

          {analysisData.redFlagAnalysis &&
            analysisData.redFlagAnalysis.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-slate-700 mb-3">
                  Red Flags Analysis
                </h4>
                <div className="space-y-3">
                  {analysisData.redFlagAnalysis.map(
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- items of the untyped stored AI result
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
  );
}
