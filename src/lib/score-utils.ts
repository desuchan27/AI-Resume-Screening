/**
 * Centralized score color utilities for consistent theming across the application
 */

export type ScoreColorConfig = {
  stroke: string; // Hex color for SVG strokes
  text: string; // Tailwind text color class
  bg: string; // Tailwind background color class
};

/**
 * Get color configuration based on score
 * 
 * Score ranges align with AI scoring algorithm:
 * - 0-35: Poor Match - Critical failures (Red)
 * - 36-60: Partial Match - Some requirements met (Orange)
 * - 61-100: Good/Excellent Fit - Meets requirements (Green)
 */
export function getScoreColor(score: number): ScoreColorConfig {
  if (score <= 35) {
    return {
      stroke: "#EF4444", // red-500
      text: "text-red-600",
      bg: "bg-red-50",
    };
  }
  if (score <= 60) {
    return {
      stroke: "#F97316", // orange-500
      text: "text-orange-600",
      bg: "bg-orange-50",
    };
  }
  return {
    stroke: "#10B981", // green-500
    text: "text-green-600",
    bg: "bg-green-50",
  };
}

/**
 * Get color for authenticity scores
 * Uses different thresholds as per AI authenticity scoring:
 * - 0-49: Likely fake (Red)
 * - 50-69: Questionable (Yellow/Orange)
 * - 70-100: Authentic (Green)
 */
export function getAuthenticityColor(score: number): ScoreColorConfig {
  if (score < 50) {
    return {
      stroke: "#EF4444",
      text: "text-red-600",
      bg: "bg-red-50",
    };
  }
  if (score < 70) {
    return {
      stroke: "#F59E0B", // yellow-500/amber-500
      text: "text-yellow-600",
      bg: "bg-yellow-50",
    };
  }
  return {
    stroke: "#10B981",
    text: "text-green-600",
    bg: "bg-green-50",
  };
}
