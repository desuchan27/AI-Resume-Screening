"use client";

import { useEffect } from "react";
import { useBreadcrumb } from "@/contexts/breadcrumb-context";

type BreadcrumbItem = {
  label: string;
  href?: string;
};

type SetBreadcrumbProps = {
  items: BreadcrumbItem[];
};

export function SetBreadcrumb({ items }: SetBreadcrumbProps) {
  const { setItems } = useBreadcrumb();

  useEffect(() => {
    setItems(items);
  }, [items, setItems]);

  return null;
}
