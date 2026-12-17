"use client";

import { Check } from "lucide-react";
import { useState, useRef, useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  APPLICATION_STATUS_CONFIG,
  type ApplicationStatus,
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
  allowedStatuses?: ApplicationStatus[];
};

const statusOptions: StatusOption[] = Object.entries(
  APPLICATION_STATUS_CONFIG
).map(([key, config]) => ({
  value: key as ApplicationStatus,
  label: config.label,
  color: config.color,
  icon:
    key === "WAITLISTED" ? (
      <div
        className="w-2.5 h-2.5 rounded-full"
        style={{
          background: "linear-gradient(90deg, #22C55E 50%, #e2e8f0 50%)",
        }}
        title="Waitlisted (Half Circle)"
      />
    ) : (
      <div className={`w-2.5 h-2.5 rounded-full ${config.bgColor}`} />
    ),
}));

// The menu renders into document.body, which only exists in the browser.
const subscribeToNothing = () => () => {};

export function ApplicationStatusDropdown({
  value,
  onChange,
  disabled = false,
  allowedStatuses,
}: ApplicationStatusDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 });
  const mounted = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const filteredOptions = allowedStatuses
    ? statusOptions.filter((opt) => allowedStatuses.includes(opt.value))
    : statusOptions;

  const selectedOption = statusOptions.find((opt) => opt.value === value);

  const updatePosition = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const dropdownHeight = 200;
      const dropdownWidth = 160;

      let top = rect.bottom + 4;
      let left = rect.left;

      if (top + dropdownHeight > window.innerHeight) {
        top = rect.top - dropdownHeight - 4;
      }

      if (left + dropdownWidth > window.innerWidth) {
        left = rect.right - dropdownWidth;
      }

      if (left < 0) {
        left = 4;
      }

      if (top < 0) {
        top = rect.bottom + 4;
      }

      setDropdownPosition({
        top: Math.max(4, top),
        left: Math.max(4, left),
      });
    }
  };

  useEffect(() => {
    if (isOpen) {
      updatePosition();
      window.addEventListener("scroll", updatePosition, true);
      window.addEventListener("resize", updatePosition);

      return () => {
        window.removeEventListener("scroll", updatePosition, true);
        window.removeEventListener("resize", updatePosition);
      };
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const dropdownContent =
    isOpen && mounted ? (
      <div
        ref={dropdownRef}
        className="fixed w-40 bg-white border border-slate-200 rounded-lg shadow-lg z-[9999]"
        style={{
          top: `${dropdownPosition.top}px`,
          left: `${dropdownPosition.left}px`,
        }}
      >
        {filteredOptions.map((option, index) => (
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
                : index === filteredOptions.length - 1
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
    ) : null;

  return (
    <>
      <button
        ref={buttonRef}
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

      {mounted &&
        typeof document !== "undefined" &&
        dropdownContent &&
        createPortal(dropdownContent, document.body)}
    </>
  );
}
