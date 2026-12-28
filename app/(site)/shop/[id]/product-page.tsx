import { getProductMetaFields } from "@/lib/product-metadata";
import Link from "next/link";
import { products, INFOGRAPHIC_IMAGES, type Product } from "@/lib/products";
import { getShippingRate, COUNTRY_GROUPS, ALL_COUNTRIES } from "@/lib/shipping";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getSalePrice } from "@/lib/pricing";
import { feedVariantId, feedVariantUrl, feedVariantHero, feedVariantPriceAdd, resolveFeedVariant } from "@/lib/merchant";
import ProductFAQSection from "@/components/ProductFAQSection";
import { getProductFAQs } from "@/lib/product-faq";
import ProductPageClient from "@/components/ProductPageClient";
import YouMayAlsoLike from "@/components/YouMayAlsoLike";
import RecentlyViewed from "@/components/RecentlyViewed";
import ShopTheSet from "@/components/ShopTheSet";
import { getSetFor } from "@/lib/productSets";
import { type Review } from "@/data/category-reviews";
import customerReviewsRaw from "@/data/customer-reviews.json";
import LocaleAlternates from "@/components/LocaleAlternates";
import { productAlternates, hreflangMap, hasTranslations } from "@/lib/i18n/server";

const CUSTOMER_REVIEWS = customerReviewsRaw as Record<string, Review[]>;
const ALL_REAL_REVIEWS: Review[] = Object.values(CUSTOMER_REVIEWS).flat();

export async function staticProductParams() {
  return products.filter((p) => p.active !== false).map((p) => ({ id: p.id }));
}

export async function productMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = products.find((p) => p.id === id);
  if (!product) return {};

  // Best image: first variant's first photo, or fallback to images[]
  const firstImage =
    (product.variants?.[0] && product.variantImages?.[product.variants[0]]?.[0]) ||
    product.images?.[0] ||
    "/images/og-image.jpg";

  const url = `https://www.bodystrands.com/shop/${product.id}`;
  const { title, description: metaDescription, priceLabel, suffix } = getProductMetaFields(product);
  return {
    title,
    description: metaDescription,
    // hreflang only when a complete translated page exists (reciprocal with the /de page + x-default).
    alternates: {
      canonical: `/shop/${product.id}`,
      ...(hasTranslations(productAlternates(product.id)) ? { languages: hreflangMap(productAlternates(product.id)) } : {}),
    },
    openGraph: {
      title: `${product.name} | ${suffix} — ${priceLabel}`,
      description: metaDescription,
      url,
      type:     "website",
      siteName: "Bodystrands",
      images: [{ url: firstImage, width: 1200, height: 1200, alt: product.altText ?? product.name }],
    },
    twitter: {
      card:        "summary_large_image",
      title:       `${product.name} | ${suffix} — ${priceLabel}`,
      description: metaDescription,
      images:      [firstImage],
    },
  };
}

