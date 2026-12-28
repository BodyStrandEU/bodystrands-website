import type { Product } from "./products";

export type ProductFAQ = { question: string; answer: string };
export type FAQProduct = Pick<Product, "name" | "category" | "specs" | "variants" | "variantGroups" | "tailoredFitAvailable" | "material" | "faq">;

// Never infer materials, sizing or waterproof claims from a category or product name.
// Only exact catalog facts are used; when a fact isn't supplied, leave it out.
export function cleanProductFAQs(value: unknown): ProductFAQ[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item) => {
    if (!item || typeof item.question !== "string" || typeof item.answer !== "string") return [];
    const question = item.question.trim();
    const answer = item.answer.trim();
    const key = question.toLowerCase();
    if (!question || !answer || seen.has(key)) return [];
    seen.add(key);
    return [{ question, answer }];
  });
}

export function getAutomaticProductFAQs(product: FAQProduct): ProductFAQ[] {
  const specs = (product.specs ?? []).filter((s) => s.label.trim() && s.value.trim());
  const find = (pattern: RegExp) => specs.filter((s) => pattern.test(s.label.trim()));
  const list = (pattern: RegExp) => find(pattern).map((s) => `${s.label}: ${s.value}`).join("; ");
  const first = (pattern: RegExp) => find(pattern)[0]?.value;
  const faq: ProductFAQ[] = [];
  const add = (question: string, answer: string | undefined) => {
    if (answer?.trim()) faq.push({ question, answer });
  };
  const kind = product.name || product.category;
  const material = list(/^materials?$/i) || product.material;
  add(`What is the ${kind} made of?`, material);
  const fit = list(/^(?:fit(?: note)?|fits|adjustable|sizing|sizes?|(?:wrist|neck|waist \/ hip) (?:size[s]?|fit)|(?:necklace|bracelet|anklet|toe chain|choker chain|flat chain|zodiac necklace|chain|total|base) length|lengths?|extension(?: chain| options)?|extender|size extensions|[smlx]{1,2}|small|medium|large|size [smlx]{1,2}|shoulder drape — size [smlx]{1,2})$/i);
  const sizeGroup = product.variantGroups?.filter(g => g.type !== "text" && /^(?:size|length|wrist size)$/i.test(g.label.trim()) && g.options?.length)
    .map(g => `${g.label}: ${g.options!.join(" · ")}`).join("; ");
  const sizeChoices = product.variants?.filter(v => /^\d+(?:[.,]\d+)?\s*(?:cm|mm|in|")\b|^(?:XS|S|M|L|XL|XXL)$/i.test(v)).join(" · ");
  add("What size or fit is available?", fit || sizeGroup || sizeChoices);
  const custom = first(/^custom (?:sizing|fit)$/i);
  add("Can I request a custom fit?", custom || (product.tailoredFitAvailable ? "Enter your measurements in the optional sizing box on this product page." : undefined));
  const finish = list(/^(?:colou?rs?|finishes?|stone colours|butterfly colours)$/i);
  const options = product.variantGroups?.filter(g => g.type !== "text" && /^(?:finish|colou?r|style)$/i.test(g.label.trim()) && g.options?.length)
    .map(g => g.options!.join(" · ")).join("; ");
  add("Which finishes or colours are available?", finish || options);
  add("How does this piece fasten?", list(/^(?:closure|clasp|attachment|choker closure|flat chain closure)$/i));
  add("How should I care for this piece?", first(/^care$/i));
  // For a sparse new listing, use real selector choices rather than inventing claims.
  if (faq.length < 2) {
    const choices = product.variantGroups?.filter(g => g.type !== "text" && g.options?.length)
      .map(g => `${g.label}: ${g.options!.join(" · ")}`).join("; ") || product.variants?.join(" · ");
    if (!sizeChoices && !sizeGroup && !options) add("Which options can I choose?", choices);
    add("What details should I check before ordering?", "Check the product details and available options above. If you need a measurement or material detail that is not listed, contact Bodystrands before ordering.");
  }
  return cleanProductFAQs(faq);
}

export function getProductFAQs(product: FAQProduct): ProductFAQ[] {
  const custom = cleanProductFAQs(product.faq);
  return custom.length ? custom : getAutomaticProductFAQs(product);
}

export function faqJsonLd(faq: ProductFAQ[], language = "en") {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: language,
    mainEntity: faq.map(f => ({
      "@type": "Question", name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}
