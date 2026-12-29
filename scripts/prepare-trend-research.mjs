#!/usr/bin/env node
// Deterministic, no-network validator/merger for Dot's catalog-first weekly research.
// No Anthropic, Resend, search API, credentials, or external services are used here.
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const RESEARCH_MODEL = "dot-web-research";
const BLOG_CATEGORIES = ["Style Guide", "Gift Guide", "Personalized Jewelry", "Care & Quality", "Inspiration", "Plus Size"];
const norm = s => String(s ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const str = s => typeof s === "string" && s.trim().length > 0;
const arr = (a, label) => { if (!Array.isArray(a)) throw Error(label + " must be an array"); return a; };
const unique = a => [...new Set(a)];
function text(s, label) { if (!str(s)) throw Error(label + " must be nonempty text"); return s.trim(); }
function list(a, label) { return unique(arr(a, label).map(v => text(v, label))); }
function validUrl(s) {
  try { const u = new URL(s); return u.protocol === "https:" && !!u.hostname && !u.username && !u.password; } catch { return false; }
}
function sourceText(s, label) {
  const clean = text(s, label);
  if (!clean.match(/https:\/\/[^\s]+/)) throw Error(label + " must name the evidence and include its verified HTTPS URL");
  return clean;
}
function ids(a, sole, label, min, max = Infinity) {
  const v = list(a, label);
  if (v.length < min || v.length > max || v.some(id => !sole.has(id))) {
    throw Error(label + " must contain only current active catalog IDs (" + min + "–" + max + ")");
  }
  return v;
}
/**
 * Returns new arrays and a compact reporting summary. No writes or mutations.
 * Same-date Dot reruns are no-ops; previous queue entries and trend reports are never removed.
 */
export function prepareTrendResearch({ products, posts, queue, signals }, report) {
  if (!report || !/^\d{4}-\d{2}-\d{2}$/.test(report.date) ||
      new Date(report.date + "T00:00:00Z").toISOString().slice(0,10) !== report.date) throw Error("report.date must be a real UTC ISO date");
  const date = report.date;
  if (signals.some(run => run.date === date && run.researchModel === RESEARCH_MODEL)) {
    return { queue, signals, added: [], duplicate: true, digest: { date, duplicate: true, trends: 0, gaps: 0, blogIdeas: 0 } };
  }

  const live = products.filter(p => p.active !== false && p.images?.length);
  const liveIds = new Set(live.map(p => p.id));
  const liveCategories = new Set(live.map(p => p.category));
  const known = new Set([...queue.map(q => q.query), ...posts.flatMap(p => [p.topic, p.title])].map(norm).filter(Boolean));
  const entries = arr(report.entries, "report.entries");
  if (entries.length > 3) throw Error("Maximum three new, differentiated article ideas per weekly report; fewer is fine.");
  const added = [];
  for (const e of entries) {
    const query = text(e.query, "entry.query").toLowerCase();
    if (known.has(norm(query))) continue;
    const productIds = ids(e.productIds, liveIds, "entry.productIds", 1, 4);
    const keywords = list(e.keywords, "entry.keywords").map(k => k.toLowerCase());
    const months = unique(arr(e.months, "entry.months"));
    if (!BLOG_CATEGORIES.includes(e.category)) throw Error("Unknown blog category: " + e.category);
    if (!months.length || months.some(m => !Number.isInteger(m) || m < 1 || m > 12)) throw Error("Invalid relevance months for " + query);
    if (keywords.length < 1 || keywords.length > 6) throw Error("Use one to six genuine related search phrases, not filler.");
    const productCategories = list(e.productCategories, "entry.productCategories");
    if (productCategories.some(c => !liveCategories.has(c))) throw Error("Unknown product category for " + query);
    added.push({ query, keywords: unique(keywords), productIds, category: e.category, months, productCategories,
      source: "research", researchModel: RESEARCH_MODEL, addedAt: date, why: sourceText(e.why, "entry.why") });
    known.add(norm(query));
  }

  const trends = arr(report.trends, "report.trends");
  if (trends.length > 6) throw Error("Maximum six well-supported product trends; fewer is fine.");
  const verifiedTrends = trends.map(t => {
    if (!["rising","peaking","steady"].includes(t.momentum)) throw Error("Invalid momentum");
    if (!["we sell it","partial","gap"].includes(t.fit)) throw Error("Invalid catalog fit");
    const sources = arr(t.sources, "trend.sources").map(x => ({
      name: text(x.name, "source.name"), url: text(x.url, "source.url"),
    }));
    if (!sources.length || sources.some(s => !validUrl(s.url))) throw Error("Every trend requires a named verified HTTPS source");
    const productIds = ids(t.productIds, liveIds, "trend.productIds", t.fit === "gap" ? 0 : 1);
    if (t.fit === "gap" && productIds.length) throw Error("An actual catalog gap must not have matching product IDs");
    const missing = list(t.missing, "trend.missing");
    if (t.fit === "gap" && !missing.length) throw Error("Name the actual missing product for a gap");
    return { name: text(t.name, "trend.name"), what: text(t.what, "trend.what"),
      searches: list(t.searches, "trend.searches"), evidence: text(t.evidence, "trend.evidence"),
      sources, missing, momentum: t.momentum, fit: t.fit, productIds, idea: text(t.idea, "trend.idea") };
  });
  const gaps = arr(report.gaps, "report.gaps").map(g => ({
    query: text(g.query, "gap.query"), why: sourceText(g.why, "gap.why"),
  }));
  const run = { date, researchModel: RESEARCH_MODEL, trends: verifiedTrends, gaps,
    blogIdeas: added.map(({query,why,productIds}) => ({query,why,productIds})) };
  const gapCount = gaps.length + verifiedTrends.filter(t => t.fit === "gap" || t.missing.length).length;
  return { queue: [...added, ...queue], signals: [run, ...signals], added, duplicate: false,
    digest: { date, duplicate: false, trends: verifiedTrends.length, gaps: gapCount, blogIdeas: added.length } };
}

// CLI dry-runs by default. --write stages local data files for review/one atomic Git
// commit. It never emails or pushes; keep the two outputs in one commit.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = process.argv[2];
  if (!input || input.startsWith("--")) { console.error("Usage: node scripts/prepare-trend-research.mjs <report.json> [--write]"); process.exit(1); }
  try {
    const root = join(dirname(fileURLToPath(import.meta.url)), "..");
    const path = name => join(root, "data", name);
    const load = name => JSON.parse(readFileSync(path(name), "utf8"));
    const result = prepareTrendResearch({ products: load("products.json"), posts: load("blog-posts.json"), queue: load("blog-queue.json"), signals: load("trend-signals.json") },
      JSON.parse(readFileSync(input, "utf8")));
    console.log(JSON.stringify(result.digest, null, 2));
    if (process.argv.includes("--write") && !result.duplicate) {
      // Write both validated outputs before replacing existing files. The caller
      // must commit them together against the same freshly checked main revision.
      for (const [file, value] of [["blog-queue.json", result.queue], ["trend-signals.json", result.signals]]) {
        writeFileSync(path(file + ".dot-tmp"), JSON.stringify(value, null, 2) + "\n");
      }
      for (const file of ["blog-queue.json", "trend-signals.json"]) renameSync(path(file + ".dot-tmp"), path(file));
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
