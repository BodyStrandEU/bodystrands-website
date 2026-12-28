import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = fileURLToPath(new URL("../", import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": root } });
const { getProductSeoScore } = jiti("../lib/product-seo-score.ts");
const { getProductMetaFields } = jiti("../lib/product-metadata.ts");
const { getSalePrice } = jiti("../lib/pricing.ts");
const { productSeo } = jiti("../lib/seo-overrides.ts");
const phrases = JSON.parse(readFileSync(new URL("../data/product-title-phrases.json", import.meta.url), "utf8"));
const catalog = JSON.parse(readFileSync(new URL("../data/products.json", import.meta.url), "utf8"));

test("readiness score is deterministic, bounded, and rewards specific verified product information", () => {
  const product = {
    id: "silver-chain-bracelet", name: "Silver Chain Bracelet",
    description: "A sleek stainless steel bracelet with a secure clasp and polished silver-tone finish.",
    fullDescription: "Wear it with your everyday jewelry or gift it to a loved one. The adjustable design makes it easy to fit larger wrists.",
    altText: "Silver-tone polished chain bracelet on a wrist",
    specs: [{ label: "Length", value: "20 cm" }],
    images: ["/a.webp", "/b.webp", "/c.webp"],
    faq: [{ question: "How long is the bracelet?", answer: "It measures approximately 20 cm in length." },
      { question: "What is the material?", answer: "It is made of stainless steel." }],
  };
  const meta = { title: "Silver Chain Bracelet | Bodystrands",
    description: "A sleek stainless steel bracelet in a polished silver-tone finish. Adjustable length and secure clasp make it easy to wear daily." };
  const before = JSON.stringify(product);
  const result = getProductSeoScore(product, meta);
  assert.equal(result.score, 100);
  assert.deepEqual(result, getProductSeoScore(product, meta));
  assert.equal(result.checks.reduce((sum, check) => sum + check.max, 0), 100);
  assert.equal(JSON.stringify(product), before, "rating must not mutate the draft");
});

test("blank or duplicate content does not earn unjustified points", () => {
  const blank = { id: "", name: "", description: "", images: [], faq: [] };
  assert.equal(getProductSeoScore(blank, { title: " | Body Chains | Bodystrands", description: "" }).score, 0);
  const draft = {
    id: "simple-bracelet", name: "Simple Bracelet", description: "A bracelet.",
    images: ["/same.webp", "/same.webp", "/video.mp4", "/info.webp", "/shared.webp"],
    infographicImages: ["/info.webp"],
    faq: [{question: "How does it fit?", answer: "It is adjustable."},
      {question: "How does it fit?", answer: "Another answer."}, {question: "Material?", answer: ""}],
  };
  const result = getProductSeoScore(draft, { title: "Simple Bracelet | Bodystrands", description: "A bracelet." }, new Set(["/shared.webp"]));
  assert.equal(result.checks.find(c => c.id === "images").points, 4);
  assert.equal(result.checks.find(c => c.id === "faq").points, 5);
  assert.equal(result.checks.find(c => c.id === "material").points, 0);
  assert.ok(result.score >= 0 && result.score <= 100);
});

// The pre-extraction English storefront formula, retained as a regression oracle.
// Existing GSC overrides, title phrases, price symbols and exact truncation must stay identical.
function previousMeta(p) {
  const known = phrases[p.id];
  const suffix = known || (p.christmas ? "Christmas " + p.category : p.plusSize ? "Plus Size " + p.category : p.category);
  const symbol = p.currency === "EUR" ? "€" : p.currency === "GBP" ? "£" : "$";
  const priceLabel = symbol + (getSalePrice(p) ?? p.price).toFixed(2);
  const seo = productSeo(p.id);
  const tail = " " + priceLabel + " · Waterproof, handmade.";
  const base = (p.altText ?? p.description).trim();
  const budget = 155 - tail.length;
  const cut = base.slice(0, budget);
  const lastSpace = cut.lastIndexOf(" ");
  const trimmed = (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd();
  const description = seo?.description ?? (base.length <= budget ? base + tail : trimmed + "…" + tail);
  return { title: seo?.title ?? p.name + " | " + suffix + " | Bodystrands",
    description, priceLabel, suffix };
}

test("extracted resolver preserves every catalog product's exact prior metadata, including overrides", () => {
  let overrides = 0;
  for (const p of catalog) {
    const actual = getProductMetaFields(p);
    const { title, description, priceLabel, suffix } = actual;
    assert.deepEqual({ title, description, priceLabel, suffix }, previousMeta(p), p.id);
    assert.equal(actual.titleOverridden, productSeo(p.id)?.title != null);
    assert.equal(actual.descriptionOverridden, productSeo(p.id)?.description != null);
    if (actual.titleOverridden || actual.descriptionOverridden) overrides++;
  }
  assert.ok(overrides > 0, "catalog should include existing metadata overrides");
});

test("draft text changes preview only when no description override exists", () => {
  const p = { ...catalog[0], id: "new-test-product", name: "Silver Test Necklace",
    altText: undefined, description: "Original description." };
  const draft = getProductMetaFields(p);
  const changed = getProductMetaFields({ ...p, altText: "New alt describing the silver chain." });
  assert.notEqual(changed.description, draft.description);
  assert.equal(changed.title, draft.title);
  assert.equal(changed.descriptionOverridden, false);
});
