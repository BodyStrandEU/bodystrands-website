export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isValidToken, COOKIE_NAME } from "@/lib/auth";
import { ga4Client } from "@/lib/ga4";
import { gscClient, pickSite } from "@/lib/gsc";
import { products } from "@/lib/products";

// Explicit fetch-based HTTP client — required for Stripe's SDK under the Cloudflare Workers runtime.
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
});

// Tiny per-isolate cache with in-flight de-duplication: refreshes within the TTL (several tabs, the 60s
// auto-refresh, quick period flips) reuse one upstream call instead of hammering Stripe/GA4/Search Console.
// "Refresh" sends ?fresh=1 to bypass it.
const memo = new Map<string, { at: number; p: Promise<unknown> }>();
function cached<T>(key: string, ttlMs: number, fresh: boolean, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (!fresh && hit && Date.now() - hit.at < ttlMs) return hit.p as Promise<T>;
  const p = fn();
  memo.set(key, { at: Date.now(), p });
  p.catch(() => { if (memo.get(key)?.p === p) memo.delete(key); });
  if (memo.size > 40) { for (const [k, v] of memo) if (Date.now() - v.at > 600000) memo.delete(k); }
  return p;
}

function checkAuth(request: NextRequest): boolean {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  return !!token && isValidToken(token);
}

function periodToRange(period: string): { gte: number; lte?: number; label: string; chartUnit: "hour" | "day" | "week"; chartPoints: number; ga4Start: string; ga4End: string; chartEnd: Date } {
  const now = Math.floor(Date.now() / 1000);
  const startOfToday = Math.floor(new Date(new Date().setHours(0, 0, 0, 0)).getTime() / 1000);
  switch (period) {
    case "today":
      return { gte: startOfToday, label: "Today", chartUnit: "hour", chartPoints: 24, ga4Start: "today", ga4End: "today", chartEnd: new Date() };
    case "yesterday": {
      const endOfYesterday = new Date(new Date().setHours(0, 0, 0, 0) - 1000); // 23:59:59 yesterday
      return { gte: startOfToday - 86400, lte: startOfToday - 1, label: "Yesterday", chartUnit: "hour", chartPoints: 24, ga4Start: "yesterday", ga4End: "yesterday", chartEnd: endOfYesterday };
    }
    case "7d":
      return { gte: now - 7 * 86400, label: "Last 7 Days", chartUnit: "day", chartPoints: 7, ga4Start: "7daysAgo", ga4End: "today", chartEnd: new Date() };
    case "30d":
      return { gte: now - 30 * 86400, label: "Last 30 Days", chartUnit: "day", chartPoints: 30, ga4Start: "30daysAgo", ga4End: "today", chartEnd: new Date() };
    case "90d":
      return { gte: now - 90 * 86400, label: "Last 90 Days", chartUnit: "week", chartPoints: 13, ga4Start: "90daysAgo", ga4End: "today", chartEnd: new Date() };
    case "all":
      return { gte: 0, label: "All Time", chartUnit: "week", chartPoints: 52, ga4Start: "365daysAgo", ga4End: "today", chartEnd: new Date() };
    default:
      return { gte: now - 30 * 86400, label: "Last 30 Days", chartUnit: "day", chartPoints: 30, ga4Start: "30daysAgo", ga4End: "today", chartEnd: new Date() };
  }
}

// Comparison window (same length, immediately before the selected one) for "vs previous" deltas.
function prevRange(period: string): { gte: number; lte: number; ga4Start: string; ga4End: string } | null {
  const now = Math.floor(Date.now() / 1000);
  const startOfToday = Math.floor(new Date(new Date().setHours(0, 0, 0, 0)).getTime() / 1000);
  switch (period) {
    case "today":     return { gte: startOfToday - 86400, lte: startOfToday - 1, ga4Start: "yesterday", ga4End: "yesterday" };
    case "yesterday": return { gte: startOfToday - 2 * 86400, lte: startOfToday - 86400 - 1, ga4Start: "2daysAgo", ga4End: "2daysAgo" };
    case "7d":        return { gte: now - 14 * 86400, lte: now - 7 * 86400 - 1, ga4Start: "14daysAgo", ga4End: "8daysAgo" };
    case "30d":       return { gte: now - 60 * 86400, lte: now - 30 * 86400 - 1, ga4Start: "60daysAgo", ga4End: "31daysAgo" };
    case "90d":       return { gte: now - 180 * 86400, lte: now - 90 * 86400 - 1, ga4Start: "180daysAgo", ga4End: "91daysAgo" };
    default:          return null;
  }
}

