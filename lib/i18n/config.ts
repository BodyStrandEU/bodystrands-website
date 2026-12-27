// Multilingual SEO — shared, client-safe config (no translation data in here).
//
// English stays at the root (/shop/<id>, /shop?category=…) and is never touched by this system.
// Every other language lives under a real path prefix (/de/shop/<id>, /de/collections/<slug>)
// and is rendered on the server from data/i18n/<locale>/…. A localized page only exists (and is
// only listed in the sitemap / hreflang) when its translation file passes validation — see
// lib/i18n/server.ts and scripts/i18n-tools.mjs. Never add a locale page without translated copy.

export const LOCALES = ["en", "fr", "de", "es", "it", "pt", "nl"] as const;
export type Locale = (typeof LOCALES)[number];
export type AltLocale = Exclude<Locale, "en">;

export const DEFAULT_LOCALE: Locale = "en";
export const ALT_LOCALES = LOCALES.filter((l): l is AltLocale => l !== "en");

export const SITE = "https://www.bodystrands.com";

/** hreflang values (language only: the shop ships worldwide, one page per language). */
export const HREFLANG: Record<Locale, string> = {
  en: "en", fr: "fr", de: "de", es: "es", it: "it", pt: "pt", nl: "nl",
};

export const OG_LOCALE: Record<Locale, string> = {
  en: "en_US", fr: "fr_FR", de: "de_DE", es: "es_ES", it: "it_IT", pt: "pt_PT", nl: "nl_NL",
};

export function isAltLocale(value: string | null | undefined): value is AltLocale {
  return !!value && (ALT_LOCALES as readonly string[]).includes(value);
}

/** "/de/shop/x" -> "de"; anything else (including "/shop/x") -> "en". */
export function localeFromPathname(pathname: string | null | undefined): Locale {
  const first = (pathname ?? "").split("/")[1];
  return isAltLocale(first) ? first : DEFAULT_LOCALE;
}

export const productPath = (locale: Locale, id: string) =>
  locale === "en" ? `/shop/${id}` : `/${locale}/shop/${id}`;

export const collectionPath = (locale: AltLocale, slug: string) => `/${locale}/collections/${slug}`;

export const englishCollectionPath = (category: string) => `/shop?category=${encodeURIComponent(category)}`;

/** The shape the language selector reads from each page: locale -> localized path (en always present). */
export type PageAlternates = Partial<Record<Locale, string>>;
