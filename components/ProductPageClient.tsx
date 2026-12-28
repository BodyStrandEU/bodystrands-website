"use client";
import { useState, useEffect, useRef, isValidElement, cloneElement, type ReactNode } from "react";
import Link from "next/link";
import ProductGallery from "@/components/ProductGallery";
import BuyButton from "@/components/BuyButton";
import ProductDetails from "@/components/ProductDetails";
import type { Product } from "@/lib/products";
import { getSalePrice } from "@/lib/pricing";
import { effectiveSalePercent } from "@/lib/sale";
import { useCart } from "@/lib/cart";
import { COUNTRY_GROUPS, getShippingRate } from "@/lib/shipping";
import ChristmasArrivalBadge from "@/components/ChristmasArrivalBadge";
import WishlistButton from "@/components/WishlistButton";
import { trackRecentlyViewed } from "@/lib/recentlyViewed";
import SizeGuideButton from "@/components/SizeGuideButton";
import { useCurrency } from "@/lib/currency-context";
import { variantGroupSelections, feedVariantHero } from "@/lib/merchant";
import { useT } from "@/lib/i18n/useT";
import { measurePlaceholder } from "@/lib/i18n/ui";
import type { ProductI18n } from "@/lib/i18n/types";
import ProductReviews from "@/components/ProductReviews";
import { TrustBadgesRow } from "@/components/TrustBadges";
import { type Review, dedupeReviews } from "@/data/category-reviews";
import customerReviewsRaw from "@/data/customer-reviews.json";

// Raw (not deduped) — the same real review is intentionally stored once per product
// it applies to (e.g. one review duplicated across 14 near-identical anklets), and
// that per-product productId is exactly what "own reviews for this product" matches
// against below. Only dedupe when falling back to a shop-wide (not product-specific) count.
const ALL_REAL_REVIEWS: Review[] = Object.values(customerReviewsRaw as Record<string, Review[]>).flat();


function ShareButton({ name }: { name: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);

  async function handleShare() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({ title: name, url });
      } else {
        await navigator.clipboard.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 2200);
      }
    } catch {}
  }

  return (
    <button
      onClick={handleShare}
      aria-label={t("share")}
      className="flex items-center gap-1.5 text-[#8C7B6E]/60 hover:text-[#A0622A] transition-colors duration-200"
    >
      {done ? (
        <span className="text-[0.48rem] tracking-[0.18em] uppercase text-[#A0622A]">{t("copied")}</span>
      ) : (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
          <polyline points="16 6 12 2 8 6" />
          <line x1="12" y1="2" x2="12" y2="15" />
        </svg>
      )}
    </button>
  );
}

// `price` is always passed in as EUR — format() converts it to the visitor's local
// currency for display, same as every other price on this page.
const COUNTRY_NAMES = Object.fromEntries(COUNTRY_GROUPS.flatMap((g) => g.countries.map((c) => [c.code, c.name])));

// Shipping message for the shopper's country (auto-detected, or picked in "Ship to"), using the
// same rules the cart and checkout charge — lib/shipping.ts. Was a hard-coded "save up to €8 for
// EU, UK & North America", which was wrong for every zone (€5 EU/UK/CA, €15 US with a $100 minimum).
function useShippingMessage(price: number, fastNA = false): { text: ReactNode; done: boolean } | null {
  const { t, tNode } = useT();
  const { format, rates } = useCurrency();
  const { shippingCountry } = useCart();
  if (!shippingCountry) return null;
  const rate = getShippingRate(shippingCountry, price, rates, fastNA);
  const name = COUNTRY_NAMES[shippingCountry] ?? shippingCountry;
  if (rate.freeThreshold == null) {
    return { done: false, text: tNode("shippingTo", { name, price: <span className="text-[#2C2220]">{format(rate.amount / 100)}</span> }) };
  }
  if (rate.amount === 0) return { done: true, text: t("freeShippingTo", { name }) };
  const remaining = rate.freeThreshold - price;
  return {
    done: false,
    text: tNode("addMoreFree", { remaining: <span className="text-[#2C2220] font-medium">{format(remaining)}</span>, name, save: format(rate.amount / 100) }),
  };
}