export async function renderProductPage({ params, variantValue, requireVariant = false }: { params: Promise<{ id: string }>; variantValue?: unknown; requireVariant?: boolean }) {
  const { id } = await params;
  const product = products.find((p) => p.id === id);
  if (!product) notFound();
  // Inactive = discontinued or a draft waiting for photos: not for sale, so no product page —
  // a live page told Google it was buyable and Merchant Center queued them for Shopping.
  // Blog posts and old search results still link to some, so send visitors to the category.
  if (product.active === false) permanentRedirect(`/shop?category=${encodeURIComponent(product.category)}`);
  const initialVariant = resolveFeedVariant(product, variantValue);
  if (requireVariant && !initialVariant) redirect(`/shop/${product.id}`);

  // JSON-LD structured data for Google Shopping rich results
  const perProductInfographics = new Set(product.infographicImages ?? []);
  const isInfographic = (src: string) => INFOGRAPHIC_IMAGES.has(src) || perProductInfographics.has(src);

  const allImages = (
    product.gallery
      ? product.gallery
      : product.variants?.length && product.variantImages
        ? product.variants.flatMap((v) => product.variantImages![v] ?? [])
        : (product.images ?? [])
  ).filter((src) => !isInfographic(src));

  const firstImage = product.images?.[0] || allImages[0] || "/images/og-image.jpg";

  // Merchant listing shipping details — one entry per shipping zone, using the same
  // rate table the checkout route uses (lib/shipping.ts) so this can't drift out of sync.
  const shippingDetails = COUNTRY_GROUPS.map((group) => {
    const rate = getShippingRate(group.countries[0].code, 0); // base (non-free) rate for the zone
    return {
      "@type": "OfferShippingDetails",
      shippingRate: {
        "@type":  "MonetaryAmount",
        value:    (rate.amount / 100).toFixed(2),
        currency: "EUR",
      },
      shippingDestination: {
        "@type":        "DefinedRegion",
        addressCountry: group.countries.map((c) => c.code),
      },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: {
          "@type":   "QuantitativeValue",
          minValue:  1,
          maxValue:  2,
          unitCode:  "DAY",
        },
        transitTime: {
          "@type":  "QuantitativeValue",
          minValue: rate.deliveryMin,
          maxValue: rate.deliveryMax,
          unitCode: "DAY",
        },
      },
    };
  });

  // Only this product's OWN reviews (exact productId match) ever feed rating/review
  // schema — never the "other X in this category" or shop-wide tiers shown on the page,
  // since those aren't genuinely about this product and Google's review-markup
  // guidelines require the review to be about the specific item being marked up.
  const ownReviews = ALL_REAL_REVIEWS.filter((r) => r.productId === product.id);
  const aggregateRating = ownReviews.length > 0 ? {
    "@type":     "AggregateRating",
    ratingValue: (ownReviews.reduce((s, r) => s + r.rating, 0) / ownReviews.length).toFixed(1),
    reviewCount: ownReviews.length,
  } : undefined;
  const reviewSchema = ownReviews.map((r) => ({
    "@type": "Review",
    author: { "@type": "Person", name: r.name },
    datePublished: new Date(r.date).toISOString().slice(0, 10),
    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    reviewBody: r.text,
  }));

  const hasMerchantReturnPolicy = {
    "@type":               "MerchantReturnPolicy",
    applicableCountry:     ALL_COUNTRIES,
    returnPolicyCategory:  "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays:    30,
    returnMethod:          "https://schema.org/ReturnByMail",
    returnFees:            "https://schema.org/ReturnShippingFees",
  };

  const BASE = "https://www.bodystrands.com";
  const abs = (src: string) => (src.startsWith("http") ? src : `${BASE}${src}`);
  const productUrl = `${BASE}/shop/${product.id}`;
  // The price checkout charges (sale price when on sale) — must match the merchant feed's sale_price
  const offerFor = (variant: string | null) => ({
    "@type":          "Offer",
    url:              feedVariantUrl(productUrl, variant),
    price:            ((getSalePrice(product) ?? product.price) + feedVariantPriceAdd(product, variant)).toFixed(2),
    priceCurrency:    product.currency ?? "EUR",
    availability:     "https://schema.org/InStock",
    itemCondition:    "https://schema.org/NewCondition",
    priceValidUntil:  new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10),
    shippingDetails,
    hasMerchantReturnPolicy,
    seller: { "@type": "Organization", name: "Bodystrands" },
  });
  const common = {
    description:   product.description,
    material:      product.material ?? "Stainless Steel",
    brand:         { "@type": "Brand", name: "Bodystrands" },
    category:      product.category,
    ...(aggregateRating ? { aggregateRating } : {}),
    ...(reviewSchema.length > 0 ? { review: reviewSchema } : {}),
  };
  const images = (allImages.length > 0 ? allImages : [firstImage]).map(abs);
  const isSize = (v: string) => /\d\s*(cm|mm|in|")|^(xs|s|m|l|xl|xxl)\b/i.test(v.trim());
  const variants = product.variants ?? [];

  // Products sold in several versions (gold/silver, sizes, colours) are a ProductGroup whose
  // variants carry exactly the feed's IDs (lib/merchant.ts), so Google matches page ↔ feed.
  const productJsonLd = variants.length > 1
    ? {
        "@context":     "https://schema.org",
        "@type":        "ProductGroup",
        name:           product.name,
        productGroupID: product.id,
        url:            productUrl,
        image:          images,
        variesBy:       variants.some(isSize) ? ["https://schema.org/size"] : ["https://schema.org/color"],
        ...common,
        hasVariant: variants.map((v) => {
          const hero = feedVariantHero(product, v) ?? firstImage;
          return {
            "@type": "Product",
            sku:     feedVariantId(product, v),
            name:    `${product.name} — ${v}`,
            image:   abs(hero),
            url:     feedVariantUrl(productUrl, v),
            ...(isSize(v) ? { size: v } : { color: v.replace(/\s*Tone$/i, "") }),
            offers:  offerFor(v),
          };
        }),
      }
    : {
        "@context": "https://schema.org",
        "@type":    "Product",
        name:       product.name,
        sku:        feedVariantId(product, variants[0] ?? null),
        image:      images,
        itemCondition: "https://schema.org/NewCondition",
        ...common,
        offers:     offerFor(variants[0] ?? null),
      };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type":    "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home",  item: "https://www.bodystrands.com" },
      { "@type": "ListItem", position: 2, name: "Shop",  item: "https://www.bodystrands.com/shop" },
      { "@type": "ListItem", position: 3, name: product.name, item: `https://www.bodystrands.com/shop/${product.id}` },
    ],
  };

  return (
    <div className="pt-32 md:pt-36 pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <LocaleAlternates alternates={Object.fromEntries(Object.entries(productAlternates(product.id)).map(([lang, path]) => [lang, feedVariantUrl(path, initialVariant ?? null)]))} />

      <div className="max-w-7xl mx-auto px-6 md:px-10">

        {/* Breadcrumb */}
        <nav className="hidden md:flex md:mb-12 items-center gap-3 text-[0.55rem] tracking-[0.2em] uppercase text-[#8C7B6E]">
          <Link href="/" className="hover:text-[#A0622A] transition-colors">Home</Link>
          <span>/</span>
          <Link href="/shop" className="hover:text-[#A0622A] transition-colors">Shop</Link>
          <span>/</span>
          <span className="text-[#2C2220]">{product.name}</span>
        </nav>

        <ProductPageClient
          product={product}
          initialVariant={initialVariant}
          key={`${product.id}:${initialVariant ?? ""}`}
          setSlot={(() => {
            const set = getSetFor(product.id);
            const items = set?.productIds
              .map((id) => products.find((p) => p.id === id && p.active !== false))
              .filter((p): p is Product => !!p);
            return set && items && items.length >= 2 ? <ShopTheSet set={set} items={items} currentId={product.id} /> : null;
          })()}
        />
        <ProductFAQSection faq={getProductFAQs(product)} />
        <YouMayAlsoLike product={product} />
        <RecentlyViewed excludeId={product.id} />
      </div>
    </div>
  );
}
