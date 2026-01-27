"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";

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
        color: "bg-green-100 text-green-800 border-green-300",
        label: "Excellent",
        barColor: "bg-green-500",
      };
    } else if (score >= 70) {
      return {
        color: "bg-blue-100 text-blue-800 border-blue-300",
        label: "Good",
        barColor: "bg-blue-500",
      };
    } else if (score >= 50) {
      return {
        color: "bg-yellow-100 text-yellow-800 border-yellow-300",
        label: "Questionable",
        barColor: "bg-yellow-500",
      };
    } else {
      return {
        color: "bg-red-100 text-red-800 border-red-300",
        label: "Poor",
        barColor: "bg-red-500",
      };
    }
  };

  const config = getScoreConfig(score);

  return (
    <div className="space-y-2">
      {/* Score Badge and Progress Bar */}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-slate-600">
              Authenticity Score
            </span>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${config.color}`}>
              {score}/100 • {config.label}
            </span>
          </div>
          {/* Progress Bar */}
          <div className="w-full bg-slate-200 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${config.barColor}`}
              style={{ width: `${score}%` }}
            />
          </div>
        </div>
      </div>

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
