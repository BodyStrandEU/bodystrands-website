// Localized product page: /de/shop/<id>. Same product, cart, pricing and checkout as the English page —
// only the copy is translated, server-rendered from data/i18n/<locale>/products/<id>.json.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { products, INFOGRAPHIC_IMAGES, type Product } from "@/lib/products";
import { getSalePrice } from "@/lib/pricing";
import { getShippingRate, COUNTRY_GROUPS, ALL_COUNTRIES } from "@/lib/shipping";
import { feedVariantId, feedVariantUrl, feedVariantHero, feedVariantPriceAdd, resolveFeedVariant } from "@/lib/merchant";
import { getSetFor } from "@/lib/productSets";
import ProductPageClient from "@/components/ProductPageClient";
import YouMayAlsoLike from "@/components/YouMayAlsoLike";
import RecentlyViewed from "@/components/RecentlyViewed";
import ShopTheSet from "@/components/ShopTheSet";
import LocaleAlternates from "@/components/LocaleAlternates";
import { type Review } from "@/data/category-reviews";
import customerReviewsRaw from "@/data/customer-reviews.json";
import {
  ALT_LOCALES, OG_LOCALE, SITE, collectionPath, isAltLocale, productPath, type AltLocale,
} from "@/lib/i18n/config";
import {
  allProductTxIds, collectionSlug, hreflangMap, loadProductTx, productAlternates,
} from "@/lib/i18n/server";
import { categoryName, translate } from "@/lib/i18n/ui";

// Rendered on demand if not prerendered (the deploy skips cache population); unknown or incomplete pages still 404 via notFound().

const CUSTOMER_REVIEWS = customerReviewsRaw as Record<string, Review[]>;
const ALL_REAL_REVIEWS: Review[] = Object.values(CUSTOMER_REVIEWS).flat();

export function staticProductParams() {
  return ALT_LOCALES.flatMap((locale) => allProductTxIds(locale).map((id) => ({ locale, id })));
}

export type Params = { locale: string; id: string };

export async function productMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isAltLocale(locale)) return {};
  const product = products.find((p) => p.id === id);
  const tx = await loadProductTx(locale, id);
  if (!product || !tx) return {};
  const firstImage =
    (product.variants?.[0] && product.variantImages?.[product.variants[0]]?.[0]) || product.images?.[0] || "/images/og-image.jpg";
  const path = productPath(locale, id);
  return {
    title: tx.metaTitle,
    description: tx.metaDescription,
    alternates: { canonical: path, languages: hreflangMap(productAlternates(id)) },
    openGraph: {
      title: tx.metaTitle, description: tx.metaDescription, url: `${SITE}${path}`, type: "website",
      siteName: "Bodystrands", locale: OG_LOCALE[locale],
      images: [{ url: firstImage, width: 1200, height: 1200, alt: tx.altText }],
    },
    twitter: { card: "summary_large_image", title: tx.metaTitle, description: tx.metaDescription, images: [firstImage] },
  };
}

