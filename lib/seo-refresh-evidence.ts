// Helpers for the admin-only, aggregate SEO evidence report. No customer data is exported.
const SITE = "https://www.bodystrands.com";
const HOSTS = new Set(["www.bodystrands.com", "bodystrands.com"]);
export function seoProductPath(value: string): { id: string; english: boolean } | null {
  try {
    const url = new URL(value, SITE);
    if (!HOSTS.has(url.hostname)) return null;
    const match = url.pathname.match(/^\/(?:(en|de|fr|es|it|pt|nl)\/)?shop\/([^/]+)(?:\/variant)?\/?$/);
    return match ? { id: decodeURIComponent(match[2]), english: !match[1] || match[1] === "en" } : null;
  } catch { return null; }
}

type Catalog = { id: string; name: string };
export function paidProductId(catalog: readonly Catalog[], id: string | undefined, description: string): string | null {
  // Never let a fuzzy name match override explicit but unknown metadata.
  if (id) return catalog.some(p => p.id === id) ? id : null;
  const clean = description.replace(/\s*\(Set price [^)]*\)\s*$/, "").trim();
  const matches = catalog.filter(p => clean === p.name || clean.startsWith(p.name + " — "));
  matches.sort((a,b) => b.name.length - a.name.length);
  if (!matches.length || (matches.length > 1 && matches[0].name.length === matches[1].name.length)) return null;
  return matches[0].id;
}

export type GaReportShape = {
  rows?: { dimensionValues?: {value?: string}[]; metricValues?: {value?: string}[] }[];
  rowCount?: number;
  metadata?: { subjectToThresholding?: boolean; dataLossFromOtherRow?: boolean; samplingMetadatas?: unknown[] };
};
export function reportIsComplete(r: GaReportShape, limit: number): boolean {
  const n = r.rows?.length ?? 0;
  return n < limit && (r.rowCount === undefined || r.rowCount === n)
    && !r.metadata?.subjectToThresholding && !r.metadata?.dataLossFromOtherRow && !(r.metadata?.samplingMetadatas?.length);
}
export function isAiSource(value: string): boolean {
  return /chatgpt|openai|perplexity|claude|anthropic|gemini|copilot|grok|you\.com|poe\.com|\bai assistant\b/i.test(value);
}
