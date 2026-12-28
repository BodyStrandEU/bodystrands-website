#!/usr/bin/env node
// Auto-localizes NEW or EDITED catalog products for languages with `auto: true` in data/i18n/rollout.json.
//   ANTHROPIC_API_KEY=... node scripts/localize-content.mjs [--locale de] [--max 10] [--dry]
// Uses the existing Anthropic key (same one as the blog workflow): no new service. It only writes a file when
// the result passes the completeness check; the page then goes live (and into the sitemap) automatically via the
// manifest. Collections are written by hand/in-session (they carry the buying guide) and are never auto-generated.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { execFileSync } from "child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const DRY = process.argv.includes("--dry");
const MAX = Number(arg("max") ?? 10);
const MODEL = "claude-haiku-4-5-20251001";
const NAMES = { de: "German", fr: "French", nl: "Dutch", es: "Spanish", it: "Italian", pt: "European Portuguese" };

const rollout = JSON.parse(readFileSync(join(ROOT, "data/i18n/rollout.json"), "utf-8"));
const products = JSON.parse(readFileSync(join(ROOT, "data/products.json"), "utf-8"));
const tools = (cmd) => execFileSync("node", [join(ROOT, "scripts/i18n-tools.mjs"), cmd], { encoding: "utf-8" });
// Must match sourceHash() in scripts/i18n-tools.mjs
import { createHash } from "crypto";
const sourceHash = (p) =>
  createHash("sha256")
    .update(JSON.stringify({ n: p.name, d: p.description, f: p.fullDescription, s: p.specs, v: p.variants, g: p.variantGroups, faq: p.faq }))
    .digest("hex").slice(0, 16);

const locales = (arg("locale") ? [arg("locale")] : Object.keys(rollout).filter((k) => !k.startsWith("_") && rollout[k].enabled && rollout[k].auto));
if (!locales.length) { console.log("No locale has auto:true — nothing to do."); process.exit(0); }
if (!process.env.ANTHROPIC_API_KEY && !DRY) { console.error("ANTHROPIC_API_KEY missing"); process.exit(1); }

async function translate(locale, p) {
  const src = { name: p.name, description: p.description, fullDescription: p.fullDescription, specs: p.specs, variants: p.variants, variantGroups: p.variantGroups, faq: p.faq };
  const prompt = `Translate this jewelry product into natural, native ${NAMES[locale]} for a shop in that country. Use the words local shoppers actually search for. Plain, warm language. No hype, no invented facts: keep every measurement, material and policy exactly as the source. Keep the brand name "Bodystrands" and product proper names (e.g. "Pearl Waist Chain") recognisable but translate the descriptive type.
Return ONLY JSON with keys: name, description, fullDescription (keep the same line structure), specs (same labels/values translated, same count), faq (translate every supplied FAQ question and answer faithfully if present; otherwise 4 items {question,answer} answered strictly from the source; if fewer than 2 supplied, add strictly source-grounded questions to reach 2), metaTitle (<=60 chars, ends with " | Bodystrands"), metaDescription (<=150 chars), altText (long-tail, <=125 chars), primaryKeyword, secondaryKeywords (array), groupLabels (object: every variantGroups label -> translation, skip type "text"), optionLabels (object: EVERY variant and EVERY variantGroups option string -> translation).
SOURCE:\n${JSON.stringify(src)}`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const text = (await res.json()).content?.[0]?.text ?? "";
  return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
}

let done = 0;
for (const locale of locales) {
  const status = tools("status");
  console.log(status);
  const todo = products.filter((p) => p.active !== false).filter((p) => {
    const f = join(ROOT, `data/i18n/${locale}/products/${p.id}.json`);
    if (!existsSync(f)) return true;
    try { return JSON.parse(readFileSync(f, "utf-8")).sourceHash !== sourceHash(p); } catch { return true; }
  });
  for (const p of todo.slice(0, MAX - done)) {
    if (DRY) { console.log(`[dry] would translate ${locale}/${p.id}`); continue; }
    try {
      const tx = { locale, ...(await translate(locale, p)), sourceHash: sourceHash(p) };
      const dir = join(ROOT, `data/i18n/${locale}/products`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${p.id}.json`), JSON.stringify(tx, null, 2) + "\n");
      done++;
      console.log(`wrote ${locale}/${p.id}`);
    } catch (e) { console.error(`skip ${locale}/${p.id}: ${e.message}`); }
  }
}
if (!DRY) {
  // New/edited translations are stamped when written. Do not stamp untouched stale files,
  // because that would silently mark their old FAQs as current.
  // manifest only lists files that PASS validation; invalid ones simply stay unpublished.
  console.log(tools("manifest"));
}
