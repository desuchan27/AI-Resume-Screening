import { AlertCircle, CheckCircle, Flag } from "lucide-react";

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
        containerClass: "bg-white border border-slate-200",
        badgeClass: "bg-white text-slate-700 border border-slate-300",
        icon: <CheckCircle className="w-5 h-5 text-green-600" />,
        severityLabel: "Not Detected",
      };
    }

    switch (severity) {
      case "HIGH":
        return {
          containerClass: "bg-red-50 border border-red-300",
          badgeClass: "bg-red-100 text-red-800",
          icon: <Flag className="w-5 h-5 text-red-600" />,
          severityLabel: "HIGH",
        };
      case "MEDIUM":
        return {
          containerClass: "bg-white border border-amber-300",
          badgeClass: "bg-white text-amber-800 border border-amber-300",
          icon: <AlertCircle className="w-5 h-5 text-amber-600" />,
          severityLabel: "MEDIUM",
        };
      case "LOW":
        return {
          containerClass: "bg-white border border-amber-200",
          badgeClass: "bg-white text-amber-700 border border-amber-300",
          icon: <AlertCircle className="w-5 h-5 text-amber-500" />,
          severityLabel: "LOW",
        };
      default:
        return {
          containerClass: "bg-slate-50 border border-slate-300",
          badgeClass: "bg-slate-100 text-slate-800",
          icon: <AlertCircle className="w-5 h-5 text-slate-600" />,
          severityLabel: severity,
        };
    }
  };

  const config = getSeverityConfig();

  return (
    <div className={`p-4 rounded-lg ${config.containerClass}`}>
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
              className={`flex-shrink-0 px-2 py-1 text-xs font-semibold rounded ${config.badgeClass}`}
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
