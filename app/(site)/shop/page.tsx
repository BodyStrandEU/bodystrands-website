import { CATEGORY_IMAGES, previewImages } from "@/lib/categoryImages";
import { getSalePrice } from "@/lib/pricing";
import { categorySeo } from "@/lib/seo-overrides";
import LocaleAlternates from "@/components/LocaleAlternates";
import { collectionAlternates, hreflangMap, hasTranslations } from "@/lib/i18n/server";
import Link from "next/link";
import { Suspense } from "react";
import { CATEGORY_CONTENT } from "@/lib/category-content";
import BuyingGuide from "@/components/BuyingGuide";
import CategoryFilter from "@/components/CategoryFilter";
import CategoryTiles from "@/components/CategoryTiles";
import CollapsibleAllPieces from "@/components/CollapsibleAllPieces";
import ShopGridClient from "@/components/ShopGridClient";
import { products, CATEGORIES, CATEGORY_ORDER } from "@/lib/products";
import type { Category } from "@/lib/products";
import type { Metadata } from "next";

const CATEGORY_META: Record<string, { title: string; description: string }> = {
  "Rings": { title: "Birthstone Rings & Evil Eye Rings | Bodystrands", description: "Dainty birthstone stacking rings in all 12 birth month colours, an adjustable evil eye ring and a natural rhodochrosite ring, €19.20." },
  "Leg Chains": { title: "Thigh Chains & Leg Chains — Gold & Silver | Bodystrands", description: "Slip-on thigh chains, a birthstone thigh chain and a waist-to-thigh chain in gold and silver stainless steel. From €28." },
  "Belly Chains":       { title: "Belly Chains & Waist Chains — Waterproof Body Jewelry | Bodystrands", description: "Shop belly chains and waist chains in waterproof stainless steel. Gold and silver, adjustable and plus size fits. Handcrafted in Portugal and Canada from €17.50." },
  "Back Chains":        { title: "Back Necklaces & Back Chain Jewelry for Backless Dresses | Bodystrands", description: "Dainty back chain necklaces and backdrop jewelry for backless dresses and wedding gowns. Tarnish-resistant stainless steel, handmade in Portugal and Canada." },
  "Body Chains":        { title: "Body Chains — Festival & Beach Body Jewelry | Bodystrands", description: "Handmade body chains for festivals, beach days, and everyday wear. Waterproof stainless steel in gold and silver. Made in Portugal and Canada." },
  "Shoulder Chains":    { title: "Shoulder Chains — Gold & Silver | Bodystrands", description: "Shop shoulder chains and off-shoulder necklaces for weddings, festivals, and everyday wear. Handcrafted stainless steel, made in Portugal and Canada." },
  "Anklets": { title: "Anklets — Gold & Silver | Bodystrands", description: "Dainty anklets in gold and silver stainless steel — initial, birthstone, pearl and beach styles from €22." },
  "Foot Chains": { title: "Foot Chains & Barefoot Sandals — Gold & Silver | Bodystrands", description: "Barefoot sandals and toe chain anklets in gold and silver stainless steel, adjustable and plus size fits, from €24." },
  "Bracelets": { title: "Charm Bracelets — Birth Flower, Zodiac & Initial | Bodystrands", description: "Personalised charm bracelets — birth flower, zodiac, birthstone and initial — plus pearl, cross and dainty chain bracelets, with plus size options. From €14." },
  "Necklaces": { title: "Initial Necklaces, Chokers & Layered Necklaces | Bodystrands", description: "Initial and monogram necklaces, cross and pearl chokers, dragonfly and evil eye pendants, and ready-layered necklace stacks in gold and silver. From €20." },
  "Hand Chains": { title: "Hand Chains — Boho, Pearl & Finger Chains | Bodystrands", description: "Hand chains that join a bracelet to a ring — boho, pearl and minimal styles in gold and silver stainless steel, with adjustable fit. From €24." },
  "Head Chains": { title: "Forehead Chains & Bridal Head Chains | Bodystrands", description: "Forehead chains, bridal head chains and hair vine chains for weddings and festivals — pearl and fine chain styles in gold and silver. From €24." },
  "Eyeglasses Chains": { title: "Eyeglasses Chains — Stainless Steel Glasses Chains | Bodystrands", description: "Stainless steel eyeglasses and sunglasses chains with rubber grips — minimal, pearl and beaded styles in gold and silver. From €16." },
  "Bikini Clip Chains": { title: "Bikini Chains — Clip-On Beach Body Jewelry | Bodystrands", description: "Clip-on bikini chains that attach to straps, waistbands or bras — beaded and birthstone styles in stainless steel, €24." },
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}): Promise<Metadata> {
  const { category } = await searchParams;
  if (category && CATEGORY_META[category]) {
    return {
      ...CATEGORY_META[category],
      ...categorySeo(category),
      alternates: {
        canonical: `/shop?category=${encodeURIComponent(category)}`,
        ...(hasTranslations(collectionAlternates(category)) ? { languages: hreflangMap(collectionAlternates(category)) } : {}),
      },
      // This category's own worn-jewelry photo for Google and link previews
      ...(CATEGORY_IMAGES[category] ? previewImages(CATEGORY_IMAGES[category], `${category} worn by a model — Bodystrands`) : {}),
    };
  }
  return {
    title: "Shop — Handmade Body Jewelry | Bodystrands",
    description: "Shop handmade body chains, belly chains, back chains, anklets and more. All pieces crafted in waterproof stainless steel, handmade in Portugal and Canada.",
    alternates: { canonical: "/shop" },
  };
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;

  const isValidCategory = (c: string): c is Category =>
    (CATEGORIES as readonly string[]).includes(c);

  // Plus size pieces live on /plus-size only, men's pieces on /men only — both
  // excluded here so they don't also appear mixed into general category browsing.
  const activeProducts = products.filter((p) => p.active !== false && !p.plusSize && p.audience !== "men");

  const isFiltered = !!(category && isValidCategory(category));
  const filtered   = isFiltered
    ? activeProducts.filter((p) => p.category === category)
    : activeProducts;

  const activeLabel = isFiltered ? category : "All Pieces";
  const content = isFiltered ? CATEGORY_CONTENT[category] : undefined;

  // Group by category in the admin-editable display order when showing all
  const grouped = isFiltered
    ? null
    : CATEGORY_ORDER
        .map((cat) => ({
          category: cat,
          items: activeProducts.filter((p) => p.category === cat),
        }))
        .filter((g) => g.items.length > 0);

  return (
    <div className="min-h-screen pt-28 md:pt-32 pb-24">
      {isFiltered && category && <LocaleAlternates alternates={collectionAlternates(category)} />}
      <div className="max-w-7xl mx-auto px-1 md:px-10">

        {/* Page header */}
        <div className="mb-8 md:mb-12 px-2 md:px-0">
          <p className="text-[0.52rem] tracking-[0.35em] uppercase text-[#A0622A] mb-3">Bodystrands</p>
          <h1 className="font-heading text-5xl md:text-6xl font-light text-[#2C2220] leading-none">
            {activeLabel}
          </h1>
          <p className="mt-3 text-[0.6rem] tracking-[0.15em] uppercase text-[#8C7B6E]">
            {filtered.length} {filtered.length === 1 ? "piece" : "pieces"}
          </p>
          {content && (
            <p className="mt-5 max-w-2xl text-sm font-light leading-loose tracking-wide text-[#2C2220]/80">
              {/* "from €X" in the intro always shows the category's current lowest price (sale included) */}
              {content.intro.replace(/from €[\d.]+/, `from €${Math.min(...filtered.map((p) => getSalePrice(p) ?? p.price)).toFixed(2).replace(/\.00$/, "")}`)}
            </p>
          )}
        </div>

        {/* Category filter — horizontal row above the grid, same on every breakpoint */}
        {isFiltered ? (
          <Suspense fallback={null}>
            <CategoryFilter />
          </Suspense>
        ) : (
          <CategoryTiles
            tiles={(grouped ?? []).map((g) => ({
              category: g.category,
              count: g.items.length,
              fallback: g.items[0]?.images?.[0],
            }))}
          />
        )}
      </div>

      {/* Full-bleed grid — breaks out of the max-w-7xl container so product photos
          run edge-to-edge like SKIMS', instead of being boxed in by page margins. */}
      {isFiltered ? (
        <ShopGridClient filtered={filtered} grouped={grouped} />
      ) : (
        <CollapsibleAllPieces count={filtered.length}>
          <ShopGridClient filtered={filtered} grouped={grouped} noPriority />
        </CollapsibleAllPieces>
      )}

      {/* Buying guide + FAQ — gives Google (and shoppers) the words to match searches
          like "back necklace" or "arm chain" that the product grid alone can't. */}
      {content && (
        <div className="max-w-7xl mx-auto px-1 md:px-10">
          <BuyingGuide label={`${activeLabel} Guide`} content={content} />
        </div>
      )}
      {/* Plain crawlable product links (cards navigate with JS and the grid is collapsed),
          so Google and screen readers still see every piece as a real link. Closed by default,
          at the very bottom, so shoppers never see it unless they open it. */}
      {!isFiltered && grouped && (
        <details className="max-w-7xl mx-auto px-4 md:px-10 mt-16 group">
          <summary className="cursor-pointer list-none text-[0.55rem] tracking-[0.25em] uppercase text-[#8C7B6E] hover:text-[#2C2220] transition-colors">
            All pieces by category <span className="inline-block transition-transform group-open:rotate-180">↓</span>
          </summary>
          <nav aria-label="All pieces by category" className="mt-5">
            {grouped.map((g) => (
              <div key={g.category} className="mb-5">
                <p className="text-[0.55rem] tracking-[0.25em] uppercase text-[#A0622A] mb-2">
                  <Link href={`/shop?category=${encodeURIComponent(g.category)}`}>{g.category}</Link>
                </p>
                <p className="text-xs font-light leading-relaxed text-[#8C7B6E]">
                  {g.items.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && " · "}
                      <Link href={`/shop/${p.id}`} className="hover:text-[#2C2220]">{p.name}</Link>
                    </span>
                  ))}
                </p>
              </div>
            ))}
          </nav>
        </details>
      )}
    </div>
  );
}
