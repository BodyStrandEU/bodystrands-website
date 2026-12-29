# Bodystrands weekly Journal (Gio-approved, December 29, 2026)

Dot owns one useful, researched article per week; Claude and Dot share main.
The old Mon/Wed/Fri paid Anthropic article generator has no schedule and is
not part of normal publishing. Never run its manual paid fallback or its
underlying generator without Gio's explicit approval to incur that cost.
The fallback is manual-only and requires the explicit confirmation checkbox.
Do not enable it alongside the weekly Dot job.

The weekly keyword/product-trend research is **separate**: it currently calls
Anthropic and emails the owner a trend and catalog-gap report, saves
data/trend-signals.json and data/blog-queue.json, and supports wider product and
keyword research beyond the blog. Keep that schedule intact until a replacement
covers those outputs and the owner agrees to the cutover. The Journal no longer
depends on that job's success; existing queue entries are optional research leads.
Do not start other paid research/translation APIs. Existing published articles,
redirects, metadata, site routing and localized catalog pages are preserved.

## Research and draft

1. Fetch current main into an isolated checkout (do not change Claude's worktree).
   Run `node scripts/prepare-journal-post.mjs --check`. The catalog's published
   date is UTC YYYY-MM-DD. A new article is eligible seven calendar days after
   the most recent date; skip if there is no useful topic or another article has
   been published in that interval.
2. Review the current live catalog, new products, product-level search demand,
   buyer intent, existing article titles/topics and competing product/collection
   pages. Use available real Search Console/GA4 aggregates, Etsy search,
   trustworthy reference sources and search suggestions where accessible.
   Record the evidence, sources, date/window, limitations and differentiated
   query intent in the owner report; never invent search volume or conversion.
   If a source is inaccessible, state that rather than inventing evidence.
3. Prioritize a genuine buying or styling problem, gift recipient/occasion,
   useful fit guidance, or relevant underserved intent. Keep the piece helpful,
   accurate and natural. Do not copy supplier marketing, make unsupported
   waterproof/metal/fit promises, claim invented reviews or keyword-stuff.
   Avoid near-duplicates and protect successful existing pages. Use meaningful
   internal links to active products and categories; use the current catalog
   instead of static suggested prices. Do not claim that URL publication
   guarantees indexing or rankings.
4. Save an external draft JSON (not yet a published article) with these fields:
   `slug`, `title`, `excerpt` (max 160 chars), `date` (today UTC),
   `category` (existing Journal category), `topic` (specific buyer intent),
   `tags`, `content` blocks (`paragraph`, `heading`, `list`), `faq`
   array of question/answer objects, and `featuredProductIds` (1–4 active
   products). Explicit in-text links use
   `<a href="/shop/product-id">helpful anchor</a>`; the renderer also adds
   contextual collection links. The guard blocks unsafe markup, broken
   internal links, reused/redirected slugs, exact duplicate title/topic,
   missing catalog photos, duplicate tags, and the 7-day cadence. Human/Dot
   review remains essential for factual accuracy, semantic overlap and useful
   depth; passing the guard is not an SEO quality or ranking guarantee.

## Validate and deploy

```
node --test scripts/journal-guard.test.mjs
node scripts/prepare-journal-post.mjs --check
node scripts/prepare-journal-post.mjs /tmp/reviewed-draft.json /tmp/new-blog-posts.json
```

The guard writes a new external file exclusively, derives current featured
product fields and read time, prepends exactly one post, and preserves every
old object. It performs no network requests and requires no API key. Verify
the output contains one new record, all historical records are deeply equal
and in their original order, and all other repo files are unchanged. Recheck
main and latest publication just before publishing; regenerate after a race.
Copy validated output to data/blog-posts.json only after review, then commit
only that file (no `[skip ci]`); non-force push on the verified current head.
The existing Cloudflare deployment builds the dynamic Journal pages,
article/FAQ schema, canonical metadata, current product links and sitemap.
Wait for CI, then verify the exact new article URL, Journal index and sitemap,
native metadata, live product links, English shop and localized products.
Do not report publication or indexing until verified (indexing is separate).
Report to Gio in chat: article title/link, buyer intent, evidence, products
and rationale. Keep one article per week; no forced catch-up batches.

## Rollback and handoff

The pre-change article-generator workflow is in commit
bcec103702e1fdfadd35ae1d737a9e7cb0e2dbc6. Historical posts are untouched.
For an erroneous new article, do not delete established URLs casually;
correct the article or use the existing redirect process if needed. If
automatic publication fails, stop and diagnose the exact failure. Restore a
previous JSON from Git only after preserving concurrent edits and confirming
the rollback scope. Do not reactivate paid automatic publishing as a
workaround. The owner can explicitly authorize a single paid manual fallback,
but pause any duplicate scheduled publication and respect the 7-day interval.
