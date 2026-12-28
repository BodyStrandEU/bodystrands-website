// Advisory content-readiness rubric for the editor. This is not a Google ranking
// metric and does not write to the catalog, metadata or URLs.
export type SeoScoreProduct = {
  id: string; name: string; description: string; fullDescription?: string;
  altText?: string; material?: string; specs?: { label: string; value: string }[];
  images: string[]; gallery?: string[]; variantImages?: Record<string, string[]>;
  infographicImages?: string[]; variants?: string[];
  variantGroups?: { label: string; options?: string[]; type?: "options" | "text" }[];
  tailoredFitAvailable?: boolean; sizeGuideImage?: string; measureGuideImage?: string;
  faq?: { question: string; answer: string }[];
};
export type SeoScoreMeta = { title: string; description: string };
type Check = { id: string; label: string; points: number; max: number; detail: string };
const clean = (s?: string) => (s ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const between = (n: number, min: number, max: number) => n >= min && n <= max;
const imagePath = (s: string) => !!s.trim() && !/\.(mp4|mov|webm|m4v)(?:[?#]|$)/i.test(s);

export function getProductSeoScore(product: SeoScoreProduct, meta: SeoScoreMeta, sharedInfographics: ReadonlySet<string> = new Set()) {
  const checks: Check[] = [];
  function add(id: string, label: string, points: number, max: number, detail: string) {
    checks.push({ id, label, points, max, detail });
  }
  const titleLen = clean(meta.title).length;
  const titlePts = clean(product.name).length < 3 ? 0 : between(titleLen, 25, 70) ? 15 : between(titleLen, 15, 90) ? 8 : 0;
  add("title", "Search title", titlePts, 15,
    `${titleLen} characters • aim for a clear, specific title around 25–70 characters; longer titles may be truncated.`);

  const descLen = clean(meta.description).length;
  const descPts = between(descLen, 95, 160) ? 15 : between(descLen, 60, 185) ? 8 : 0;
  add("meta", "Search description", descPts, 15,
    `${descLen} characters • aim for a useful, natural preview around 95–160 characters.`);

  const nameOK = clean(product.name).length >= 8;
  const urlOK = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.id);
  add("identity", "Product name & stable URL", (nameOK ? 5 : 0) + (urlOK ? 5 : 0), 10,
    nameOK && urlOK ? "Descriptive name and clean product ID. Keep existing live URLs unchanged."
      : "Use a descriptive product name and a lowercase, hyphenated ID for new products. Never rename a live URL for a score.");

  const short = clean(product.description);
  const long = clean(product.fullDescription);
  const copyLen = clean(`${short} ${long}`).length;
  const copyPts = short.length >= 40 && copyLen >= 160 ? 15 : copyLen >= 60 ? 8 : 0;
  add("copy", "Useful product copy", copyPts, 15,
    `${copyLen} characters of product copy • explain what it is, how to wear it and relevant benefits; no keyword stuffing.`);

  const excluded = new Set([...sharedInfographics, ...(product.infographicImages ?? []),
    product.sizeGuideImage, product.measureGuideImage]);
  const sourceImages = product.gallery?.length ? product.gallery :
    [...(product.images ?? []), ...Object.values(product.variantImages ?? {}).flat()];
  const photos = new Set(sourceImages.filter(s => imagePath(s) && !excluded.has(s))).size;
  const photoPts = photos >= 3 ? 8 : photos >= 1 ? 4 : 0;
  const alt = clean(product.altText);
  const altPts = alt.length >= 12 && alt.toLowerCase() !== clean(product.name).toLowerCase() ? 7 : alt ? 3 : 0;
  add("images", "Product photos & alt text", photoPts + altPts, 15,
    `${photos} distinct product photo${photos === 1 ? "" : "s"} • ${alt ? "alt text present" : "no custom alt text"}. Aim for three useful angles and accurate descriptive alt text.`);

  const specs = product.specs ?? [];
  const copy = [product.name, short, long, ...specs.map(s => `${s.label} ${s.value}`)].join(" ");
  const material = !!clean(product.material) || specs.some(s => /material|metal|stone|composition/i.test(s.label) && clean(s.value).length >= 3) ||
    /stainless\s*steel|sterling\s*silver|\b925\b|gold[ -]plated|silver[ -]plated|cubic zirconia|rhinestone|natural stone|freshwater pearl|\b(?:titanium|brass|hematite|onyx|agate|leather|glass beads)\b/i.test(copy);
  add("material", "Material & finish facts", material ? 10 : 0, 10,
    material ? "Material information is present. Verify claims against the actual piece."
      : "Add the confirmed base material, plating or stone information. Do not guess a metal grade or stone type.");

  const dimension = /\b\d+(?:[.,]\d+)?\s*(?:cm|mm|inch(?:es)?|in\b)|\b(?:adjustable|one size|made to measure|custom fit|tailored fit)\b/i;
  const optionFit = product.variantGroups?.some(g => /size|length|waist|neck|wrist|ankle|fit|diameter/i.test(g.label) && !!g.options?.length)
    || product.variants?.some(v => dimension.test(v));
  const fit = !!product.tailoredFitAvailable || !!optionFit || dimension.test(copy) ||
    specs.some(s => /size|length|width|waist|neck|wrist|ankle|fit|diameter|circumference/i.test(s.label) && !!clean(s.value));
  add("fit", "Measurements & fit", fit ? 10 : product.sizeGuideImage || product.measureGuideImage ? 5 : 0, 10,
    fit ? "Size, measurements or adjustment details are present."
      : "Add the real dimensions, fit or adjustment information; a size guide can help as well.");

  const questions = new Set((product.faq ?? []).filter(f => clean(f.question).length >= 5 && clean(f.answer).length >= 10)
    .map(f => clean(f.question).toLowerCase()));
  add("faq", "Product-specific FAQs", questions.size >= 2 ? 10 : questions.size === 1 ? 5 : 0, 10,
    `${questions.size} complete unique FAQ${questions.size === 1 ? "" : "s"} on the product page • aim for two genuinely useful questions about this piece. FAQs can be generated from specs or customized.`);

  return { score: checks.reduce((sum, check) => sum + check.points, 0), checks };
}
