// Small, client-safe overlay the server hands to ProductPageClient for ONE localized page.
// Display strings only — product ids, option values, prices and cart/checkout keys always stay
// the English catalog values, so customization, currency and checkout behave identically in every language.
import type { Locale } from "@/lib/i18n/config";

export type ProductI18n = {
  locale: Locale;
  name: string;
  description: string;
  fullDescription: string;
  specs: { label: string; value: string }[];
  altText: string;
  groupLabels: Record<string, string>;
  optionLabels: Record<string, string>;
};
