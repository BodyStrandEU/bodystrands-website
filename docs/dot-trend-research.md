# Weekly Bodystrands trend research (no paid API)

The paid GitHub Actions schedule has been removed. The legacy workflow and CLI
are manual fallbacks only; do not invoke them unless Gio explicitly approves
that particular paid Anthropic run. Dot's research is the default.

## Run order and evidence

Run once per week, ideally Monday morning before the one weekly Journal article
is researched/published (allow time between tasks). Begin with the current
default-branch revision, not an old catalog or cached product list.

1. Read `data/products.json`: only active, photographed products can be linked.
2. Read `data/blog-posts.json`, `data/blog-queue.json`, the latest
   `data/trend-signals.json` and `data/seo-keywords.json`. Use existing first-party
   Search Console/GA4 figures when available, distinguishing observations from
   broader market signals. Do not invent keyword volumes, ranking difficulty,
   sales, audience behavior, or numbers from social trends.
3. Research genuine current/next-season demand with available included web
   research. Prefer dated first-party search/trend reports and trustworthy trade
   reporting. Verify every cited URL, quote figures accurately, explain dates
   and geography when known, and avoid recycled/fabricated trend claims.
4. Distinguish exact catalog matches, partial coverage and real gaps. A trend
   with no matching product is a product opportunity, not a catalog-backed
   article. Recommend no purchase or paid service automatically.
5. Produce at most 1–3 differentiated article angles (fewer/none is fine), and
   up to six credible trends. Skip published titles/topics, queued phrases and
   near-duplicates. Focus on meaningful occasion, gift, fit, styling and utility
   searches, not generic filler. Link only actual matching IDs. If no strong
   new findings, make that explicit. Keep the existing SEO/Journal cadence.

## Input and output contract

Prepare a JSON report, UTC date `YYYY-MM-DD`, in this shape (illustrative keys;
replace every example with evidence genuinely found in the run).

```json
{
  "date": "2027-01-04",
  "entries": [{
    "query": "specific natural-language search",
    "keywords": ["related long-tail search"],
    "productIds": ["actual-live-product-id"],
    "category": "Style Guide",
    "months": [1, 2, 3],
    "productCategories": ["Belly Chains"],
    "why": "Named evidence and its verified HTTPS URL"
  }],
  "trends": [{
    "name": "Specific trend",
    "what": "What it is, why shoppers care",
    "searches": ["exact search wording"],
    "evidence": "Dated, sourced findings; no invented metrics",
    "sources": [{"name": "Original publisher", "url": "https://example.com/verified-report"}],
    "missing": [],
    "momentum": "rising",
    "fit": "we sell it",
    "productIds": ["actual-live-product-id"],
    "idea": "Proposed catalog or content action"
  }],
  "gaps": [{"query": "unmatched opportunity", "why": "Named evidence and verified HTTPS URL"}]
}
```

Allowed article categories: Style Guide, Gift Guide, Personalized Jewelry,
Care & Quality, Inspiration, Plus Size. Trend momentum is rising, peaking or
steady. Trend fit is we sell it, partial or gap; a gap has zero product IDs
and names the missing product(s). All cited URLs must be actually verified;
the validator checks URL formatting, not factual accuracy. Do not use example
domains in real reports.

Run locally in an isolated checkout with Node:
```sh
node scripts/prepare-trend-research.mjs /path/to/report.json
node scripts/prepare-trend-research.mjs /path/to/report.json --write
node --test tests/prepare-trend-research.test.mjs
```

The dry run prints counts. --write prepends validated new entries to
`data/blog-queue.json` (source research, researchModel dot-web-research,
addedAt UTC date) and a corresponding report to `data/trend-signals.json`
(date, researchModel, trends, gaps, blogIdeas). It never writes metadata,
product catalog, published blog articles or credentials. Existing history is
preserved without truncation. Same-date Dot re-runs are no-ops. The original
paid model's entries and reports remain untouched.

For a connector-only run, use the same exported prepareTrendResearch merge
function or equivalent validated logic and commit the two JSON files together
on a freshly verified default branch. Never force-push; if main changes,
refetch, revalidate and re-merge. Use a research-only [skip ci] commit so routine
site deployment is not triggered; the queue/report are private data, not live
pages. Article publication is a separate task and requires its normal deploy.

Send Gio a concise weekly digest in the authorized one-to-one conversation:
strongest supported demand signal, best matching existing product(s), real gap(s),
queued angles and evidence links. No Resend/API call or external email is required.
If the evidence is weak or unchanged, say so and avoid unnecessary catalog edits.
