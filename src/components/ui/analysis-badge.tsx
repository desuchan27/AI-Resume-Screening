interface AnalysisBadgeProps {
  variant: "success" | "error" | "warning" | "info";
  text: string;
  size?: "sm" | "md";
}

export function AnalysisBadge({ 
  variant, 
  text, 
  size = "sm" 
}: AnalysisBadgeProps) {
  const getVariantStyles = () => {
    switch (variant) {
      case "success":
        return "bg-green-100 text-green-800";
      case "error":
        return "bg-red-100 text-red-800";
      case "warning":
        return "bg-amber-100 text-amber-800";
      case "info":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-slate-100 text-slate-800";
    }
  };

  const getSizeStyles = () => {
    switch (size) {
      case "md":
        return "px-3 py-1.5 text-sm";
      case "sm":
      default:
        return "px-2 py-1 text-xs";
    }
  };

  return (
    <span 
      className={`
        ${getSizeStyles()} 
        ${getVariantStyles()} 
        font-medium 
        rounded
        inline-flex
        items-center
      `}
    >
      {text}
    </span>
  );
}