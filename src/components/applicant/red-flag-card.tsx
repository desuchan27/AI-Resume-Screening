import { CheckCircle, X } from "lucide-react";
import { AnalysisBadge } from "@/components/screening/analysis-badge";

interface RedFlagCardProps {
  trait: string;
  detected: boolean;
  evidence: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
}

export function RedFlagCard({ trait, detected, evidence, severity }: RedFlagCardProps) {
  const getConfig = () => {
    if (!detected) {
      return {
        containerClass: "border border-slate-200 bg-white",
        icon: <CheckCircle className="h-5 w-5 text-green-600" />,
        badgeVariant: "success" as const,
        badgeText: "Not Detected",
      };
    }

    // All detected flags use red styling to indicate issues
    return {
      containerClass: "border border-red-500 border-l-4 bg-red-50",
      icon: <X className="h-5 w-5 text-red-600" />,
      badgeVariant: "error" as const,
      badgeText: severity,
    };
  };

  const config = getConfig();

  return (
    <div className={`rounded-lg p-4 ${config.containerClass}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="font-medium text-slate-900">{trait}</p>
          <p className="mt-1 text-sm text-slate-600">{evidence}</p>
        </div>
        <div className="ml-4 flex items-center gap-2">
          <AnalysisBadge variant={config.badgeVariant} text={config.badgeText} />
          {config.icon}
        </div>
      </div>
    </div>
  );
}
