import { createHmac, timingSafeEqual } from "crypto";
import type Stripe from "stripe";
import { products, type Product } from "@/lib/products";

// "Make sheet": one page per paid order that gathers everything Elvan needs to make the
// pieces (finish, size, measurement notes, specs, size guide) for ONE or MANY products.
// The owner "Cha-Ching" email links to it. The link is signed per order so it can be opened
// from the email without logging in, but can't be guessed or edited to open another order.

const SITE = "https://www.bodystrands.com";

export type OrderLine = {
  productId?: string;       // undefined if the line couldn't be matched to a catalog product
  name: string;             // product name without the variant part
  variant?: string;         // "Gold Tone — Size: Plus 2" (finish + selected groups)
  quantity: number;
  note?: string;            // the buyer's "tailored fit" measurements for this item
  product?: Product;
};

function secret(): string {
  const s = process.env.REVIEW_TOKEN_SECRET;
  if (!s) throw new Error("REVIEW_TOKEN_SECRET env var is not set");
  return s;
}

function sign(sessionId: string): string {
  return createHmac("sha256", secret()).update(`make-sheet:${sessionId}`).digest("base64url");
}

export function makeSheetUrl(sessionId: string): string {
  return `${SITE}/make/${encodeURIComponent(sessionId)}?t=${sign(sessionId)}`;
}

export function verifyMakeSheetToken(sessionId: string, token: string | undefined): boolean {
  if (!token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(sign(sessionId));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Checkout stores productId/variant/note on each Stripe line item's product (see /api/checkout).
// Orders placed before that change only have the display name "Product — Gold Tone — Size: X",
// so fall back to matching the catalog by name (longest name wins, so "Plus Size Body Chain"
// never matches a shorter product name that is its prefix).
function matchByName(displayName: string): { product?: Product; variant?: string } {
  const clean = displayName.replace(/\s*\(Set price [^)]*\)\s*$/, "").trim();
  const candidates = products
    .filter((p) => clean === p.name || clean.startsWith(`${p.name} — `))
    .sort((a, b) => b.name.length - a.name.length);
  const product = candidates[0];
  if (!product) return {};
  const variant = clean.length > product.name.length ? clean.slice(product.name.length + 3) : undefined;
  return { product, variant };
}

export async function getOrderLines(stripe: Stripe, sessionId: string): Promise<OrderLine[]> {
  const items = await stripe.checkout.sessions.listLineItems(sessionId, {
    expand: ["data.price.product"],
    limit: 50,
  });

  const merged = new Map<string, OrderLine>();
  for (const li of items.data) {
    const sp = li.price?.product;
    const meta = typeof sp === "object" && sp && !("deleted" in sp && sp.deleted) ? sp.metadata : undefined;
    const display = (li.description ?? "").replace(/\s*\(Set price [^)]*\)\s*$/, "").trim();
    if (display === "Gift Wrapping") continue;

    let product = meta?.productId ? products.find((p) => p.id === meta.productId) : undefined;
    let variant = meta?.variant || undefined;
    if (!product) {
      const m = matchByName(display);
      product = m.product;
      variant = variant ?? m.variant;
    }

    const line: OrderLine = {
      productId: product?.id,
      name: product?.name ?? display.split(" — ")[0],
      variant,
      quantity: li.quantity ?? 1,
      note: meta?.note || undefined,
      product,
    };
    // The set-price split can produce two Stripe lines for one cart item — merge them.
    const key = `${line.productId ?? line.name}|${line.variant ?? ""}|${line.note ?? ""}`;
    const prev = merged.get(key);
    if (prev) prev.quantity += line.quantity;
    else merged.set(key, line);
  }
  return [...merged.values()];
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function productPageUrl(line: OrderLine): string | undefined {
  return line.productId ? `${SITE}/shop/${line.productId}` : undefined;
}

// Image for the finish that was bought (gold vs silver), else the product's first image.
export function lineImage(line: OrderLine): string | undefined {
  const p = line.product;
  if (!p) return undefined;
  const finish = line.variant?.split(" — ")[0];
  const raw = (finish && (p.variantHeroes?.[finish] ?? p.variantImages?.[finish]?.[0])) || p.images[0];
  if (!raw) return undefined;
  return raw.startsWith("http") ? raw : `${SITE}${raw}`;
}

export function absoluteUrl(path: string): string {
  return path.startsWith("http") ? path : `${SITE}${path}`;
}
