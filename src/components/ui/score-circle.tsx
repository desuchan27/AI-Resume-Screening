"use client";

type ScoreCircleProps = {
  score: number;
  label?: string;
  size?: "small" | "large";
  showLabel?: boolean;
};

export function ScoreCircle({
  score,
  label,
  size = "large",
  showLabel = true,
}: ScoreCircleProps) {
  // Determine color based on score
  const getScoreColor = (score: number) => {
    if (score <= 35) return { stroke: "#EF4444", text: "text-red-600" }; // Red
    if (score <= 60) return { stroke: "#F97316", text: "text-orange-600" }; // Orange
    return { stroke: "#10B981", text: "text-green-600" }; // Green
  };

  const { stroke, text } = getScoreColor(score);
  const percentage = Math.min(Math.max(score, 0), 100); // Clamp between 0-100

  // Size configurations
  const sizeConfig =
    size === "small"
      ? {
          container: "w-12 h-12",
          svg: "w-12 h-12",
          radius: 22,
          strokeWidth: 4,
          cx: 24,
          cy: 24,
          fontSize: "text-sm",
        }
      : {
          container: "w-24 h-24",
          svg: "w-24 h-24",
          radius: 45,
          strokeWidth: 6,
          cx: 48,
          cy: 48,
          fontSize: "text-2xl",
        };

  const circumference = 2 * Math.PI * sizeConfig.radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="flex flex-col items-center">
      <div className={`relative ${sizeConfig.container}`}>
        {/* Background circle */}
        <svg className={`${sizeConfig.svg} transform -rotate-90`}>
          <circle
            cx={sizeConfig.cx}
            cy={sizeConfig.cy}
            r={sizeConfig.radius}
            stroke="#E5E7EB"
            strokeWidth={sizeConfig.strokeWidth}
            fill="none"
          />
          {/* Progress circle */}
          <circle
            cx={sizeConfig.cx}
            cy={sizeConfig.cy}
            r={sizeConfig.radius}
            stroke={stroke}
            strokeWidth={sizeConfig.strokeWidth}
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-500 ease-out"
          />
        </svg>
        {/* Score text */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={`${sizeConfig.fontSize} font-bold ${text}`}>
            {score}
          </span>
        </div>
      </div>
      {/* Label */}
      {showLabel && label && (
        <p className="mt-2 text-center text-sm font-medium text-slate-700">
          {label}
        </p>
      )}
    </div>
  );
}
