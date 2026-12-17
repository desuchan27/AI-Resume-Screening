import { type ReactNode } from "react";

interface ScoreBarProps {
  label: string;
  percent: number;
  barColorClass: string;
  badge?: ReactNode;
  trackClassName?: string;
  heightClassName?: string;
}

export function ScoreBar({
  label,
  percent,
  barColorClass,
  badge,
  trackClassName = "bg-slate-200",
  heightClassName = "h-2",
}: ScoreBarProps) {
  const clampedPercent = Math.max(0, Math.min(100, percent ?? 0));

  return (
    <div className="flex-1">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-600">{label}</span>
        {badge}
      </div>
      <div className={`w-full rounded-full ${trackClassName} ${heightClassName}`}>
        <div
          className={`${heightClassName} rounded-full transition-all ${barColorClass}`}
          style={{ width: `${clampedPercent}%` }}
        />
      </div>
    </div>
  );
}
