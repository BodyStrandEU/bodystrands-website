# Bodystrands protected product SEO refresh

This replaces the previous manual paid Anthropic CTR rewrite. The existing
`data/seo-overrides.json` remains authoritative; no existing entry is discarded.
Claude and Dot share the same main branch and this documented guard.

## Rules (Gio, December 28, 2026)

- English product metadata only. Do not change product names, URLs, photos,
  localized SEO, category pages, blog pages, canonical, Shopping feed or catalog.
- Protect any product with a genuine paid checkout item (including multi-item
  carts, older sales and refunded paid orders), any lifetime Google web/image
  click, top-two ranking, AI referral, landing purchase, add-to-cart or 10+ landing sessions.
  Google Search Console's latest 3 days can be incomplete. Any uncertain data,
  ambiguous historical paid-line mapping, stale report or incomplete Git history
  fails closed; no automatic update.
- Minimum 60 days from publication OR last relevant SEO/catalog text edit,
  whichever was later. Scan full Git history; compare individual product text,
  metadata, title phrases and override contents, not file timestamps. Image-only
  updates and sale price changes do not reset the timer. A manual rewrite resets
  it too. At 90 days, low-data listings enter research-only review.
- Auto-eligible only with zero traction, at least 100 English web impressions
  in the latest 30 finalized days and a genuine query with at least 15 impressions, zero clicks,
  and average position 3–10; page-two opportunities stay research/content-only. Research relevance, competing current pages and
  buyer intent before drafting. No invented product attributes. No duplicate
  product titles, no manufactured keyword volume, no keyword stuffing.
- At most three distinct English product overrides per run. The first batch can
  be reviewed together; subsequent automatic runs still enforce every guard.
- No paid API. Dot researches and writes proposed titles/descriptions, not
  Anthropic or unsupervised code. Keep the existing locale translations, products,
  price, assets and unrelated overrides. Record prior exact override (or null),
  prior source title/description and update date to allow rollback.

## Data and workflow

The signed-in admin-only `GET /api/admin/seo-refresh-evidence` returns aggregate
per-product counts, Search Console page totals and a small set of recent search
queries, not customer names, addresses, order IDs, measurement notes, or secrets.
Stripe completed paid sessions and expanded line items protect real sales; Google
page-level data is separate from the query-level research report. Do not commit
the aggregate private evidence or expose it in a public route.

Fetch the current main into an isolated full-history working copy; keep current
evidence in a temporary file. If the admin report is incomplete, unavailable,
thresholded, or more than 24 hours old, skip automatic rewrites.

```
node scripts/seo-ctr-rewrite.mjs --repo /path/to/isolated/repo --ref origin/main --evidence /temporary/evidence.json
```

For an isolated partial clone with full commit history but missing historic JSON blobs, add `--fetch-history` to read only the required hash-verified JSON blobs through the already authenticated GitHub CLI rather than fetching historical photos. Never use a shallow history.

This emits a dry-run report with base SHA, current fingerprints, candidates and
protected reasons. Research exact candidates with fresh relevant search data.
Prepare an external temporary plan:
`{"ref":"<base SHA>","proposals":[{"id":"<eligible ID>","fingerprint":"<report fingerprint>","title":"... | Bodystrands","description":"..."}]}`.

Immediately re-read current main and fresh evidence, then run:
```
node scripts/seo-ctr-rewrite.mjs --repo /path/to/isolated/repo --ref origin/main --evidence /temporary/evidence.json --apply /temporary/plan.json --out /temporary/seo-overrides.json
```
The script rechecks eligibility, verifies exact base/fingerprint, validates the
metadata and only creates an external output. Review exact diff, validate
unchanged metadata of every noncandidate and all other paths, run tests and
build, then non-force push only `data/seo-overrides.json` on expected SHA.
Verify live titles and canonical/alternate links, and review results after 60 days.
Do not use `--force`; deliberately disabled. Do not run a paid generator.

Note: Search Console cannot promise every anonymous query row is available;
page-level totals are used for protection, query data only for evidence of
opportunity. Missing positive signals alone never justify a rewrite.
