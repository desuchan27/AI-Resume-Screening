import {
  APPLICATION_STATUS_CONFIG,
  ApplicationStatus,
} from "@/lib/application-status-config";

type ApplicationStatusBadgeProps = {
  status: ApplicationStatus;
  variant?: "default" | "dot" | "profile";
};

export function ApplicationStatusBadge({
  status,
  variant = "default",
}: ApplicationStatusBadgeProps) {
  const config = APPLICATION_STATUS_CONFIG[status];

  if (variant === "profile") {
    const borderClass =
      "borderColor" in config ? config.borderColor : "border-slate-200";
    return (
      <div
        className={`inline-flex items-center gap-2 px-3 py-1.5 bg-white border ${borderClass} rounded-lg`}
      >
        <div className={`w-2.5 h-2.5 rounded-full ${config.bgColor}`} />
        <span className="text-sm font-medium text-slate-900">
          {config.label.toUpperCase()}
        </span>
      </div>
    );
  }

  if (variant === "dot") {
    return (
      <div className="flex items-center gap-2">
        <div className={`w-2.5 h-2.5 rounded-full ${config.bgColor}`} />
        <span className="font-medium">{config.label}</span>
      </div>
    );
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.bgLight} ${config.textColor}`}
    >
      {config.label}
    </span>
  );
}
