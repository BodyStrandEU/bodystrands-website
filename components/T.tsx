"use client";
// Tiny client islands so server components (Footer) can show localized UI text without becoming client components.
import Link from "next/link";
import { useT } from "@/lib/i18n/useT";
import { categoryHref } from "@/lib/i18n/links";
import type { UiKey } from "@/lib/i18n/ui";

export function T({ k }: { k: UiKey }) {
  const { t } = useT();
  return <>{t(k)}</>;
}

export function CategoryLink({ category, className }: { category: string; className?: string }) {
  const { locale, cat } = useT();
  return <Link href={categoryHref(locale, category)} className={className}>{cat(category)}</Link>;
}
