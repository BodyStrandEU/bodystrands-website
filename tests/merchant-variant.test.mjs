import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { feedVariantId, feedVariantUrl, feedVariantHero, resolveFeedVariant, variantGroupSelections, feedVariantPriceAdd } = jiti("../lib/merchant.ts");
const products = JSON.parse(readFileSync(new URL("../data/products.json", import.meta.url), "utf8"));

test("every active catalog item retains its ID and gets a validated unique variant URL", () => {
  for (const p of products.filter(p => p.active !== false)) {
    const base = `https://www.bodystrands.com/shop/${p.id}`;
    const ids = new Set();
    const urls = new Set();
    for (const v of p.variants?.length ? p.variants : [null]) {
      const id = feedVariantId(p, v);
      const url = feedVariantUrl(base, v);
      assert.equal(id, v ? `${p.id}-${v.toLowerCase().replace(/\s+/g, "-")}` : p.id);
      assert.equal(new URL(url).pathname, new URL(base).pathname + (v ? "/variant" : ""));
      assert.equal(new URL(url).searchParams.get("variant"), v);
      assert.equal(resolveFeedVariant(p, new URL(url).searchParams.get("variant")), v ?? undefined);
      assert.ok(!ids.has(id), id);
      assert.ok(!urls.has(url), url);
      ids.add(id);
      urls.add(url);
    }
    assert.equal(resolveFeedVariant(p, "not-a-catalog-choice"), undefined);
    assert.equal(resolveFeedVariant(p, ["Gold Tone", "Silver Tone"]), undefined);
  }
});

test("landing choice uses exact catalog value, group option premium and explicit hero", () => {
  const variant = '14 CM (5.5")';
  const product = {
    id: "fixture", price: 20, currency: "EUR",
    variants: ["Gold Tone", variant],
    variantGroups: [{ label: "Size", options: ["Gold Tone", variant], optionPrices: { [variant]: 4 } },
      { label: "Initial", options: ["A"], optionPrices: { A: 3 } }],
    variantHeroes: { "Gold Tone": "/gold.webp", [variant]: "/silver.webp" },
    gallery: ["/gold.webp"],
  };
  assert.deepEqual(variantGroupSelections(product, variant), { Size: variant });
  assert.deepEqual(variantGroupSelections(product), {});
  assert.equal(feedVariantPriceAdd(product, variant), 4);
  assert.equal(feedVariantPriceAdd(product, "Gold Tone"), 0);
  assert.equal(feedVariantHero(product, variant), "/silver.webp");
  assert.equal(feedVariantUrl("https://example.com/de/shop/fixture", null), "https://example.com/de/shop/fixture");
  const localized = new URL(feedVariantUrl("https://example.com/de/shop/fixture", variant));
  assert.equal(localized.pathname, "/de/shop/fixture/variant");
  assert.equal(localized.searchParams.get("variant"), variant);
});

test("shared product photo is retained for size-only variations without separate photographs", () => {
  const p = { variants: ["14 cm", "15 cm"], gallery: ["/bracelet.webp"] };
  assert.equal(feedVariantHero(p, "15 cm"), "/bracelet.webp");
});


// Smoke-test the actual page wrappers without invoking Next or any live service.
test("normal page remains static and only dedicated landing reads query params", async () => {
  const ts = jiti("typescript");
  const root = new URL("../", import.meta.url);
  function loadWrapper(file) {
    const source = readFileSync(new URL(file, root), "utf8");
    const { outputText } = ts.transpileModule(source, { fileName: file,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
    const module = { exports: {} };
    new Function("require", "module", "exports", outputText)(name => {
      assert.ok(name.endsWith("product-page"), name);
      return { staticProductParams: () => [{ id: "sample" }], productMetadata: props => props,
        renderProductPage: props => props };
    }, module, module.exports);
    return module.exports;
  }
  for (const prefix of ["app/(site)/shop/[id]", "app/(site)/[locale]/shop/[id]"]) {
    const base = loadWrapper(prefix + "/page.tsx");
    const landing = loadWrapper(prefix + "/variant/page.tsx");
    assert.equal(base.dynamic, undefined);
    assert.equal(typeof base.generateStaticParams, "function");
    assert.equal(landing.dynamic, "force-dynamic");
    const params = Promise.resolve({ id: "sample", locale: "de" });
    assert.deepEqual(base.default({ params }), { params });
    assert.deepEqual(await landing.default({ params, searchParams: Promise.resolve({ variant: "Silver Tone" }) }),
      { params, variantValue: "Silver Tone", requireVariant: true });
    assert.deepEqual(await landing.default({ params, searchParams: Promise.resolve({ variant: ["Gold Tone", "Silver Tone"] }) }),
      { params, variantValue: ["Gold Tone", "Silver Tone"], requireVariant: true });
  }
});

test("SEO and GA4 aggregation maps English landing routes to their existing product IDs", () => {
  const source = readFileSync(new URL("../scripts/seo-keywords.mjs", import.meta.url), "utf8");
  const fn = source.match(/function classify\(url\) \{[\s\S]*?\n\}/)[0];
  const classify = new Function(fn + "; return classify;")();
  assert.deepEqual(classify("/shop/sample"), { product: "sample" });
  assert.deepEqual(classify("/shop/sample/variant?variant=Silver%20Tone"), { product: "sample", variantLanding: true });
  assert.deepEqual(classify("/shop?category=Body%20Chains"), { category: "Body Chains" });
});