export async function renderProductPage({ params, variantValue, requireVariant = false }: { params: Promise<Params>; variantValue?: unknown; requireVariant?: boolean }) {
  const { locale: rawLocale, id } = await params;
  if (!isAltLocale(rawLocale)) notFound();
  const locale: AltLocale = rawLocale;
  const product = products.find((p) => p.id === id);
  const tx = await loadProductTx(locale, id);
  // Inactive products and incomplete translations have no localized page (404 — never a thin duplicate).
  if (!product || product.active === false || !tx) notFound();
  const initialVariant = resolveFeedVariant(product, variantValue);
  if (requireVariant && !initialVariant) redirect(productPath(locale, id));

  const isInfographic = (src: string) => INFOGRAPHIC_IMAGES.has(src) || new Set(product.infographicImages ?? []).has(src);
  const allImages = (
    product.gallery
      ? product.gallery
      : product.variants?.length && product.variantImages
        ? product.variants.flatMap((v) => product.variantImages![v] ?? [])
        : (product.images ?? [])
  ).filter((src) => !isInfographic(src));
  const firstImage = product.images?.[0] || allImages[0] || "/images/og-image.jpg";

  const shippingDetails = COUNTRY_GROUPS.map((group) => {
    const rate = getShippingRate(group.countries[0].code, 0);
    return {
      "@type": "OfferShippingDetails",
      shippingRate: { "@type": "MonetaryAmount", value: (rate.amount / 100).toFixed(2), currency: "EUR" },
      shippingDestination: { "@type": "DefinedRegion", addressCountry: group.countries.map((c) => c.code) },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: 2, unitCode: "DAY" },
        transitTime: { "@type": "QuantitativeValue", minValue: rate.deliveryMin, maxValue: rate.deliveryMax, unitCode: "DAY" },
      },
    };
  });

  // Reviews are customers' own words (English); only this product's own reviews ever feed the markup.
  const ownReviews = ALL_REAL_REVIEWS.filter((r) => r.productId === product.id);
  const aggregateRating = ownReviews.length > 0 ? {
    "@type": "AggregateRating",
    ratingValue: (ownReviews.reduce((s, r) => s + r.rating, 0) / ownReviews.length).toFixed(1),
    reviewCount: ownReviews.length,
  } : undefined;
  const reviewSchema = ownReviews.map((r) => ({
    "@type": "Review",
    author: { "@type": "Person", name: r.name },
    datePublished: new Date(r.date).toISOString().slice(0, 10),
    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    reviewBody: r.text,
    inLanguage: "en",
  }));

  const hasMerchantReturnPolicy = {
    "@type": "MerchantReturnPolicy",
    applicableCountry: ALL_COUNTRIES,
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: 30,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees: "https://schema.org/ReturnShippingFees",
  };

  const abs = (src: string) => (src.startsWith("http") ? src : `${SITE}${src}`);
  const url = `${SITE}${productPath(locale, id)}`;
  const offerFor = (variant: string | null) => ({
    "@type": "Offer", url: feedVariantUrl(url, variant), price: ((getSalePrice(product) ?? product.price) + feedVariantPriceAdd(product, variant)).toFixed(2), priceCurrency: product.currency ?? "EUR",
    availability: "https://schema.org/InStock", itemCondition: "https://schema.org/NewCondition",
    priceValidUntil: new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10),
    shippingDetails, hasMerchantReturnPolicy, seller: { "@type": "Organization", name: "Bodystrands" },
  });
  const common = {
    description: tx.description,
    material: product.material ?? "Stainless Steel",
    brand: { "@type": "Brand", name: "Bodystrands" },
    category: categoryName(locale, product.category),
    ...(aggregateRating ? { aggregateRating } : {}),
    ...(reviewSchema.length > 0 ? { review: reviewSchema } : {}),
  };
  const images = (allImages.length > 0 ? allImages : [firstImage]).map(abs);
  const isSize = (v: string) => /\d\s*(cm|mm|in|")|^(xs|s|m|l|xl|xxl)\b/i.test(v.trim());
  const variants = product.variants ?? [];
  // Same SKUs as the English page and the Merchant Center feed (feedVariantId), so page ↔ feed matching is unchanged.
  const productJsonLd = variants.length > 1
    ? {
        "@context": "https://schema.org", "@type": "ProductGroup",
        name: tx.name, productGroupID: product.id, url, image: images,
        variesBy: variants.some(isSize) ? ["https://schema.org/size"] : ["https://schema.org/color"],
        ...common,
        hasVariant: variants.map((v) => {
          const hero = feedVariantHero(product, v) ?? firstImage;
          const label = tx.optionLabels[v] ?? v;
          return {
            "@type": "Product", sku: feedVariantId(product, v), name: `${tx.name} — ${label}`, image: abs(hero), url: feedVariantUrl(url, v),
            ...(isSize(v) ? { size: label } : { color: label }),
            offers: offerFor(v),
          };
        }),
      }
    : {
        "@context": "https://schema.org", "@type": "Product",
        name: tx.name, sku: feedVariantId(product, variants[0] ?? null), image: images,
        itemCondition: "https://schema.org/NewCondition", ...common, offers: offerFor(variants[0] ?? null),
      };

  const slug = collectionSlug(locale, product.category);
  const collectionUrl = slug ? `${SITE}${collectionPath(locale, slug)}` : `${SITE}/shop?category=${encodeURIComponent(product.category)}`;
  const breadcrumbJsonLd = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: translate(locale, "home"), item: SITE },
      { "@type": "ListItem", position: 2, name: categoryName(locale, product.category), item: collectionUrl },
      { "@type": "ListItem", position: 3, name: tx.name, item: url },
    ],
  };
  const faqJsonLd = {
    "@context": "https://schema.org", "@type": "FAQPage", inLanguage: locale,
    mainEntity: tx.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };

  return (
    <div className="pt-32 md:pt-36 pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <LocaleAlternates alternates={Object.fromEntries(Object.entries(productAlternates(id)).map(([lang, path]) => [lang, feedVariantUrl(path, initialVariant ?? null)]))} />

      <div className="max-w-7xl mx-auto px-6 md:px-10">
        <nav className="hidden md:flex md:mb-12 items-center gap-3 text-[0.55rem] tracking-[0.2em] uppercase text-[#8C7B6E]">
          <Link href="/" className="hover:text-[#A0622A] transition-colors">{translate(locale, "home")}</Link>
          <span>/</span>
          {slug ? (
            <Link href={collectionPath(locale, slug)} className="hover:text-[#A0622A] transition-colors">{categoryName(locale, product.category)}</Link>
          ) : (
            <Link href="/shop" className="hover:text-[#A0622A] transition-colors">{translate(locale, "shop")}</Link>
          )}
          <span>/</span>
          <span className="text-[#2C2220]">{tx.name}</span>
        </nav>

        <ProductPageClient
          product={product}
          initialVariant={initialVariant}
          key={`${product.id}:${initialVariant ?? ""}`}
          i18n={{
            locale, name: tx.name, description: tx.description, fullDescription: tx.fullDescription,
            specs: tx.specs, altText: tx.altText, groupLabels: tx.groupLabels, optionLabels: tx.optionLabels,
          }}
          setSlot={(() => {
            const set = getSetFor(product.id);
            const items = set?.productIds
              .map((pid) => products.find((p) => p.id === pid && p.active !== false))
              .filter((p): p is Product => !!p);
            return set && items && items.length >= 2 ? <ShopTheSet set={set} items={items} currentId={product.id} /> : null;
          })()}
        />

        <section className="mt-16 md:mt-24 max-w-3xl">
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

        <YouMayAlsoLike product={product} locale={locale} />
        <RecentlyViewed excludeId={product.id} />
      </div>
    </div>
  );
}