type PaidSession = Stripe.Checkout.Session;
type RefundInfo = { amount: number; refunded: number };

// Every paid checkout session in a window (auto-paginated; the old single page silently capped at 100)
// plus the refund state of each one, read from its charge. Money in major units.
async function fetchStripeWindow(gte: number, lte?: number) {
  const created = { ...(gte > 0 ? { gte } : {}), ...(lte ? { lte } : {}) };
  const sessions: PaidSession[] = [];
  for await (const s of stripe.checkout.sessions.list({ limit: 100, ...(Object.keys(created).length ? { created } : {}) })) {
    if (s.payment_status === "paid") sessions.push(s);
    if (sessions.length >= 3000) break;
  }
  const refundByPI = new Map<string, RefundInfo>();
  let n = 0;
  for await (const c of stripe.charges.list({ limit: 100, ...(Object.keys(created).length ? { created } : {}) })) {
    const pi = typeof c.payment_intent === "string" ? c.payment_intent : c.payment_intent?.id;
    if (pi && c.status === "succeeded") refundByPI.set(pi, { amount: c.amount / 100, refunded: c.amount_refunded / 100 });
    if (++n >= 6000) break;
  }
  return { sessions, refundByPI };
}

function refundOf(s: PaidSession, map: Map<string, RefundInfo>): number {
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
  return (pi && map.get(pi)?.refunded) || 0;
}

function summarize(sessions: PaidSession[], map: Map<string, RefundInfo>) {
  let gross = 0, refunded = 0, refundedOrders = 0, fullyRefunded = 0;
  const emails = new Set<string>();
  for (const s of sessions) {
    const amt = (s.amount_total ?? 0) / 100;
    const ref = Math.min(refundOf(s, map), amt);
    gross += amt; refunded += ref;
    if (ref > 0) refundedOrders++;
    if (ref >= amt && amt > 0) fullyRefunded++;
    const e = s.customer_details?.email; if (e) emails.add(e);
  }
  const net = gross - refunded;
  const keptOrders = sessions.length - fullyRefunded;
  return {
    gross, refunded, net,
    orderCount: sessions.length, refundedOrders, fullyRefunded, keptOrders,
    aov: keptOrders > 0 ? net / keptOrders : 0,
    uniqueCustomers: emails.size,
    refundRate: gross > 0 ? refunded / gross : 0,
  };
}

function buildChartKeys(unit: "hour" | "day" | "week", points: number, endDate: Date): string[] {
  const keys: string[] = [];
  const now = endDate;
  for (let i = points - 1; i >= 0; i--) {
    if (unit === "hour") {
      const d = new Date(now);
      d.setHours(d.getHours() - i, 0, 0, 0);
      keys.push(`${d.getHours()}:00`);
    } else if (unit === "day") {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      keys.push(`${d.getMonth() + 1}/${d.getDate()}`);
    } else {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      keys.push(`${d.getMonth() + 1}/${d.getDate()}`);
    }
  }
  return keys;
}

function sessionToChartKey(ts: number, unit: "hour" | "day" | "week"): string {
  const d = new Date(ts * 1000);
  if (unit === "hour") return `${d.getHours()}:00`;
  if (unit === "day")  return `${d.getMonth() + 1}/${d.getDate()}`;
  // week — round down to nearest Monday
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  return `${monday.getMonth() + 1}/${monday.getDate()}`;
}

