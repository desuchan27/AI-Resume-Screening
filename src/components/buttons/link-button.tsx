"use client";

import Link from "next/link";
import { forwardRef } from "react";

type LinkButtonProps = {
  children?: React.ReactNode;
  variant?: "primary" | "outlined" | "accent" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  iconOnly?: boolean;
  href: string;
  className?: string;
  title?: string;
  disabled?: boolean;
};

export const LinkButton = forwardRef<HTMLAnchorElement, LinkButtonProps>(
  (
    {
      children,
      variant = "primary",
      size = "md",
      leftIcon,
      rightIcon,
      iconOnly = false,
      href,
      className = "",
      title,
      disabled = false,
    },
    ref
  ) => {
    // Base styles
    const baseStyles = `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 ${
      disabled ? "cursor-not-allowed pointer-events-none" : "cursor-pointer"
    }`;

    // Size variants
    const sizeStyles = {
      sm: iconOnly ? "p-2" : "px-3 py-1.5 text-sm",
      md: iconOnly ? "p-2.5" : "px-4 py-2 text-base",
      lg: iconOnly ? "p-3" : "px-6 py-3 text-lg",
    };

    // Variant styles
    const variantStyles = {
      primary: `bg-black text-white hover:bg-gray-800 focus:ring-black ${
        disabled ? "bg-gray-400 hover:bg-gray-400" : ""
      }`,
      outlined: `border-2 border-slate-200 bg-white text-black hover:bg-slate-50 focus:ring-slate-300 ${
        disabled
          ? "border-slate-100 text-gray-400 hover:bg-white"
          : ""
      }`,
      accent: `bg-accent text-white font-semibold hover:bg-accent/90 focus:ring-accent ${
        disabled ? "bg-accent/50 hover:bg-accent/50" : ""
      }`,
      ghost: `bg-slate-100 text-black hover:bg-slate-200 focus:ring-slate-300 ${
        disabled
          ? "bg-slate-50 text-gray-400 hover:bg-slate-50"
          : ""
      }`,
      destructive: `bg-red-600 text-white font-bold hover:bg-red-700 focus:ring-red-500 ${
        disabled ? "bg-red-400 hover:bg-red-400" : ""
      }`,
    };

    if (disabled) {
      return (
        <span
          title={title}
          className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
        >
          {leftIcon && <span>{leftIcon}</span>}
          {!iconOnly && children}
          {rightIcon && <span>{rightIcon}</span>}
        </span>
      );
    }

    return (
      <Link
        ref={ref}
        href={href}
        title={title}
        className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      >
        {leftIcon && <span>{leftIcon}</span>}
        {!iconOnly && children}
        {rightIcon && <span>{rightIcon}</span>}
      </Link>
    );
  }
);

LinkButton.displayName = "LinkButton";
