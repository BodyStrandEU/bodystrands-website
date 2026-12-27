import { notFound } from "next/navigation";
import { ALT_LOCALES, HREFLANG, isAltLocale } from "@/lib/i18n/config";
import { allProductTxIds, allCollectionEntries } from "@/lib/i18n/server";

// Rendered on demand if not prerendered (the deploy skips cache population); unknown or incomplete pages still 404 via notFound().

export function generateStaticParams() {
  return ALT_LOCALES.filter((l) => allProductTxIds(l).length + allCollectionEntries(l).length > 0).map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isAltLocale(locale)) notFound();
  // lang on the wrapper marks the content language for browsers, screen readers and Google Translate:
  // `notranslate` stops Chrome offering to translate (and the widget re-translating) native pages.
  return (
    <div lang={HREFLANG[locale]} className="notranslate" translate="no">
      {children}
    </div>
  );
}
