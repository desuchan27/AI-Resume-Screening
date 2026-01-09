"use client";

import { Check } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import {
  APPLICATION_STATUS_CONFIG,
  ApplicationStatus,
} from "@/lib/application-status-config";

type StatusOption = {
  value: ApplicationStatus;
  label: string;
  color: string;
  icon: React.ReactNode;
};

type ApplicationStatusDropdownProps = {
  value: ApplicationStatus;
  onChange: (value: ApplicationStatus) => void;
  disabled?: boolean;
};

const statusOptions: StatusOption[] = Object.entries(
  APPLICATION_STATUS_CONFIG
).map(([key, config]) => ({
  value: key as ApplicationStatus,
  label: config.label,
  color: config.color,
  icon: <div className={`w-2.5 h-2.5 rounded-full ${config.bgColor}`} />,
}));

export function ApplicationStatusDropdown({
  value,
  onChange,
  disabled = false,
}: ApplicationStatusDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = statusOptions.find((opt) => opt.value === value);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`flex items-center gap-2 px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        }`}
      >
        {selectedOption?.icon}
        <span className="font-medium">{selectedOption?.label}</span>
        <svg
          className={`w-4 h-4 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-1 w-40 bg-white border border-slate-200 rounded-lg shadow-lg z-50">
          {statusOptions.map((option, index) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                onChange(option.value);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-slate-50 transition-colors ${
                option.value === value ? "bg-slate-50" : ""
              } ${
                index === 0
                  ? "rounded-t-lg"
                  : index === statusOptions.length - 1
                  ? "rounded-b-lg"
                  : ""
              }`}
            >
              <div className="flex items-center gap-2">
                {option.icon}
                <span className="font-medium">{option.label}</span>
              </div>
              {option.value === value && (
                <Check className="w-4 h-4 text-blue-500" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
