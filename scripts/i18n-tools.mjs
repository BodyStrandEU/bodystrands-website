#!/usr/bin/env node
// Maintenance tool for the multilingual SEO content in data/i18n/.
//   node scripts/i18n-tools.mjs stamp      add/refresh `sourceHash` on every translation (after you write/review one)
//   node scripts/i18n-tools.mjs manifest   rebuild data/i18n/manifest.json from the files that PASS validation
//   node scripts/i18n-tools.mjs validate   exit 1 if any translation is incomplete, or the manifest lists a bad/missing page
//   node scripts/i18n-tools.mjs status     list which active products/collections are not translated yet, and stale ones
// The same completeness rules live in lib/i18n/server.ts (productTxProblems / collectionTxProblems):
// a page is only ever published when it passes them, so thin or half-translated pages never reach Google.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "fs";
import { createHash } from "crypto";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const I18N = join(ROOT, "data/i18n");
const products = JSON.parse(readFileSync(join(ROOT, "data/products.json"), "utf-8"));
const rollout = JSON.parse(readFileSync(join(I18N, "rollout.json"), "utf-8"));
const LOCALES = Object.keys(rollout).filter((k) => !k.startsWith("_"));
const nonEmpty = (s) => typeof s === "string" && s.trim().length > 0;

export const sourceHash = (p) =>
  createHash("sha256")
    .update(JSON.stringify({ n: p.name, d: p.description, f: p.fullDescription, s: p.specs, v: p.variants, g: p.variantGroups, faq: p.faq }))
    .digest("hex").slice(0, 16);

function productProblems(tx, product) {
  const p = [];
  for (const k of ["name", "description", "fullDescription", "metaTitle", "metaDescription", "altText"]) if (!nonEmpty(tx[k])) p.push(`${k} is empty`);
  if (!Array.isArray(tx.specs) || tx.specs.length < (product.specs?.length ?? 0) || tx.specs.some((s) => !nonEmpty(s.label) || !nonEmpty(s.value))) p.push("specs incomplete");
  if (!Array.isArray(tx.faq) || tx.faq.length < 2 || tx.faq.some((f) => !nonEmpty(f.question) || !nonEmpty(f.answer))) p.push("needs at least 2 FAQs");
  for (const g of product.variantGroups ?? []) {
    if (g.type !== "text" && !nonEmpty(tx.groupLabels?.[g.label])) p.push(`group label "${g.label}" untranslated`);
    for (const o of g.options ?? []) if (!nonEmpty(tx.optionLabels?.[o])) p.push(`option "${o}" untranslated`);
  }
  for (const v of product.variants ?? []) if (!nonEmpty(tx.optionLabels?.[v])) p.push(`variant "${v}" untranslated`);
  if (nonEmpty(tx.metaTitle) && tx.metaTitle.length > 65) p.push(`metaTitle ${tx.metaTitle.length} chars (keep ≤ 65)`);
  if (nonEmpty(tx.metaDescription) && tx.metaDescription.length > 160) p.push(`metaDescription ${tx.metaDescription.length} chars (keep ≤ 160)`);
  return p;
}
function collectionProblems(tx, file) {
  const p = [];
  for (const k of ["category", "slug", "name", "h1", "intro", "metaTitle", "metaDescription"]) if (!nonEmpty(tx[k])) p.push(`${k} is empty`);
  if (!tx.guide?.length) p.push("guide is empty");
  if (!tx.faq || tx.faq.length < 2) p.push("needs at least 2 FAQs");
  if (nonEmpty(tx.slug) && `${tx.slug}.json` !== file) p.push("slug does not match file name");
  return p;
}
const readDir = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json") && !f.startsWith("._")) : []);
const readJson = (f) => JSON.parse(readFileSync(f, "utf-8"));
const byId = new Map(products.map((p) => [p.id, p]));

function scan(locale) {
  const out = { products: [], collections: {}, problems: [], stale: [] };
  for (const f of readDir(join(I18N, locale, "products"))) {
    const id = f.replace(/\.json$/, "");
    const product = byId.get(id);
    if (!product || product.active === false) { out.problems.push(`products/${f}: no active product with this id`); continue; }
    const tx = readJson(join(I18N, locale, "products", f));
    const probs = productProblems(tx, product);
    if (probs.length) { out.problems.push(`products/${f}: ${probs.join("; ")}`); continue; }
    if (tx.sourceHash && tx.sourceHash !== sourceHash(product)) out.stale.push(id);
    out.products.push(id);
  }
  for (const f of readDir(join(I18N, locale, "collections"))) {
    const tx = readJson(join(I18N, locale, "collections", f));
    const probs = collectionProblems(tx, f);
    if (probs.length) { out.problems.push(`collections/${f}: ${probs.join("; ")}`); continue; }
    out.collections[tx.category] = tx.slug;
  }
  out.products.sort();
  return out;
}

const cmd = process.argv[2];
if (cmd === "stamp") {
  for (const l of LOCALES) for (const f of readDir(join(I18N, l, "products"))) {
    const file = join(I18N, l, "products", f); const tx = readJson(file); const p = byId.get(f.replace(/\.json$/, ""));
    if (!p) continue;
    tx.sourceHash = sourceHash(p); writeFileSync(file, JSON.stringify(tx, null, 2) + "\n");
    console.log(`stamped ${l}/${f}`);
  }
} else if (cmd === "manifest") {
  const m = {};
  for (const l of LOCALES) {
    if (!rollout[l]?.enabled) continue;
    const s = scan(l);
    if (s.problems.length) console.warn(`[${l}] skipped (incomplete):\n  ` + s.problems.join("\n  "));
    m[l] = { products: s.products, collections: s.collections };
  }
  writeFileSync(join(I18N, "manifest.json"), JSON.stringify(m, null, 2) + "\n");
  console.log("manifest written:", Object.entries(m).map(([l, v]) => `${l}: ${v.products.length} products, ${Object.keys(v.collections).length} collections`).join(" | "));
} else if (cmd === "validate") {
  let bad = 0;
  const manifest = existsSync(join(I18N, "manifest.json")) ? readJson(join(I18N, "manifest.json")) : {};
  for (const l of LOCALES) {
    const s = scan(l);
    for (const p of s.problems) { console.error(`✗ [${l}] ${p}`); bad++; }
    for (const id of s.stale) console.warn(`! [${l}] ${id}: English source changed since translation (page still live; re-localize when convenient)`);
    const m = manifest[l];
    if (rollout[l]?.enabled) {
      const want = JSON.stringify({ products: s.products, collections: s.collections });
      const have = JSON.stringify({ products: m?.products ?? [], collections: m?.collections ?? {} });
      if (want !== have) { console.error(`✗ [${l}] manifest.json is out of date — run: node scripts/i18n-tools.mjs manifest`); bad++; }
    } else if (m) { console.error(`✗ [${l}] is disabled in rollout.json but listed in the manifest`); bad++; }
  }
  console.log(bad ? `${bad} problem(s)` : "i18n content OK");
  process.exit(bad ? 1 : 0);
} else if (cmd === "status") {
  for (const l of LOCALES) {
    if (!rollout[l]?.enabled) continue;
    const s = scan(l); const done = new Set(s.products);
    const missing = products.filter((p) => p.active !== false && !done.has(p.id));
    console.log(`[${l}] ${s.products.length} products + ${Object.keys(s.collections).length} collections live; ${missing.length} active products not yet translated; stale: ${s.stale.join(", ") || "none"}`);
  }
} else {
  console.log("usage: node scripts/i18n-tools.mjs stamp|manifest|validate|status");
  process.exit(2);
}
