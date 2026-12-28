import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { getProductFAQs, cleanProductFAQs, faqJsonLd } = jiti("../lib/product-faq.ts");
const products = JSON.parse(readFileSync(new URL("../data/products.json", import.meta.url), "utf8"));
const active = products.filter(p => p.active !== false);

test("all active products have nonempty product-specific answers and matching structured data", () => {
  for (const p of active) {
    const faq = getProductFAQs(p);
    assert.ok(faq.length >= 2, p.id);
    assert.deepEqual(cleanProductFAQs(faq), faq);
    assert.equal(faqJsonLd(faq).mainEntity.length, faq.length);
    for (const [i, item] of faqJsonLd(faq).mainEntity.entries()) {
      assert.equal(item.name, faq[i].question);
      assert.equal(item.acceptedAnswer.text, faq[i].answer);
    }
  }
});
test("new fixed-size stone bracelet retains its actual measurements and care; no invented claims", () => {
  const p = products.find(p => p.id === "iced-out-cuban-link-bracelet");
  const faq = JSON.stringify(getProductFAQs(p));
  assert.match(faq, /20 cm/);
  assert.match(faq, /fixed length/);
  assert.match(faq, /avoid harsh chemicals and prolonged soaking/);
  assert.doesNotMatch(faq, /waterproof|custom fit|hypoallergenic|316L|cubic zirconia/i);
  const lava = JSON.stringify(getProductFAQs(products.find(p => p.id === "black-lava-stone-cross-bracelet")));
  assert.match(lava, /lava stone beads on elastic cord/);
  assert.doesNotMatch(lava, /stainless steel|waterproof|custom fit/i);
});
test("custom answers override fallback only when valid, trimmed and unique", () => {
  const p = active[0];
  assert.deepEqual(getProductFAQs({ ...p, faq: [] }), getProductFAQs(p));
  assert.deepEqual(getProductFAQs({ ...p, faq: [{ question: "", answer: "invalid" }] }), getProductFAQs(p));
  assert.deepEqual(getProductFAQs({ ...p, faq: [{ question: " Confirmed? ", answer: " Yes. " }, { question: "confirmed?", answer: "duplicate" }, null] }), [{ question: "Confirmed?", answer: "Yes." }]);
});
test("localized page passes translated FAQs only, English uses catalog and both share visible schema", () => {
  const read = file => readFileSync(new URL(file, import.meta.url), "utf8");
  assert.match(read("../app/(site)/[locale]/shop/[id]/product-page.tsx"), /faq=\{cleanProductFAQs\(tx\.faq\)\}/);
  assert.match(read("../app/(site)/shop/[id]/product-page.tsx"), /faq=\{getProductFAQs\(product\)\}/);
  assert.match(read("../components/ProductFAQSection.tsx"), /faq\.map/);
  assert.match(read("../components/ProductFAQSection.tsx"), /faqJsonLd\(faq, language\)/);
  for (const script of ["../scripts/localize-content.mjs", "../scripts/i18n-tools.mjs"]) assert.match(read(script), /g: p\.variantGroups, faq: p\.faq/);
});
