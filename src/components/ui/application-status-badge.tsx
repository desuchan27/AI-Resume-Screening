import {
  APPLICATION_STATUS_CONFIG,
  ApplicationStatus,
} from "@/lib/application-status-config";

type ApplicationStatusBadgeProps = {
  status: ApplicationStatus;
  showDot?: boolean;
};

export function ApplicationStatusBadge({
  status,
  showDot = false,
}: ApplicationStatusBadgeProps) {
  const config = APPLICATION_STATUS_CONFIG[status];

  if (showDot) {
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
