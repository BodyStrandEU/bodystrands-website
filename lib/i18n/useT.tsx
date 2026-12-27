"use client";
import { Fragment, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { localeFromPathname, type Locale } from "@/lib/i18n/config";
import { translate, categoryName, type UiKey } from "@/lib/i18n/ui";

/**
 * Locale comes from the URL (/de/… = German, everything else = English) — the same on the server render
 * and in the browser, so there is no hydration flash and no cookie/geo guessing: a shopper only sees
 * German on a German URL.
 */
export function useT() {
  const pathname = usePathname();
  const locale: Locale = localeFromPathname(pathname);
  const t = (key: UiKey, vars?: Record<string, string | number>): string => {
    let s = translate(locale, key);
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
  /** Like t(), but variables can be React nodes (e.g. a price wrapped in a <span>). */
  const tNode = (key: UiKey, vars: Record<string, ReactNode>): ReactNode => {
    const parts = translate(locale, key).split(/(\{[a-zA-Z]+\})/);
    return parts.map((part, i) => {
      const m = /^\{([a-zA-Z]+)\}$/.exec(part);
      return <Fragment key={i}>{m ? (vars[m[1]] ?? part) : part}</Fragment>;
    });
  };
  const cat = (c: string) => categoryName(locale, c);
  return { locale, t, tNode, cat };
}
