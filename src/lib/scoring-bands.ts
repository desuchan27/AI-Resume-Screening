export type ScoringBandInput = {
  minScore: number;
  maxScore: number;
  label: string;
  description: string;
};

export const DEFAULT_BARS_SCORING_BANDS: ScoringBandInput[] = [
  {
    minScore: 0,
    maxScore: 19,
    label: "No Evidence",
    description: "Qualification not supported by submitted content.",
  },
  {
    minScore: 20,
    maxScore: 39,
    label: "Weak Evidence",
    description: "Minimal or generic mention; weak relevance to qualification.",
  },
  {
    minScore: 40,
    maxScore: 59,
    label: "Partial Evidence",
    description: "Some relevant evidence exists but key criteria are incomplete.",
  },
  {
    minScore: 60,
    maxScore: 79,
    label: "Meets Requirement",
    description: "Clear and relevant evidence supports most expected criteria.",
  },
  {
    minScore: 80,
    maxScore: 89,
    label: "Strong Match",
    description: "Strong, consistent evidence with above-average alignment.",
  },
  {
    minScore: 90,
    maxScore: 100,
    label: "Exceptional Match",
    description: "Comprehensive, highly consistent, and verifiable evidence.",
  },
];

export function buildBarsRubricText(bands: ScoringBandInput[]): string {
  const sorted = [...bands].sort((a, b) => a.minScore - b.minScore);
  const lines = sorted.map(
    (band) => `- ${band.minScore}-${band.maxScore} (${band.label}): ${band.description}`,
  );
  return `QUALIFICATION SCORING RUBRIC (BARS-INSPIRED FOR RAW SCORE x_ij):\n${lines.join("\n")}`;
}
