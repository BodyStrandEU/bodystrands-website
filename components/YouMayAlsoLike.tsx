import { products } from "@/lib/products";
import type { Product } from "@/lib/products";
import ProductCard from "@/components/ProductCard";
import { loadProductTx } from "@/lib/i18n/server";
import { productPath, type AltLocale } from "@/lib/i18n/config";
import { translate } from "@/lib/i18n/ui";

export default async function YouMayAlsoLike({ product, locale }: { product: Product; locale?: AltLocale }) {
  const picked = (product.relatedIds ?? [])
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => !!p && p.id !== product.id && p.active !== false);
  const pickedIds = new Set(picked.map((p) => p.id));
  const related = [
    ...picked,
    ...products.filter(
      (p) => p.id !== product.id && !pickedIds.has(p.id) && p.category === product.category && p.active !== false && !p.plusSize && p.audience !== "men",
    ),
  ].slice(0, 4);

  if (related.length === 0) return null;

  // Localized page: link to a related product's own translated page when one exists (never to a thin page).
  const tx = locale ? await Promise.all(related.map((p) => loadProductTx(locale, p.id))) : [];

  return (
    <section className="mt-20 md:mt-28 pb-8">
      <div className="flex items-center gap-5 mb-8">
        <div className="flex-1 h-px bg-[#E8B4A8]/30" />
        <h2 className="font-heading text-2xl md:text-3xl font-light text-[#2C2220] whitespace-nowrap tracking-wide">
          {locale ? translate(locale, "youMayAlsoLike") : "You May Also Like"}
        </h2>
        <div className="flex-1 h-px bg-[#E8B4A8]/30" />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-2 gap-y-6 md:gap-x-6 md:gap-y-10">
        {related.map((p, i) => (
          <ProductCard key={p.id} product={p} displayName={tx[i]?.name} href={tx[i] && locale ? productPath(locale, p.id) : undefined} />
        ))}
      </div>
    </section>
  );
}
