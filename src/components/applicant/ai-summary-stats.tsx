import { FileCheck, Flag, Shield, TrendingUp } from "lucide-react";

interface AISummaryStatsProps {
  overallScore: number;
  totalDocuments: number;
  averageAuthenticityScore?: number;
  redFlagsDetected: number;
  highSeverityFlags: number;
}

export function AISummaryStats({
  overallScore,
  totalDocuments,
  averageAuthenticityScore,
  redFlagsDetected,
  highSeverityFlags,
}: AISummaryStatsProps) {
  const stats = [
    {
      label: "Overall Score",
      value: `${overallScore}/100`,
      icon: <TrendingUp className="h-5 w-5" />,
      color:
        overallScore >= 70
          ? "text-green-600"
          : overallScore >= 50
            ? "text-yellow-600"
            : "text-red-600",
      bgColor:
        overallScore >= 70 ? "bg-green-50" : overallScore >= 50 ? "bg-yellow-50" : "bg-red-50",
    },
    {
      label: "Documents Analyzed",
      value: totalDocuments,
      icon: <FileCheck className="h-5 w-5" />,
      color: "text-slate-900",
      bgColor: "bg-slate-50",
    },
    ...(averageAuthenticityScore !== undefined
      ? [
          {
            label: "Average Authenticity",
            value: `${Math.round(averageAuthenticityScore)}/100`,
            icon: <Shield className="h-5 w-5" />,
            color:
              averageAuthenticityScore >= 70
                ? "text-green-600"
                : averageAuthenticityScore >= 50
                  ? "text-yellow-600"
                  : "text-red-600",
            bgColor:
              averageAuthenticityScore >= 70
                ? "bg-green-50"
                : averageAuthenticityScore >= 50
                  ? "bg-yellow-50"
                  : "bg-red-50",
          },
        ]
      : []),
    {
      label: "Red Flags",
      value: redFlagsDetected,
      annotation: highSeverityFlags > 0 ? `${highSeverityFlags} high` : undefined,
      icon: <Flag className="h-5 w-5" />,
      color:
        highSeverityFlags > 0
          ? "text-red-600"
          : redFlagsDetected > 0
            ? "text-yellow-600"
            : "text-green-600",
      bgColor:
        highSeverityFlags > 0 ? "bg-red-50" : redFlagsDetected > 0 ? "bg-yellow-50" : "bg-green-50",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-[0.5rem] md:grid-cols-4">
      {stats.map((stat, idx) => (
        <div key={idx} className={`rounded-lg p-4 ${stat.bgColor}`}>
          <div className="flex flex-col items-start gap-[0.5rem]">
            <p className="text-xs font-medium text-slate-600">{stat.label}</p>
            <div className={`flex flex-row items-center gap-[0.5rem] ${stat.color}`}>
              {stat.icon}{" "}
              <p className={`text-lg font-bold ${stat.color}`}>
                {stat.value}
                {stat.annotation && (
                  <span className="ml-1 text-xs font-medium text-slate-600">
                    ({stat.annotation})
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
