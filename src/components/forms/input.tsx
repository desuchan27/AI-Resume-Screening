"use client";

import { forwardRef } from "react";

type InputProps = {
  label?: string;
  isMandatory?: boolean;
  type?: "text" | "email" | "password" | "date" | "time" | "number";
  variant?: "default" | "textarea";
  size?: "sm" | "md" | "lg";
  placeholder?: string;
  value?: string;
  onChange?: (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => void;
  required?: boolean;
  onKeyDown?: (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => void;
  onBlur?: (
    e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => void;
  name?: string;
  id?: string;
  rows?: number;
  className?: string;
  leftIcon?: React.ReactNode;
  autoFocus?: boolean;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number;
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
      size = "md",
      placeholder,
      value,
      onChange,
      onKeyDown,
      onBlur,
      name,
      id,
      rows = 4,
      className = "",
      leftIcon,
      autoFocus = false,
      disabled = false,
      required = false,
      min,
      max,
      step,
    },
    ref
  ) => {
    // Size variants to match button sizes
    const sizeClasses = {
      sm: "px-3 py-1.5 text-sm",
      md: "px-[1rem] py-[0.5rem] text-base",
      lg: "px-6 py-3 text-lg",
    };

    const baseClasses = `w-full ${sizeClasses[size]} border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${
      disabled ? "bg-slate-50 text-slate-400 cursor-not-allowed" : "bg-white"
    }`;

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
            onKeyDown={onKeyDown}
            onBlur={onBlur}
            rows={rows}
            autoFocus={autoFocus}
            disabled={disabled}
            className={baseClasses}
          />
        ) : type === "date" || type === "time" ? (
          <input
            ref={ref as React.Ref<HTMLInputElement>}
            type={type}
            id={inputId}
            name={name}
            placeholder={placeholder}
            value={value}
            onChange={onChange}
            onKeyDown={onKeyDown}
            onBlur={onBlur}
            autoFocus={autoFocus}
            disabled={disabled}
            required={required}
            min={min}
            max={max}
            step={step}
            className={baseClasses}
          />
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
              onKeyDown={onKeyDown}
              onBlur={onBlur}
              autoFocus={autoFocus}
              disabled={disabled}
              required={required}
              min={min}
              max={max}
              step={step}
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
            onKeyDown={onKeyDown}
            onBlur={onBlur}
            autoFocus={autoFocus}
            disabled={disabled}
            required={required}
            min={min}
            max={max}
            step={step}
            className={baseClasses}
          />
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
