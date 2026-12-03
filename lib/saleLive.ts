import { products } from "@/lib/products";
import { activeSale } from "@/lib/sale";

/** True when any sale is live right now: a sitewide phase (Black Friday etc.) or at least one
 *  active product with its own admin-set sale percent. Used to hide the Sale links when empty. */
export function salesLive(now: number = Date.now()): boolean {
  if (activeSale(now)) return true;
  return products.some((p) => p.active !== false && (p.salePercent ?? 0) > 0);
}
