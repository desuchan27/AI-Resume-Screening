"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { ScoreBar } from "@/components/ui/score-bar";

interface DocumentAuthenticityBadgeProps {
  score: number;
  issues?: string[];
  fileName: string;
}

export function DocumentAuthenticityBadge({
  score,
  issues = [],
  fileName,
}: DocumentAuthenticityBadgeProps) {
  const [showIssues, setShowIssues] = useState(false);

  // Determine color and label based on score
  const getScoreConfig = (score: number) => {
    if (score >= 90) {
      return {
        label: "Excellent",
        badgeClass: "bg-white text-green-700 border border-green-300",
        barColor: "bg-green-500",
      };
    } else if (score >= 70) {
      return {
        label: "Good",
        badgeClass: "bg-white text-green-700 border border-green-300",
        barColor: "bg-green-500",
      };
    } else if (score >= 50) {
      return {
        label: "Questionable",
        badgeClass: "bg-white text-amber-700 border border-amber-300",
        barColor: "bg-amber-500",
      };
    } else {
      return {
        label: "Poor",
        badgeClass: "bg-red-100 text-red-800 border border-red-200",
        barColor: "bg-red-500",
      };
    }
  };

  const config = getScoreConfig(score);

  return (
    <div className="space-y-2">
      {/* Score Badge and Progress Bar */}
      <ScoreBar
        label="Authenticity Score"
        percent={score}
        barColorClass={config.barColor}
        badge={
          <span className={`text-xs font-semibold px-2 py-0.5 rounded ${config.badgeClass}`}>
            {score}/100 • {config.label}
          </span>
        }
      />

      {/* Authenticity Issues */}
      {issues && issues.length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setShowIssues(!showIssues)}
            className="flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors"
          >
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <span>Authenticity Issues ({issues.length})</span>
            {showIssues ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showIssues && (
            <ul className="mt-2 space-y-1 pl-6">
              {issues.map((issue, idx) => (
                <li
                  key={idx}
                  className="text-sm text-slate-600 list-disc leading-relaxed"
                >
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