// What to ask for in the optional measurements box, by category. Anything not listed falls back to a
// general prompt. The note itself is free text (max 300 chars) and is not tied to the product's flag.
const MEASURE_PLACEHOLDER: Record<string, string> = {
  "Belly Chains":       "e.g. Waist 78cm (around where you'll wear it)",
  "Body Chains":        "e.g. Bust 90cm, waist 72cm, hips 98cm",
  "Back Chains":        "e.g. Neck 34cm, length down your back 45cm",
  "Shoulder Chains":    "e.g. Shoulder width 44cm, arm 50cm",
  "Anklets":            "e.g. Ankle 22cm",
  "Foot Chains":        "e.g. Ankle 22cm, foot length 25cm",
  "Leg Chains":         "e.g. Thigh 55cm",
  "Bracelets":          "e.g. Wrist 16cm",
  "Hand Chains":        "e.g. Wrist 16cm, hand length 17cm",
  "Necklaces":          "e.g. Neck 34cm, preferred length 40cm",
  "Head Chains":        "e.g. Head circumference 56cm",
  "Eyeglasses Chains":  "e.g. Preferred length 70cm",
  "Bikini Clip Chains": "e.g. Waist 70cm, hips 95cm",
};
const MEASURE_FALLBACK = "Your measurements, body type or any fit details";

function ShippingNudge({ price, fastNA }: { price: number; fastNA?: boolean }) {
  const { t } = useT();
  const msg = useShippingMessage(price, fastNA);
  if (!msg) return null;
  if (msg.done) {
    return (
      <p className="mt-2.5 text-[0.58rem] tracking-[0.12em] uppercase text-[#A0622A] flex items-center gap-1.5">
        <span>✓</span><span>{msg.text}</span>
      </p>
    );
  }
  return (
    <p className="mt-2.5 text-[0.58rem] tracking-[0.1em] uppercase text-[#8C7B6E] leading-relaxed">
      {msg.text}{" — "}
      <Link href="/shop" className="text-[#A0622A] underline underline-offset-2 hover:text-[#8A5222] transition-colors">
        {t("browseMore")}
      </Link>
    </p>
  );
}

function StickyShippingLine({ price, fastNA }: { price: number; fastNA?: boolean }) {
  const msg = useShippingMessage(price, fastNA);
  if (!msg) return null;
  return (
    <p className={`text-[0.55rem] tracking-[0.08em] uppercase text-center ${msg.done ? "text-[#A0622A]" : "text-[#8C7B6E]"}`}>
      {msg.done ? "✓ " : ""}{msg.text}
    </p>
  );
}

const SWATCH_COLORS: Record<string, string> = {
  "Gold Tone": "#C8A84B",
  "Silver Tone": "#A8A8A8",
  "White":       "#EFEAE4",
  "Purple":      "#B79BD1",
  "Pink":        "#E7A3BD",
  "Red":         "#C23A4A",
};

