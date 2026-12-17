"use client";

import { ChevronDown } from "lucide-react";
import { useState, useRef, useEffect } from "react";

type FilterOption = {
  label: string;
  value: string;
  color?: string;
};

type FilterDropdownProps = {
  options: readonly FilterOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
};

export function FilterDropdown({ options, value, onChange, className = "" }: FilterDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-[1rem] font-medium transition-all hover:bg-slate-50 focus:border-transparent focus:ring-2 focus:ring-blue-500 focus:outline-none"
      >
        {selectedOption?.color && (
          <div className={`h-2 w-2 rounded-full ${selectedOption.color}`} />
        )}
        <span>{selectedOption?.label || "Select..."}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 z-50 mt-2 w-48 rounded-lg border border-slate-200 bg-white shadow-lg">
          {options.map((option, index) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                onChange(option.value);
                setIsOpen(false);
              }}
              className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm transition-colors hover:bg-slate-50 ${
                option.value === value ? "bg-slate-50 font-medium" : ""
              } ${index === 0 ? "rounded-t-lg" : ""} ${
                index === options.length - 1 ? "rounded-b-lg" : ""
              }`}
            >
              {option.color && <div className={`h-2 w-2 rounded-full ${option.color}`} />}
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