async function fetchGA4(propertyId: string, credJson: string, ga4Start: string, ga4End: string, prev: { ga4Start: string; ga4End: string } | null) {
  const runReport  = await ga4Client(propertyId, credJson);
  const dateRanges = [{ startDate: ga4Start, endDate: ga4End }];

  const [overview, channelRes, sourceMedium, devices, countries, topPages, addToCartByProduct, orderAttribution, funnelRes, prevOverview] = await Promise.all([
    runReport({ dateRanges, metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "engagementRate" }, { name: "newUsers" }] }),
    runReport({ dateRanges, dimensions: [{ name: "sessionDefaultChannelGroup" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: "8" }),
    runReport({ dateRanges, dimensions: [{ name: "sessionSource" }, { name: "sessionMedium" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: "10" }),
    runReport({ dateRanges, dimensions: [{ name: "deviceCategory" }], metrics: [{ name: "sessions" }] }),
    runReport({ dateRanges, dimensions: [{ name: "country" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: "8" }),
    runReport({ dateRanges, dimensions: [{ name: "pagePath" }], metrics: [{ name: "screenPageViews" }], orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }], limit: "10" }),
    runReport({ dateRanges, dimensions: [{ name: "itemName" }], metrics: [{ name: "itemsAddedToCart" }], orderBys: [{ metric: { metricName: "itemsAddedToCart" }, desc: true }], limit: "10" }),
    // Definitive per-order attribution: transactionId is set to the Stripe checkout session id
    // (see SuccessPage.tsx's gtag purchase event), so this joins 1:1 to a specific Stripe order.
    runReport({
      dateRanges,
      dimensions: [{ name: "transactionId" }, { name: "sessionSource" }, { name: "sessionMedium" }, { name: "sessionDefaultChannelGroup" }, { name: "landingPagePlusQueryString" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: { filter: { fieldName: "eventName", stringFilter: { value: "purchase" } } },
      limit: "100",
    }),
    // Shopping funnel: how many times each step fired in the period.
    runReport({
      dateRanges,
      dimensions: [{ name: "eventName" }],
      metrics: [{ name: "eventCount" }, { name: "totalUsers" }],
      dimensionFilter: { filter: { fieldName: "eventName", inListFilter: { values: ["session_start", "view_item", "add_to_cart", "begin_checkout", "purchase"] } } },
    }).catch((e) => { console.error("GA4 funnel error:", e); return null; }),
    prev
      ? runReport({ dateRanges: [{ startDate: prev.ga4Start, endDate: prev.ga4End }], metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "engagementRate" }, { name: "newUsers" }] }).catch(() => null)
      : Promise.resolve(null),
  ]);
  const funnelRow = (name: string) => {
    const r = (funnelRes?.rows ?? []).find((x) => x.dimensionValues?.[0]?.value === name);
    return { events: parseInt(r?.metricValues?.[0]?.value ?? "0"), users: parseInt(r?.metricValues?.[1]?.value ?? "0") };
  };
  const pRow = prevOverview?.rows?.[0]?.metricValues ?? [];

  const row0 = overview.rows?.[0]?.metricValues ?? [];
  const atcRows = addToCartByProduct.rows ?? [];
  return {
    sessions:       parseInt(row0[0]?.value ?? "0"),
    users:          parseInt(row0[1]?.value ?? "0"),
    engagementRate: parseFloat(row0[2]?.value ?? "0"),
    newUsers:       parseInt(row0[3]?.value ?? "0"),
    prev: prevOverview ? {
      sessions: parseInt(pRow[0]?.value ?? "0"),
      users: parseInt(pRow[1]?.value ?? "0"),
      engagementRate: parseFloat(pRow[2]?.value ?? "0"),
      newUsers: parseInt(pRow[3]?.value ?? "0"),
    } : null,
    funnel: {
      sessions: funnelRow("session_start").events,
      viewItem: funnelRow("view_item").users,
      addToCart: funnelRow("add_to_cart").users,
      beginCheckout: funnelRow("begin_checkout").users,
      purchase: funnelRow("purchase").users,
    },
    channels:  (channelRes.rows  ?? []).map((r) => ({ channel:  r.dimensionValues?.[0]?.value ?? "", sessions: parseInt(r.metricValues?.[0]?.value ?? "0") })),
    sources:   (sourceMedium.rows ?? []).map((r) => ({ source: r.dimensionValues?.[0]?.value ?? "", medium: r.dimensionValues?.[1]?.value ?? "", sessions: parseInt(r.metricValues?.[0]?.value ?? "0") })),
    devices:   (devices.rows  ?? []).map((r) => ({ device:   r.dimensionValues?.[0]?.value ?? "", sessions: parseInt(r.metricValues?.[0]?.value ?? "0") })),
    countries: (countries.rows ?? []).map((r) => ({ country:  r.dimensionValues?.[0]?.value ?? "", sessions: parseInt(r.metricValues?.[0]?.value ?? "0") })),
    topPages:  (topPages.rows  ?? []).map((r) => ({ path:     r.dimensionValues?.[0]?.value ?? "", views:    parseInt(r.metricValues?.[0]?.value ?? "0") })),
    addToCartProducts: atcRows.map((r) => ({ name: r.dimensionValues?.[0]?.value ?? "", count: parseInt(r.metricValues?.[0]?.value ?? "0") })),
    totalAddToCarts: atcRows.reduce((sum, r) => sum + parseInt(r.metricValues?.[0]?.value ?? "0"), 0),
    orderAttribution: (orderAttribution.rows ?? []).map((r) => ({
      transactionId: r.dimensionValues?.[0]?.value ?? "",
      source:        r.dimensionValues?.[1]?.value ?? "",
      medium:        r.dimensionValues?.[2]?.value ?? "",
      channel:       r.dimensionValues?.[3]?.value ?? "",
      landingPage:   r.dimensionValues?.[4]?.value ?? "",
    })),
  };
}

// Search Console: how often Google shows the site (impressions) and for what —
// the early signal for new pages, long before they earn clicks.
async function fetchGSC(credJson: string, start: string, end: string) {
  const gsc  = await gscClient(credJson);
  const site = pickSite(await gsc.sites());
  if (!site) throw new Error("The service account has no Search Console property — add it under Settings → Users and permissions.");
  const range = { startDate: start, endDate: end };
  const [totals, queries, pages] = await Promise.all([
    gsc.query(site, { ...range }),
    gsc.query(site, { ...range, dimensions: ["query"], rowLimit: 10 }),
    gsc.query(site, { ...range, dimensions: ["page"], rowLimit: 1000 }),
  ]);
  const t = totals[0];
  const path = (url: string) => { try { return new URL(url).pathname; } catch { return url; } };
  const blogPages = pages.filter((r) => path(r.keys?.[0] ?? "").startsWith("/blog/"));
  return {
    site,
    clicks:      t?.clicks ?? 0,
    impressions: t?.impressions ?? 0,
    ctr:         t?.ctr ?? 0,
    position:    t?.position ?? 0,
    queries: queries.map((r) => ({ query: r.keys?.[0] ?? "", clicks: r.clicks, impressions: r.impressions, position: r.position })),
    pages:   pages.slice(0, 10).map((r) => ({ path: path(r.keys?.[0] ?? ""), clicks: r.clicks, impressions: r.impressions })),
    blogPagesSeen: blogPages.length,
    blogImpressions: blogPages.reduce((sum, r) => sum + r.impressions, 0),
    // Per-post search data (used for blog reviews: keep/merge decisions).
    blogPages: blogPages.map((r) => ({ path: path(r.keys?.[0] ?? ""), clicks: r.clicks, impressions: r.impressions, position: r.position })),
  };
}

// Wishlist likes, read from Cloudflare KV (see app/(site)/api/wishlist-like/route.ts, which
// increments these counters) — not GA4, which has no item-scoped metric for a custom event
// like add_to_wishlist. All-time counts only (KV keys aren't dated), independent of the
// period filter the rest of this dashboard uses.
async function fetchWishlistLikes() {
  const { env } = await getCloudflareContext({ async: true });
  const kv = env.WISHLIST_LIKES;
  if (!kv) return { likedProducts: [] as { name: string; count: number }[], totalLikes: 0 };

  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const list = await kv.list({ prefix: "like:", cursor });
    keys.push(...list.keys.map((k: { name: string }) => k.name));
    cursor = list.list_complete ? undefined : list.cursor;
  } while (cursor);

  const counts = await Promise.all(keys.map(async (key) => {
    const productId = key.slice("like:".length);
    const value = parseInt((await kv.get(key)) ?? "0", 10) || 0;
    const product = products.find((p) => p.id === productId);
    return { name: product?.name ?? productId, count: value };
  }));

  const likedProducts = counts.sort((a, b) => b.count - a.count).slice(0, 10);
  const totalLikes = counts.reduce((sum, c) => sum + c.count, 0);
  return { likedProducts, totalLikes };
}

// GA4 date strings can be relative ("30daysAgo", "today"); Search Console needs YYYY-MM-DD.
function toIsoDate(d: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const date = new Date();
  if (d === "yesterday") date.setDate(date.getDate() - 1);
  const m = d.match(/^(\d+)daysAgo$/);
  if (m) date.setDate(date.getDate() - Number(m[1]));
  return date.toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  if (!checkAuth(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const period = request.nextUrl.searchParams.get("period") ?? "30d";
  const fresh = request.nextUrl.searchParams.get("fresh") === "1";
  const { gte, lte, label, chartUnit, chartPoints, ga4Start, ga4End, chartEnd } = periodToRange(period);

  try {
    const prev = prevRange(period);
    // Live from Stripe on every load: paid sessions + the refund state of each charge.
    const [cur, prevWin, issued] = await cached(`stripe:${period}`, 30_000, fresh, () => Promise.all([
      fetchStripeWindow(gte, lte),
      prev ? fetchStripeWindow(prev.gte, prev.lte) : Promise.resolve(null),
      (async () => {
        // Refunds actually issued inside the window, even for older orders (cash view).
        let total = 0, count = 0;
        for await (const r of stripe.refunds.list({ limit: 100, ...(gte > 0 || lte ? { created: { ...(gte > 0 ? { gte } : {}), ...(lte ? { lte } : {}) } } : {}) })) {
          if (r.status === "succeeded" || r.status === "pending") { total += r.amount / 100; count++; }
          if (count >= 2000) break;
        }
        return { total, count };
      })(),
    ]));
    const paid = cur.sessions;
    const sum = summarize(paid, cur.refundByPI);
    const prevSum = prevWin ? summarize(prevWin.sessions, prevWin.refundByPI) : null;

    const productMap: Record<string, { count: number; gross: number; refunded: number }> = {};
    const countryMap: Record<string, number> = {};

    const chartKeys = buildChartKeys(chartUnit, chartPoints, chartEnd);
    const chartData: Record<string, number> = Object.fromEntries(chartKeys.map((k) => [k, 0]));
    const chartRefunds: Record<string, number> = Object.fromEntries(chartKeys.map((k) => [k, 0]));
    const chartOrders: Record<string, number> = Object.fromEntries(chartKeys.map((k) => [k, 0]));

    for (const s of paid) {
      const amt     = (s.amount_total ?? 0) / 100;
      const ref     = Math.min(refundOf(s, cur.refundByPI), amt);
      const name    = s.metadata?.productName ?? "Unknown";
      const country = s.customer_details?.address?.country ?? "Unknown";

      if (!productMap[name]) productMap[name] = { count: 0, gross: 0, refunded: 0 };
      productMap[name].count++;
      productMap[name].gross += amt;
      productMap[name].refunded += ref;
      countryMap[country] = (countryMap[country] ?? 0) + 1;

      const key = sessionToChartKey(s.created, chartUnit);
      if (key in chartData) { chartData[key] += amt - ref; chartRefunds[key] += ref; chartOrders[key] += 1; }
    }

    const recentOrders = paid.slice(0, 20).map((s) => {
      const amount = (s.amount_total ?? 0) / 100;
      const refunded = Math.min(refundOf(s, cur.refundByPI), amount);
      return {
        id:            s.id,
        productName:   s.metadata?.productName ?? "Unknown",
        amount,
        refunded,
        refundStatus:  refunded <= 0 ? "none" : refunded >= amount ? "full" : "partial",
        currency:      (s.currency ?? "eur").toUpperCase(),
        customerEmail: s.customer_details?.email ?? "—",
        customerName:  s.customer_details?.name ?? "—",
        country:       s.customer_details?.address?.country ?? "—",
        createdAt:     s.created,
        paymentIntent: typeof s.payment_intent === "string" ? s.payment_intent : null,
      };
    });

    const topProducts = Object.entries(productMap)
      .map(([name, d]) => ({ name, count: d.count, revenue: d.gross - d.refunded, refunded: d.refunded }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const topCountries = Object.entries(countryMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([country, count]) => ({ country, count }));

    const ga4PropertyId = process.env.GA4_PROPERTY_ID;
    const ga4Creds      = process.env.GA4_SERVICE_ACCOUNT_JSON;
    // GA4, Search Console and the wishlist KV are independent: run them side by side (they used to run
    // one after another, so the page waited for the sum of all three). Google's numbers move slowly,
    // so they are cached for 2 minutes.
    const [ga4Res, gscRes, likesRes] = await Promise.allSettled([
      ga4PropertyId && ga4Creds
        ? cached(`ga4:${period}`, 120_000, fresh, () => fetchGA4(ga4PropertyId, ga4Creds, ga4Start, ga4End, prev))
        : Promise.resolve(null),
      ga4PropertyId && ga4Creds
        ? cached(`gsc:${period}`, 120_000, fresh, () => fetchGSC(ga4Creds, toIsoDate(ga4Start), toIsoDate(ga4End)))
        : Promise.resolve(null),
      cached("likes", 60_000, fresh, fetchWishlistLikes),
    ]);
    const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
    const ga4 = ga4Res.status === "fulfilled" ? ga4Res.value : null;
    const ga4Error = ga4Res.status === "rejected" ? (console.error("GA4 error:", ga4Res.reason), errMsg(ga4Res.reason)) : null;
    const gsc = gscRes.status === "fulfilled" ? gscRes.value : null;
    const gscError = gscRes.status === "rejected" ? (console.error("Search Console error:", gscRes.reason), errMsg(gscRes.reason)) : null;
    const wishlistLikes = likesRes.status === "fulfilled" ? likesRes.value : null;
    if (likesRes.status === "rejected") console.error("Wishlist likes KV error:", likesRes.reason);

    // transactionId in GA4's purchase event is set to the Stripe checkout session id, so this
    // joins each order to the exact session that converted — not a channel-group guess.
    const attributionByTxId = new Map((ga4?.orderAttribution ?? []).map((a) => [a.transactionId, a]));
    const recentOrdersWithSource = recentOrders.map((o) => {
      const match = attributionByTxId.get(o.id);
      return {
        ...o,
        source:      match?.source  ?? null,
        medium:      match?.medium  ?? null,
        channel:     match?.channel ?? null,
        landingPage: match?.landingPage ?? null,
      };
    });

    return NextResponse.json({
      period,
      periodLabel: label,
      chartUnit,
      // revenue = NET (gross minus refunds). All figures are live from Stripe charges.
      revenue: sum.net,
      grossRevenue: sum.gross,
      refunded: sum.refunded,
      refundRate: sum.refundRate,
      refundedOrders: sum.refundedOrders,
      fullyRefundedOrders: sum.fullyRefunded,
      refundsIssued: issued.total,
      refundsIssuedCount: issued.count,
      orderCount: sum.orderCount,
      keptOrders: sum.keptOrders,
      aov: sum.aov,
      uniqueCustomers: sum.uniqueCustomers,
      previous: prevSum ? { revenue: prevSum.net, gross: prevSum.gross, refunded: prevSum.refunded, orderCount: prevSum.orderCount, aov: prevSum.aov, uniqueCustomers: prevSum.uniqueCustomers } : null,
      fetchedAt: Date.now(),
      chartData,
      chartRefunds,
      chartOrders,
      recentOrders: recentOrdersWithSource,
      topProducts,
      topCountries,
      ga4,
      ga4Ready: !!(ga4PropertyId && ga4Creds),
      ga4Error,
      gsc,
      gscError,
      likedProducts: wishlistLikes?.likedProducts ?? [],
      totalLikes: wishlistLikes?.totalLikes ?? 0,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}
