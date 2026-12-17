// Score thresholds shared by the applicant detail page: red below 40, amber below 70, green from 70.
export const clampScore = (value: number) => Math.max(0, Math.min(100, value));

export function scoreBarColor(score: number | null | undefined): string {
  if (score === undefined || score === null) return "bg-slate-400";
  if (score < 40) return "bg-red-500";
  if (score < 70) return "bg-amber-500";
  return "bg-green-500";
}

export function scoreCardColor(score: number | null | undefined): string {
  if (score === undefined || score === null || score >= 40) return "bg-white border-slate-200";
  return "bg-red-50 border-red-300";
}

// Documents use a stricter red threshold (50) than qualification bars.
export function documentCardStyles(score: number | null | undefined): {
  container: string;
  iconColor: string;
} {
  if (score === undefined || score === null)
    return { container: "border border-slate-200 bg-white", iconColor: "text-slate-400" };
  if (score < 50)
    return { container: "border border-red-300 bg-red-50", iconColor: "text-red-500" };
  if (score < 70)
    return { container: "border border-slate-200 bg-white", iconColor: "text-amber-500" };
  return { container: "border border-slate-200 bg-white", iconColor: "text-green-500" };
}
