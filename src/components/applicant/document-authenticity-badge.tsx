"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { ScoreBar } from "@/components/screening/score-bar";
import { AnalysisBadge } from "@/components/screening/analysis-badge";

interface DocumentAuthenticityBadgeProps {
  score: number;
  issues?: string[];
  fileName: string;
}

export function DocumentAuthenticityBadge({ score, issues = [] }: DocumentAuthenticityBadgeProps) {
  const [showIssues, setShowIssues] = useState(false);

  const getScoreConfig = (score: number) => {
    if (score >= 90) {
      return {
        label: "Excellent",
        variant: "success" as const,
        barColor: "bg-green-500",
      };
    } else if (score >= 70) {
      return {
        label: "Good",
        variant: "success" as const,
        barColor: "bg-green-500",
      };
    } else if (score >= 50) {
      return {
        label: "Questionable",
        variant: "warning" as const,
        barColor: "bg-amber-500",
      };
    } else {
      return {
        label: "Poor",
        variant: "error" as const,
        barColor: "bg-red-500",
      };
    }
  };

  const config = getScoreConfig(score);

  return (
    <div className="space-y-2">
      <ScoreBar
        label="Authenticity Score"
        percent={score}
        barColorClass={config.barColor}
        badge={<AnalysisBadge variant={config.variant} text={`${score}/100 • ${config.label}`} />}
      />

      {issues && issues.length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setShowIssues(!showIssues)}
            className="flex items-center gap-2 text-sm font-medium text-slate-700 transition-colors hover:text-slate-900"
          >
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Authenticity Issues ({issues.length})</span>
            {showIssues ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showIssues && (
            <ul className="mt-2 space-y-1 pl-6">
              {issues.map((issue, idx) => (
                <li key={idx} className="list-disc text-sm leading-relaxed text-slate-600">
                  {issue}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
