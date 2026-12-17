"use client";

type TabButtonProps = {
  label: string;
  isActive: boolean;
  onClick: () => void;
  className?: string;
};

export function TabButton({ label, isActive, onClick, className = "" }: TabButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`cursor-pointer px-3 py-1.5 pb-[0.5rem] text-[1rem] font-medium transition-colors ${
        isActive
          ? "border-b-2 border-black font-semibold text-black"
          : "text-slate-500 hover:text-slate-700"
      } ${className}`}
    >
      {label}
    </button>
  );
}
