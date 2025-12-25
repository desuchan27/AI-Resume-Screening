"use client";

import { CalendarIcon } from "lucide-react";
import { forwardRef } from "react";

type InputProps = {
  label?: string;
  isMandatory?: boolean;
  type?: "text" | "email" | "password" | "date";
  variant?: "default" | "textarea";
  placeholder?: string;
  value?: string;
  onChange?: (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => void;
  name?: string;
  id?: string;
  rows?: number;
  className?: string;
  leftIcon?: React.ReactNode;
};

export const Input = forwardRef<
  HTMLInputElement | HTMLTextAreaElement,
  InputProps
>(
  (
    {
      label,
      isMandatory = false,
      type = "text",
      variant = "default",
      placeholder,
      value,
      onChange,
      name,
      id,
      rows = 4,
      className = "",
      leftIcon,
    },
    ref
  ) => {
    const baseClasses =
      "w-full px-[1rem] py-[0.5rem] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all";

    const inputId = id || name;

    return (
      <div className={`flex flex-col gap-2 ${className}`}>
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-gray-700"
          >
            {label}
            {isMandatory && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}

        {variant === "textarea" ? (
          <textarea
            ref={ref as React.Ref<HTMLTextAreaElement>}
            id={inputId}
            name={name}
            placeholder={placeholder}
            value={value}
            onChange={onChange}
            rows={rows}
            className={baseClasses}
          />
        ) : type === "date" ? (
          <div className="relative">
            <input
              ref={ref as React.Ref<HTMLInputElement>}
              type="date"
              id={inputId}
              name={name}
              placeholder={placeholder}
              value={value}
              onChange={onChange}
              className={`${baseClasses} pr-10`}
            />
            <CalendarIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
          </div>
        ) : leftIcon ? (
          <div className="relative">
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              {leftIcon}
            </div>
            <input
              ref={ref as React.Ref<HTMLInputElement>}
              type={type}
              id={inputId}
              name={name}
              placeholder={placeholder}
              value={value}
              onChange={onChange}
              className={`${baseClasses} pl-10`}
            />
          </div>
        ) : (
          <input
            ref={ref as React.Ref<HTMLInputElement>}
            type={type}
            id={inputId}
            name={name}
            placeholder={placeholder}
            value={value}
            onChange={onChange}
            className={baseClasses}
          />
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
