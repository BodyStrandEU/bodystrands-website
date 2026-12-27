// Localized collection page: /de/collections/<slug>. Real translated buying guide + FAQ + the same
// live product grid (prices, sale, cart) as the English category page.
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { products, type Product } from "@/lib/products";
import ProductCard from "@/components/ProductCard";
import LocaleAlternates from "@/components/LocaleAlternates";
import {
  ALT_LOCALES, OG_LOCALE, SITE, collectionPath, englishCollectionPath, isAltLocale, productPath, type AltLocale,
} from "@/lib/i18n/config";
import {
  allCollectionEntries, collectionAlternates, collectionCategory, hreflangMap, loadCollectionTx, loadProductTx,
  type GuideBlock,
} from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/ui";

// Rendered on demand if not prerendered (the deploy skips cache population); unknown or incomplete pages still 404 via notFound().

export function generateStaticParams() {
  return ALT_LOCALES.flatMap((locale) => allCollectionEntries(locale).map(([, slug]) => ({ locale, slug })));
}

type Params = { locale: string; slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isAltLocale(locale)) return {};
  const tx = await loadCollectionTx(locale, slug);
  if (!tx) return {};
  const path = collectionPath(locale, slug);
  const first = products.find((p) => p.category === tx.category && p.active !== false);
  const img = first?.images?.[0];
  return {
    title: tx.metaTitle,
    description: tx.metaDescription,
    alternates: { canonical: path, languages: hreflangMap(collectionAlternates(tx.category)) },
    openGraph: {
      title: tx.metaTitle, description: tx.metaDescription, url: `${SITE}${path}`, type: "website",
      siteName: "Bodystrands", locale: OG_LOCALE[locale], ...(img ? { images: [{ url: img }] } : {}),
    },
  };
}

// "[[product-id|Name]]" -> a link to the German product page when it exists, else the English one.
async function renderRich(text: string, locale: AltLocale, translated: Set<string>) {
  const parts = text.split(/(\[\[[^\]|]+\|[^\]]+\]\])/g);
  return parts.map((part, i) => {
    const m = /^\[\[([^\]|]+)\|([^\]]+)\]\]$/.exec(part);
    if (!m) return <span key={i}>{part}</span>;
    const [, id, name] = m;
    return (
      <Link key={i} href={translated.has(id) ? productPath(locale, id) : productPath("en", id)} className="text-[#A0622A] underline underline-offset-2 hover:text-[#8a5224]">
        {name}
      </Link>
    );
  });
}

export default async function LocalizedCollectionPage({ params }: { params: Promise<Params> }) {
  const { locale: rawLocale, slug } = await params;
  if (!isAltLocale(rawLocale)) notFound();
  const locale: AltLocale = rawLocale;
  const tx = await loadCollectionTx(locale, slug);
  if (!tx || collectionCategory(locale, slug) !== tx.category) notFound();

  const items = products.filter((p) => p.category === tx.category && p.active !== false);
  const txs = await Promise.all(items.map((p) => loadProductTx(locale, p.id)));
  const translated = new Set(items.filter((_, i) => txs[i]).map((p) => p.id));
  const nameOf = (p: Product, i: number) => txs[i]?.name;

  const url = `${SITE}${collectionPath(locale, slug)}`;
  const breadcrumbJsonLd = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: translate(locale, "home"), item: SITE },
      { "@type": "ListItem", position: 2, name: tx.name, item: url },
    ],
  };
  const faqJsonLd = {
    "@context": "https://schema.org", "@type": "FAQPage", inLanguage: locale,
    mainEntity: tx.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };
  const collectionJsonLd = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: tx.h1, description: tx.metaDescription, url, inLanguage: locale,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: items.map((p, i) => ({
        "@type": "ListItem", position: i + 1,
        url: `${SITE}${translated.has(p.id) ? productPath(locale, p.id) : productPath("en", p.id)}`,
        name: nameOf(p, i) ?? p.name,
      })),
    },
  };

  const blocks = await Promise.all(tx.guide.map(async (b: GuideBlock, i) => {
    if (b.type === "heading") return <h2 key={i} className="font-heading text-2xl md:text-3xl font-light text-[#2C2220] mt-10 mb-3">{b.text}</h2>;
    if (b.type === "paragraph") return <p key={i} className="text-sm md:text-base font-light leading-relaxed text-[#8C7B6E] mb-4">{await renderRich(b.text, locale, translated)}</p>;
    return (
      <ul key={i} className="list-disc pl-5 space-y-2 text-sm md:text-base font-light leading-relaxed text-[#8C7B6E] mb-4">
        {await Promise.all(b.items.map(async (it, j) => <li key={j}>{await renderRich(it, locale, translated)}</li>))}
      </ul>
    );
  }));

  return (
    <div className="pt-32 md:pt-36 pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <LocaleAlternates alternates={collectionAlternates(tx.category)} />

      <div className="max-w-7xl mx-auto px-6 md:px-10">
        <nav className="flex mb-8 items-center gap-3 text-[0.55rem] tracking-[0.2em] uppercase text-[#8C7B6E]">
          <Link href="/" className="hover:text-[#A0622A] transition-colors">{translate(locale, "home")}</Link>
          <span>/</span>
          <span className="text-[#2C2220]">{tx.name}</span>
        </nav>

        <h1 className="font-heading text-4xl md:text-5xl font-light text-[#2C2220] mb-4">{tx.h1}</h1>
        <p className="max-w-3xl text-sm md:text-base font-light leading-relaxed text-[#8C7B6E] mb-10">{tx.intro}</p>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-2 gap-y-6 md:gap-x-6 md:gap-y-10">
          {items.map((p, i) => (
            <ProductCard key={p.id} product={p} displayName={nameOf(p, i)} href={translated.has(p.id) ? productPath(locale, p.id) : undefined} />
          ))}
        </div>

        <div className="max-w-3xl mt-16">{blocks}</div>

        <section className="mt-12 max-w-3xl">
          <h2 className="font-heading text-2xl md:text-3xl font-light text-[#2C2220] mb-6">{translate(locale, "faqHeading")}</h2>
          <div className="divide-y divide-[#E8B4A8]/30 border-y border-[#E8B4A8]/30">
            {tx.faq.map((f) => (
              <details key={f.question} className="group py-4">
                <summary className="cursor-pointer list-none flex justify-between gap-4 text-[#2C2220] font-body text-sm md:text-base">
                  {f.question}
                  <span className="text-[#A0622A] transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm md:text-base font-light leading-relaxed text-[#8C7B6E]">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <p className="mt-12 text-[0.7rem] tracking-[0.15em] uppercase">
          <Link href={englishCollectionPath(tx.category)} className="text-[#8C7B6E] hover:text-[#A0622A]">English version →</Link>
        </p>
      </div>
    </div>
  );
}