export default function ProductPageClient({ product, setSlot, i18n, initialVariant }: { product: Product; setSlot?: ReactNode; i18n?: ProductI18n; initialVariant?: string }) {
  const { t, locale, cat } = useT();
  // Display-only overlay: ids, option values and cart/checkout keys stay the English catalog values.
  const dName = i18n?.name ?? product.name;
  const dOpt = (s: string) => i18n?.optionLabels?.[s] ?? s;
  const dGroup = (s: string) => i18n?.groupLabels?.[s] ?? s;
  const { add: addToCart, openDrawer, shippingCountry, setShippingCountry } = useCart();
  const [activeVariant, setActiveVariant] = useState<string>(
    initialVariant ?? product.variants?.[0] ?? ""
  );
  const [groupSelections, setGroupSelections] = useState<Record<string, string>>(() => variantGroupSelections(product, initialVariant));
  const [measurementNote, setMeasurementNote] = useState("");
  const [showSticky, setShowSticky]           = useState(false);
  const [addedMsg, setAddedMsg]               = useState(false);
  const buyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setShowSticky(!e.isIntersecting), { threshold: 0 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Flag on <body> while the sticky buy bar is up, so the floating WhatsApp button lifts above it
  useEffect(() => {
    if (showSticky) document.body.dataset.stickyBuy = "1";
    else delete document.body.dataset.stickyBuy;
    return () => { delete document.body.dataset.stickyBuy; };
  }, [showSticky]);

  useEffect(() => {
    trackRecentlyViewed(product.id);
    // GA4 had no view_item event, so the funnel started at add_to_cart and product views were invisible.
    const w = window as Window & { gtag?: (...a: unknown[]) => void };
    const price = getSalePrice(product) ?? product.price;
    w.gtag?.("event", "view_item", {
      currency: product.currency,
      value: price,
      items: [{ item_id: product.id, item_name: product.name, item_category: product.category, price, quantity: 1 }],
    });
  }, [product.id]);

  // If a variantGroup covers the same options as variants (e.g. Finish dropdown + optionPrices),
  // sync activeVariant from that dropdown so the gallery hero updates, and suppress duplicate swatches.
  const finishGroup = (product.variantGroups ?? []).find(
    (g) => g.options && product.variants?.some((v) => g.options!.includes(v))
  );
  useEffect(() => {
    if (finishGroup && groupSelections[finishGroup.label]) {
      setActiveVariant(groupSelections[finishGroup.label]);
    }
  }, [groupSelections, finishGroup?.label]);

  const { format, rates } = useCurrency();

  // Header badge = SHOP-WIDE rating on every product (user decision Nov 20, 2026: most products
  // have 0-2 reviews, so the badge shows the whole shop's social proof; clicking it scrolls to
  // #reviews where this product's own reviews come first, then other products'). The Google
  // schema markup stays own-reviews-only (shop/[id]/page.tsx).
  const badgeReviews = dedupeReviews(ALL_REAL_REVIEWS);
  const badgeAvg = badgeReviews.length > 0
    ? badgeReviews.reduce((s, r) => s + r.rating, 0) / badgeReviews.length
    : 0;

  // Sum price add-ons from selected options
  const priceAdd = (product.variantGroups ?? []).reduce((sum, group) => {
    if (group.type === "text") return sum;
    const selected = groupSelections[group.label];
    if (!selected || !group.optionPrices) return sum;
    return sum + (group.optionPrices[selected] ?? 0);
  }, 0);

  const salePrice = getSalePrice(product);
  const totalPrice = (salePrice ?? product.price) + priceAdd;
  const originalTotal = product.price + priceAdd; // pre-sale total, for strikethrough display only

  const allGroupsSelected =
    !product.variantGroups ||
    product.variantGroups.every((g) => {
      const val = groupSelections[g.label];
      if (g.type === "text") return val && val.trim().length > 0;
      return !!val;
    });

  const combinedVariant =
    [
      activeVariant,
      ...(product.variantGroups
        ?.filter((g) => g !== finishGroup) // already shown as the active variant — don't list "Gold Tone — Finish: Gold Tone"
        .map((g) => {
          const val = groupSelections[g.label];
          if (!val) return null;
          return `${g.label}: ${val}`;
        })
        .filter(Boolean) ?? []),
    ]
      .filter(Boolean)
      .join(" — ") || undefined;

  function handleAddToCart() {
    if (!allGroupsSelected) return;
    addToCart({
      productId:   product.id,
      productName: product.name,
      variant:     combinedVariant,
      priceAdd,
      groupSelections,
      unitPrice:   totalPrice,
      image:       feedVariantHero(product, activeVariant || null) ?? product.images?.[0],
      currency:    product.currency,
      measurementNote: measurementNote.trim() || undefined,
    });
    setAddedMsg(true);
    setTimeout(() => setAddedMsg(false), 2000);
    openDrawer(); // show the cart with its Checkout button right away
    if (typeof window !== "undefined") {
      const w = window as Window & { fbq?: (...a: unknown[]) => void; gtag?: (...a: unknown[]) => void };
      w.fbq?.("track", "AddToCart", { content_ids: [product.id], content_name: product.name, content_type: "product", value: totalPrice, currency: product.currency });
      w.gtag?.("event", "add_to_cart", { currency: product.currency, value: totalPrice, items: [{ item_id: product.id, item_name: product.name, item_variant: combinedVariant ?? "", price: totalPrice, quantity: 1 }] });
      fetch("/api/cart-add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, variant: combinedVariant ?? undefined }),
      }).catch(() => {});
    }
  }

  return (
    <>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-16 items-start">

      {/* Gallery — full bleed on mobile */}
      <div className="-mx-6 md:mx-0 md:col-start-1 md:row-start-1">
        <ProductGallery product={i18n ? { ...product, name: i18n.name, altText: i18n.altText } : product} activeVariant={activeVariant} />
      </div>

      {/* Details + purchase controls — spans both rows on desktop so it stays beside
          the gallery + reviews stack below it, not just the gallery alone */}
      <div className="flex flex-col gap-4 md:gap-6 px-0 md:sticky md:top-32 md:col-start-2 md:row-start-1 md:row-span-2">

        <div className="flex items-center justify-between">
          <p className="text-[0.55rem] tracking-[0.25em] uppercase text-[#A0622A]">
            {cat(product.category)}
          </p>
          <div className="flex items-center gap-4">
            <WishlistButton productId={product.id} productName={product.name} variant="page" />
            <ShareButton name={dName} />
          </div>
        </div>

        <h1 className="font-heading text-[2rem] leading-tight md:text-5xl font-light text-[#2C2220]">
          {dName}
        </h1>

        {/* Inline star rating — real data: this product's own reviews if it has any,
            otherwise the shop-wide average. Hidden entirely if there's no real review data yet. */}
        {badgeReviews.length > 0 && (
        <button
          type="button"
          onClick={() => document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          className="flex items-center gap-2.5 group/stars"
        >
          <div className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <svg key={i} width="13" height="13" viewBox="0 0 24 24" fill={i <= Math.round(badgeAvg) ? "#A0622A" : "none"} stroke={i <= Math.round(badgeAvg) ? "#A0622A" : "#D4B8A8"} strokeWidth="1.5">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
            ))}
          </div>
          <span className="text-[0.65rem] tracking-[0.12em] text-[#8C7B6E] group-hover/stars:text-[#A0622A] group-hover/stars:underline underline-offset-2 transition-colors">{badgeAvg.toFixed(1)} · {badgeReviews.length} {badgeReviews.length !== 1 ? t("shopReviews") : t("shopReview")}</span>
        </button>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="text-2xl font-light text-[#2C2220] tracking-wide">
              {format(totalPrice)}
              {priceAdd > 0 && (
                <span className="text-sm text-[#8C7B6E] ml-2 font-light">
                  (+{format(priceAdd)})
                </span>
              )}
            </span>
            {salePrice !== null && (
              <>
                <span className="text-base font-light text-[#8C7B6E]/60 line-through tracking-wide">
                  {format(originalTotal)}
                </span>
                <span className="text-[0.55rem] tracking-[0.18em] uppercase text-[#FDF9F7] bg-[#A0622A] px-2 py-0.5">
                  −{effectiveSalePercent(product)}%
                </span>
              </>
            )}
          </div>
        </div>

        <div className="h-px bg-[#E8B4A8]/40" />

        <p className="text-sm font-light leading-relaxed tracking-wide text-[#8C7B6E]">
          {i18n?.description ?? product.description}
        </p>
        {/* AI image disclosure — same wording as every Etsy listing (Etsy AI policy, Oct 2026;
            California SB 1050 requires it for AI-generated models from Jan 1, 2027). Keep "AI-generated".
            Oct 24, 2026: paired with a reassurance + guarantee line so the disclosure reads as
            confidence, not a buried confession. */}
        <p className="-mt-3 text-xs font-light leading-relaxed tracking-wide text-[#8C7B6E]/80 italic">
          {t("photoNote")}
          <br />
          {t("handmadeLine")}{" "}
          <Link href="/return-policy" className="underline hover:text-[#A0622A] transition-colors not-italic">
            {t("returnPolicy")}
          </Link>{" "}
          {t("notHappy")}
        </p>

        <div className="h-px bg-[#E8B4A8]/40" />

        {/* Size guide for fixed-size products (no selectable Size variantGroup to attach
            the button to) — e.g. a necklace with one fixed chain length. Products that DO
            have a "Size" variantGroup get the button attached to that selector instead,
            below, so it isn't shown twice. */}
        {product.sizeGuideImage && !product.variantGroups?.some((g) => (g.label ?? "").toLowerCase().includes("size")) && (
          <div className="flex justify-end">
            <SizeGuideButton image={product.sizeGuideImage} label={t("sizeGuide")} />
          </div>
        )}

        {/* Optional tailored-fit measurements — every piece is tailored for free except rings. Collapsed by default, never required */}
        {product.category !== "Rings" && (
          <details className="group">
            <summary className="cursor-pointer select-none text-[0.6rem] tracking-[0.15em] uppercase text-[#A0622A] hover:text-[#8a5224] transition-colors">
              {t("measureSummary")}
            </summary>
            <textarea
              value={measurementNote}
              onChange={(e) => setMeasurementNote(e.target.value.slice(0, 300))}
              placeholder={(locale !== "en" ? measurePlaceholder(locale, product.category) : undefined) ?? MEASURE_PLACEHOLDER[product.category] ?? (locale !== "en" ? t("measureFallback") : MEASURE_FALLBACK)}
              rows={2}
              maxLength={300}
              className="mt-2 w-full border border-[#E8B4A8]/50 px-3 py-2 text-xs font-light text-[#2C2220] placeholder:text-[#8C7B6E]/50 focus:outline-none focus:border-[#A0622A] resize-none"
            />
            <p className="mt-1 text-[0.55rem] tracking-wide text-[#8C7B6E]">{t("measureHint")}</p>
            {product.measureGuideImage && (
              <div className="mt-2">
                <SizeGuideButton image={product.measureGuideImage} label={t("howToMeasure")} />
              </div>
            )}
          </details>
        )}

        {/* Finish selector — hidden when a variantGroup already covers the same options */}
        {product.variants && product.variants.length > 1 && !finishGroup && (
          <div>
            <p className="text-[0.55rem] tracking-[0.25em] uppercase text-[#8C7B6E] mb-3">
              {t("finish")} —{" "}
              <span className="text-[#2C2220]">{dOpt(activeVariant)}</span>
            </p>
            <div className="flex gap-3 flex-wrap">
              {product.variants.map((v) => (
                <button
                  key={v}
                  onClick={() => setActiveVariant(v)}
                  aria-label={dOpt(v)}
                  className={`flex items-center gap-2 px-4 py-3 border text-[0.58rem] tracking-[0.15em] uppercase transition-all duration-200 ${
                    activeVariant === v
                      ? "border-[#2C2220] text-[#2C2220]"
                      : "border-[#E8B4A8]/50 text-[#8C7B6E] hover:border-[#2C2220]"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: SWATCH_COLORS[v] ?? "#888" }}
                  />
                  {dOpt(v)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Customer selectors */}
        {product.variantGroups?.map((group) => (
          <div key={group.label}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[0.55rem] tracking-[0.25em] uppercase text-[#8C7B6E]">
                {dGroup(group.label)}
                {group.type !== "text" && (
                  !groupSelections[group.label] ? (
                    <span className="ml-2 text-[#A0622A]">{t("pleaseSelect")}</span>
                  ) : (
                    <span className="ml-2 text-[#2C2220]">— {dOpt(groupSelections[group.label])}</span>
                  )
                )}
              </p>
              {(group.label ?? "").toLowerCase().includes("size") && (
                <SizeGuideButton image={product.sizeGuideImage} label={t("sizeGuide")} />
              )}
            </div>

            {group.type === "text" ? (
              <input
                type="text"
                value={groupSelections[group.label] ?? ""}
                onChange={(e) =>
                  setGroupSelections((prev) => ({ ...prev, [group.label]: e.target.value }))
                }
                placeholder={group.placeholder ?? t("enter", { label: locale === "en" ? group.label.toLowerCase() : dGroup(group.label) })}
                className="w-full border border-[#E8B4A8]/50 px-4 py-3 text-sm font-light text-[#2C2220] tracking-wide placeholder:text-[#8C7B6E]/60 focus:outline-none focus:border-[#2C2220] transition-colors bg-transparent"
              />
            ) : (
              <div className="flex gap-3 flex-wrap">
                {(group.options ?? []).map((opt) => {
                  const add = group.optionPrices?.[opt];
                  return (
                    <button
                      key={opt}
                      onClick={() =>
                        setGroupSelections((prev) => ({ ...prev, [group.label]: opt }))
                      }
                      className={`px-4 py-3 border text-[0.58rem] tracking-[0.15em] uppercase transition-all duration-200 ${
                        groupSelections[group.label] === opt
                          ? "border-[#2C2220] text-[#2C2220]"
                          : "border-[#E8B4A8]/50 text-[#8C7B6E] hover:border-[#2C2220]"
                      }`}
                    >
                      {dOpt(opt)}
                      {add ? <span className="ml-1 normal-case">+{format(add)}</span> : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {/* Shipping destination selector */}
        <div>
          <p className="text-[0.55rem] tracking-[0.25em] uppercase text-[#8C7B6E] mb-2">
            {t("shipTo")}
          </p>
          <div className="relative">
            <select
              value={shippingCountry}
              onChange={(e) => setShippingCountry(e.target.value)}
              className="w-full border border-[#E8B4A8]/50 bg-transparent px-4 py-3 text-[0.65rem] tracking-wide text-[#2C2220] focus:outline-none focus:border-[#2C2220] transition-colors appearance-none cursor-pointer"
              style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='10' height='6' viewBox='0 0 10 6' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%238C7B6E' stroke-width='1.2' stroke-linecap='round'/%3E%3C/svg%3E")`, backgroundRepeat: "no-repeat", backgroundPosition: "right 14px center" }}
            >
              <option value="">{t("selectCountry")}</option>
              {COUNTRY_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {shippingCountry && (() => {
            const rate = getShippingRate(shippingCountry, totalPrice, rates, product.fastShipNA);
            const fastNote = product.fastShipNA && (shippingCountry === "US" || shippingCountry === "CA");
            return (
              <p className="mt-1.5 text-[0.58rem] tracking-[0.1em] uppercase text-[#8C7B6E] flex items-center gap-2">
                <span className="w-1 h-1 bg-[#A0622A] rounded-full inline-block flex-shrink-0" />
                {rate.amount === 0
                  ? <span className="text-[#A0622A]">{t("freeShippingDays", { min: rate.deliveryMin, max: rate.deliveryMax })}</span>
                  : <span>{t("paidShippingDays", { price: format(rate.amount / 100), min: rate.deliveryMin, max: rate.deliveryMax })}</span>
                }
                {fastNote && <span className="normal-case tracking-normal text-[#8C7B6E]/80">{t("fastNote")}</span>}
              </p>
            );
          })()}
          {shippingCountry && <ChristmasArrivalBadge country={shippingCountry} className="mt-2" />}
          {!shippingCountry && (
            <p className="mt-1.5 text-[0.55rem] tracking-[0.1em] uppercase text-[#8C7B6E]/60">
              {t("selectCountryHint")}
            </p>
          )}
        </div>

        {/* Buttons — observed for sticky bar visibility */}
        <div ref={buyRef} className="flex flex-col gap-2">
          {/* Add to Cart */}
          <button
            onClick={handleAddToCart}
            disabled={!allGroupsSelected}
            title={!allGroupsSelected ? t("completeOptions") : undefined}
            className="btn-primary-filled w-full text-center py-4 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {addedMsg ? t("addedToCart") : !allGroupsSelected ? t("completeOptions") : t("addToCart")}
          </button>

          {/* Buy Now — direct checkout */}
          <BuyButton
            productId={product.id}
            variant={combinedVariant}
            groupSelections={groupSelections}
            measurementNote={measurementNote.trim() || undefined}
            disabled={!allGroupsSelected}
            secondary
          />

          <ShippingNudge price={totalPrice} fastNA={product.fastShipNA} />
        </div>

        {/* Trust badges */}
        <div className="border-t border-[#E8B4A8]/40 pt-5">
          <TrustBadgesRow hideTarnish={!!product.material} />
        </div>

        <ProductDetails
          fullDescription={i18n?.fullDescription ?? product.fullDescription}
          specs={i18n?.specs ?? product.specs}
        />

        {/* Shop the Set — right under the details so mobile shoppers see it before the reviews.
            Gets the chosen finish so the whole set switches colour with it. */}
        {isValidElement<{ activeVariant?: string }>(setSlot) ? cloneElement(setSlot, { activeVariant }) : setSlot}
      </div>

      {/* Reviews — sits below the gallery on desktop (col 1, row 2); on mobile
          it naturally falls after the buy panel so the CTA stays up top */}
      <ProductReviews category={product.category} productId={product.id} className="md:col-start-1 md:row-start-2" />
    </div>

    {/* Sticky mobile buy bar */}
    {showSticky && (
      <div className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-[#FDF9F7]/95 backdrop-blur-sm border-t border-[#E8B4A8]/40 px-4 pt-3 pb-4 flex flex-col gap-1.5 shadow-[0_-4px_24px_rgba(44,34,32,0.08)] animate-slide-up">
        <div className="flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-[0.55rem] tracking-[0.15em] uppercase text-[#8C7B6E] truncate">{dName}</p>
            <p className="text-base font-light text-[#2C2220] tracking-wide">{format(totalPrice)}</p>
          </div>
          <button
            onClick={() => {
              // Options not picked yet → take them back up to the selectors instead of adding blind
              if (!allGroupsSelected) { buyRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
              handleAddToCart();
            }}
            className="flex-shrink-0 bg-[#2C2220] text-[#FDF9F7] px-6 py-3 min-h-[44px] text-[0.6rem] tracking-[0.2em] uppercase transition-colors hover:bg-[#A0622A]"
          >
            {addedMsg ? t("added") : !allGroupsSelected ? t("selectOptions") : t("addToCart")}
          </button>
        </div>
        <StickyShippingLine price={totalPrice} fastNA={product.fastShipNA} />
      </div>
    )}
    </>
  );
}
