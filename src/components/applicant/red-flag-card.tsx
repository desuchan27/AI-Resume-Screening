import { AlertCircle, CheckCircle, XCircle } from "lucide-react";

interface RedFlagCardProps {
  trait: string;
  detected: boolean;
  evidence: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
}

export function RedFlagCard({
  trait,
  detected,
  evidence,
  severity,
}: RedFlagCardProps) {
  // Determine styling based on severity and detection
  const getSeverityConfig = () => {
    if (!detected) {
      return {
        bgColor: "bg-green-50",
        borderColor: "border-green-200",
        badgeColor: "bg-green-100 text-green-800",
        icon: <CheckCircle className="w-5 h-5 text-green-600" />,
        severityLabel: "Not Detected",
      };
    }

    switch (severity) {
      case "HIGH":
        return {
          bgColor: "bg-red-50",
          borderColor: "border-red-300",
          badgeColor: "bg-red-100 text-red-800",
          icon: <XCircle className="w-5 h-5 text-red-600" />,
          severityLabel: "HIGH",
        };
      case "MEDIUM":
        return {
          bgColor: "bg-yellow-50",
          borderColor: "border-yellow-300",
          badgeColor: "bg-yellow-100 text-yellow-800",
          icon: <AlertCircle className="w-5 h-5 text-yellow-600" />,
          severityLabel: "MEDIUM",
        };
      case "LOW":
        return {
          bgColor: "bg-blue-50",
          borderColor: "border-blue-300",
          badgeColor: "bg-blue-100 text-blue-800",
          icon: <AlertCircle className="w-5 h-5 text-blue-600" />,
          severityLabel: "LOW",
        };
      default:
        return {
          bgColor: "bg-slate-50",
          borderColor: "border-slate-300",
          badgeColor: "bg-slate-100 text-slate-800",
          icon: <AlertCircle className="w-5 h-5 text-slate-600" />,
          severityLabel: severity,
        };
    }
  };

  const config = getSeverityConfig();

  return (
    <div
      className={`p-4 rounded-lg border-l-4 ${config.bgColor} ${config.borderColor}`}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className="flex-shrink-0 mt-0.5">{config.icon}</div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3 mb-2">
            <h4 className="font-medium text-slate-900 leading-tight">
              {trait}
            </h4>
            <span
              className={`flex-shrink-0 px-2 py-1 text-xs font-semibold rounded ${config.badgeColor}`}
            >
              {config.severityLabel}
            </span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">{evidence}</p>
        </div>
      </div>
    </div>
  );
}
