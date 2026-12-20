"use client";

import { X } from "lucide-react";

type TagProps = {
  children: React.ReactNode;
  onRemove?: () => void;
  onClick?: () => void;
  className?: string;
};

export function Tag({ children, onRemove, onClick, className = "" }: TagProps) {
  return (
    <div
      className={`inline-flex items-center gap-[0.5rem] rounded-full bg-slate-100 px-3 py-1.5 text-sm text-black ${
        onClick ? "cursor-pointer hover:bg-slate-200" : ""
      } ${className}`}
      onClick={onClick}
    >
      <span>{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation(); // Prevent tag click when clicking X
            onRemove();
          }}
          className="rounded-full p-0.5 transition-colors hover:bg-slate-300"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
