// Server-only translation loader. Full translation files are loaded one at a time with a
// dynamic import, so they live in server chunks and never in the shared client bundle —
// the client only ever receives the small `i18n` overlay for the single page being viewed.
//
// What "available" means: a locale page exists only if (1) the manifest lists it and (2) the file
// exists and passes the completeness check below. Anything else returns null and the route 404s
// (dynamicParams = false), so thin or untranslated pages can never be published or indexed.
// (Server-only by convention: only imported from server components, routes and the sitemap — never from "use client" files.)
import manifestJson from "@/data/i18n/manifest.json";
import { products, type Product } from "@/lib/products";
import {
  ALT_LOCALES, DEFAULT_LOCALE, SITE, HREFLANG, collectionPath, englishCollectionPath, productPath,
  type AltLocale, type Locale, type PageAlternates,
} from "@/lib/i18n/config";

export type Spec = { label: string; value: string };
export type Faq = { question: string; answer: string };

export type ProductTx = {
  locale: AltLocale;
  sourceHash?: string;
  name: string;
  description: string;
  fullDescription: string;
  specs: Spec[];
  faq: Faq[];
  metaTitle: string;
  metaDescription: string;
  altText: string;
  primaryKeyword?: string;
  secondaryKeywords?: string[];
  groupLabels: Record<string, string>;
  optionLabels: Record<string, string>;
};

export type GuideBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

export type CollectionTx = {
  locale: AltLocale;
  category: string;
  slug: string;
  name: string;
  h1: string;
  intro: string;
  guide: GuideBlock[];
  faq: Faq[];
  metaTitle: string;
  metaDescription: string;
  primaryKeyword?: string;
  secondaryKeywords?: string[];
};

type Manifest = Partial<Record<AltLocale, { products: string[]; collections: Record<string, string> }>>;
const manifest = manifestJson as Manifest;

const nonEmpty = (s: unknown) => typeof s === "string" && s.trim().length > 0;

/** Every product option / variant / group label the shopper can see must have a translation. */
export function productTxProblems(tx: ProductTx | null, product: Product): string[] {
  if (!tx) return ["translation file missing"];
  const p: string[] = [];
  for (const k of ["name", "description", "fullDescription", "metaTitle", "metaDescription", "altText"] as const) {
    if (!nonEmpty(tx[k])) p.push(`${k} is empty`);
  }
  if (!Array.isArray(tx.specs) || tx.specs.length < (product.specs?.length ?? 0) || tx.specs.some((s) => !nonEmpty(s.label) || !nonEmpty(s.value))) p.push("specs incomplete");
  if (!Array.isArray(tx.faq) || tx.faq.length < 2 || tx.faq.some((f) => !nonEmpty(f.question) || !nonEmpty(f.answer))) p.push("needs at least 2 FAQs");
  for (const g of product.variantGroups ?? []) {
    if (g.type !== "text" && !nonEmpty(tx.groupLabels?.[g.label])) p.push(`group label "${g.label}" untranslated`);
    for (const o of g.options ?? []) if (!nonEmpty(tx.optionLabels?.[o])) p.push(`option "${o}" untranslated`);
  }
  for (const v of product.variants ?? []) if (!nonEmpty(tx.optionLabels?.[v])) p.push(`variant "${v}" untranslated`);
  return p;
}

export function collectionTxProblems(tx: CollectionTx | null): string[] {
  if (!tx) return ["translation file missing"];
  const p: string[] = [];
  for (const k of ["slug", "name", "h1", "intro", "metaTitle", "metaDescription"] as const) if (!nonEmpty(tx[k])) p.push(`${k} is empty`);
  if (!tx.guide?.length) p.push("guide is empty");
  if (!tx.faq || tx.faq.length < 2) p.push("needs at least 2 FAQs");
  return p;
}

async function readJson<T>(loader: () => Promise<{ default: T }>): Promise<T | null> {
  try { return (await loader()).default; } catch { return null; }
}

export async function loadProductTx(locale: AltLocale, id: string): Promise<ProductTx | null> {
  if (!manifest[locale]?.products.includes(id)) return null;
  const product = products.find((p) => p.id === id && p.active !== false);
  if (!product) return null;
  const tx = await readJson<ProductTx>(() => import(`../../data/i18n/${locale}/products/${id}.json`));
  return productTxProblems(tx, product).length === 0 ? tx : null;
}

export async function loadCollectionTx(locale: AltLocale, slug: string): Promise<CollectionTx | null> {
  const known = Object.values(manifest[locale]?.collections ?? {}).includes(slug);
  if (!known) return null;
  const tx = await readJson<CollectionTx>(() => import(`../../data/i18n/${locale}/collections/${slug}.json`));
  return collectionTxProblems(tx) .length === 0 && tx?.slug === slug ? tx : null;
}

/** Locales that have a complete page for this product (manifest is the cheap check; the page itself re-validates). */
export function productLocales(id: string): AltLocale[] {
  return ALT_LOCALES.filter((l) => manifest[l]?.products.includes(id));
}
export function collectionSlug(locale: AltLocale, category: string): string | undefined {
  return manifest[locale]?.collections[category];
}
export function collectionCategory(locale: AltLocale, slug: string): string | undefined {
  return Object.entries(manifest[locale]?.collections ?? {}).find(([, s]) => s === slug)?.[0];
}
export function collectionLocales(category: string): AltLocale[] {
  return ALT_LOCALES.filter((l) => !!manifest[l]?.collections[category]);
}
export function allProductTxIds(locale: AltLocale): string[] {
  return manifest[locale]?.products ?? [];
}
export function allCollectionEntries(locale: AltLocale): [string, string][] {
  return Object.entries(manifest[locale]?.collections ?? {});
}

/** Reciprocal alternates for a product: every locale that has the page, plus English and x-default. */
export function productAlternates(id: string): PageAlternates {
  const out: PageAlternates = { en: productPath("en", id) };
  for (const l of productLocales(id)) out[l] = productPath(l, id);
  return out;
}
export function collectionAlternates(category: string): PageAlternates {
  const out: PageAlternates = { en: englishCollectionPath(category) };
  for (const l of collectionLocales(category)) out[l] = collectionPath(l, collectionSlug(l, category)!);
  return out;
}

/** Next.js `alternates.languages` map (absolute-or-relative URLs resolved against metadataBase) incl. x-default. */
export function hreflangMap(alts: PageAlternates): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [l, path] of Object.entries(alts) as [Locale, string][]) map[HREFLANG[l]] = path;
  map["x-default"] = alts[DEFAULT_LOCALE] ?? "/";
  return map;
}
/** Only worth emitting when at least one translated page exists. */
export const hasTranslations = (alts: PageAlternates) => Object.keys(alts).length > 1;

export const absolute = (path: string) => (path.startsWith("http") ? path : `${SITE}${path}`);
