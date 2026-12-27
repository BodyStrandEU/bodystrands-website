// Client-safe: where a category's localized collection page lives (reads only the tiny manifest of slugs,
// never translation copy). Falls back to the English category page when no complete translation exists.
import manifestJson from "@/data/i18n/manifest.json";
import { collectionPath, englishCollectionPath, isAltLocale, type Locale } from "@/lib/i18n/config";

type Manifest = Record<string, { collections?: Record<string, string> } | undefined>;

export function categoryHref(locale: Locale, category: string): string {
  if (isAltLocale(locale)) {
    const slug = (manifestJson as Manifest)[locale]?.collections?.[category];
    if (slug) return collectionPath(locale, slug);
  }
  return englishCollectionPath(category);
}
