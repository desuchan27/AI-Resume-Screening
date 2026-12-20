// The applicant-facing grade scale used across the dashboard; the history archive keeps its own older scale.
export function gradeLabel(score: number | null): string {
  if (score === null) return "Not scored";
  if (score >= 90) return "Excellent";
  if (score >= 80) return "Strong Alignment";
  if (score >= 70) return "Qualified";
  if (score >= 60) return "Conditional";
  return "Low Relevance";
}
