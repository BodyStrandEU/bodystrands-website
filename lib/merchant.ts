import type { Product } from "@/lib/products";

// One source for the IDs Google Merchant Center sees, used by both the merchant feed and the
// product pages' structured data. When they differ, Google counts the page's product as
// "not in Merchant Center" and adds a duplicate from the crawl (Oct 2026 email: 94 products).
export const feedVariantId = (product: Product, variant: string | null) =>
  variant ? `${product.id}-${variant.toLowerCase().replace(/\s+/g, "-")}` : product.id;


// Keep Merchant Center item IDs stable. The selection parameter uses the exact catalog
// option (URL-encoded, including spaces, quotes and size labels). Only the dedicated
// variant route reads the query on the server; normal product pages stay prebuilt.
// The canonical
// product page and every localized canonical continue to be the base URL.
export const feedVariantUrl = (baseUrl: string, variant: string | null) =>
  variant ? `${baseUrl}/variant?variant=${encodeURIComponent(variant)}` : baseUrl;

export function resolveFeedVariant(product: Product, value: unknown): string | undefined {
  return typeof value === "string" && product.variants?.includes(value) ? value : undefined;
}

// Some products use an option group instead of a standalone finish/size swatch.
// Initialize only the matching catalog group, not unrelated personalization fields.
export function variantGroupSelections(product: Product, variant?: string): Record<string, string> {
  if (!variant) return {};
  const group = product.variantGroups?.find(g => g.type !== "text" && g.options?.some(o => product.variants?.includes(o)));
  return group?.options?.includes(variant) ? { [group.label]: variant } : {};
}

export function feedVariantPriceAdd(product: Product, variant: string | null): number {
  const selections = variantGroupSelections(product, variant ?? undefined);
  return (product.variantGroups ?? []).reduce((sum, group) => {
    const selected = selections[group.label];
    return selected && group.options?.includes(selected) && group.type !== "text"
      ? sum + (group.optionPrices?.[selected] ?? 0) : sum;
  }, 0);
}

// Use the explicit finish hero even when it isn't in the shared gallery. A variant
// with no dedicated photograph (for example, bracelet lengths) uses the base photo.
export function feedVariantHero(product: Product, variant: string | null): string | undefined {
  const images = variant ? product.variantImages?.[variant] : undefined;
  return (variant ? product.variantHeroes?.[variant] : undefined) ?? images?.[0] ?? product.gallery?.[0] ?? product.images?.[0];
}
