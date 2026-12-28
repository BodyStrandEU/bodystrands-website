export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { isValidToken, COOKIE_NAME } from "@/lib/auth";
import { gscClient, pickSite } from "@/lib/gsc";
import { ga4Client } from "@/lib/ga4";
import { products } from "@/lib/products";
import { seoProductPath, paidProductId, reportIsComplete, isAiSource, type GaReportShape } from "@/lib/seo-refresh-evidence";

const LIMIT = 25_000;
const GA_LIMIT = 10_000;
const LAUNCH = "2026-06-01";
const date = (days = 0) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
const reply = (value: unknown, status = 200) =>
  NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });

type Metric = {
  paidUnits: number; searchClicks: number; imageClicks: number; recentImpressions: number; topRankImpressions: number;
  sessions: number; aiSessions: number; landingPurchases: number; cartAdds: number;
  queries: { q: string; impressions: number; clicks: number; position: number }[];
};

async function readEvidence() {
  const creds = process.env.GA4_SERVICE_ACCOUNT_JSON;
  const prop = process.env.GA4_PROPERTY_ID;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!creds || !prop || !stripeKey) throw new Error("missing-config");
  const active = products.filter(p => p.active !== false);
  const result: Record<string, Metric> = Object.fromEntries(active.map(p => [p.id, {
    paidUnits: 0, searchClicks: 0, imageClicks: 0, recentImpressions: 0, topRankImpressions:0, sessions: 0, aiSessions: 0,
    landingPurchases: 0, cartAdds: 0, queries: [],
  }]));
  const generatedAt = new Date().toISOString();
  const end = date(3), recentStart = date(33);
  const stripe = new Stripe(stripeKey, { httpClient: Stripe.createFetchHttpClient() });

  const sales = async () => {
    let completed = 0, paidOrders = 0, unresolved = 0;
    // Restrict to completed checkouts, with full pagination, not the last 50 or GA landing-page sales.
    for await (const session of stripe.checkout.sessions.list({status: "complete", limit: 100})) {
      if (++completed > 1000) throw new Error("stripe-cap");
      if (session.payment_status !== "paid") continue;
      paidOrders++;
      let hasItem = false;
      let ambiguous = false;
      // New single-item checkout has a stable ID; every multi-item order needs its line items.
      if (session.metadata?.productId && products.some(p => p.id === session.metadata?.productId)) {
        const id = session.metadata.productId;
        if (result[id]) result[id].paidUnits++;
        continue;
      }
      let lines = 0;
      for await (const li of stripe.checkout.sessions.listLineItems(session.id, {limit:100,expand:["data.price.product"]})) {
        if (++lines > 200) throw new Error("line-cap");
        const sp = li.price?.product;
        const metadata = typeof sp === "object" && sp && !("deleted" in sp && sp.deleted) ? sp.metadata : undefined;
        const name = li.description ?? "";
        if (name.trim() === "Gift Wrapping") continue;
        hasItem = true;
        const id = paidProductId(products, metadata?.productId, name);
        if (!id) { ambiguous = true; continue; }
        if (result[id]) result[id].paidUnits += li.quantity ?? 1;
      }
      if (!hasItem || ambiguous) unresolved++;
    }
    // A zero or incomplete history cannot prove that no listing has ever sold.
    return {paidOrders, unresolved, complete: paidOrders > 0 && unresolved === 0};
  };

  const search = async () => {
    const gsc = await gscClient(creds);
    const site = pickSite(await gsc.sites());
    if (!site || !/^sc-domain:bodystrands\.com$|^https:\/\/(www\.)?bodystrands\.com\/$/.test(site)) throw new Error("wrong-search-property");
    const common = {endDate:end,rowLimit:LIMIT,dataState:"final"};
    const page = {dimensions:["page"],dimensionFilterGroups:[{filters:[{dimension:"page",operator:"includingRegex",expression:"/shop/"}]}]};
    const [web,image,recent,queries] = await Promise.all([
      gsc.query(site,{...common,...page,startDate:LAUNCH,type:"web"}),
      gsc.query(site,{...common,...page,startDate:LAUNCH,type:"image"}),
      gsc.query(site,{...common,...page,startDate:recentStart,type:"web"}),
      gsc.query(site,{...common,...page,startDate:recentStart,type:"web",dimensions:["page","query"]}),
    ]);
    for (const [rows,field] of [[web,"searchClicks"],[image,"imageClicks"],[recent,"recentImpressions"]] as const) {
      for (const r of rows) {
        const match = seoProductPath(r.keys?.[0] ?? "");
        if (match && result[match.id]) {
          // Recent impressions must relate to the English listing being rewritten.
          if (field !== "recentImpressions" || match.english) result[match.id][field] += field === "recentImpressions" ? r.impressions : r.clicks;
        }
      }
    }
    for (const r of queries) {
      const match=seoProductPath(r.keys?.[0]??"");
      if (!match || !result[match.id] || !r.keys?.[1]) continue;
      if (r.position <= 2) result[match.id].topRankImpressions += r.impressions;
      if (!match.english) continue;
      result[match.id].queries.push({q:r.keys[1],impressions:r.impressions,clicks:r.clicks,position:r.position});
    }
    for (const p of Object.values(result)) p.queries = p.queries.sort((a,b)=>b.impressions-a.impressions).slice(0,20);
    return {complete:web.length>0 && [web,image,recent,queries].every(r=>r.length<LIMIT)};
  };

  const analytics = async () => {
    const report = await ga4Client(prop,creds);
    const dateRanges = [{startDate:LAUNCH,endDate:"today"}];
    const [land,cart] = await Promise.all([
      report({dateRanges,dimensions:[{name:"landingPage"},{name:"sessionSource"},{name:"sessionDefaultChannelGroup"}],
        metrics:[{name:"sessions"},{name:"ecommercePurchases"}],limit:GA_LIMIT}),
      report({dateRanges,dimensions:[{name:"itemId"}],metrics:[{name:"itemsAddedToCart"}],limit:GA_LIMIT}),
    ]) as GaReportShape[];
    for (const r of land.rows ?? []) {
      const match = seoProductPath(r.dimensionValues?.[0]?.value ?? "");
      if (!match || !result[match.id]) continue;
      const p = result[match.id]; const sessions = Number(r.metricValues?.[0]?.value ?? 0);
      p.sessions += sessions; p.landingPurchases += Number(r.metricValues?.[1]?.value ?? 0);
      if (isAiSource([r.dimensionValues?.[1]?.value,r.dimensionValues?.[2]?.value].join(" "))) p.aiSessions += sessions;
    }
    for (const r of cart.rows ?? []) {
      const id = r.dimensionValues?.[0]?.value ?? "";
      if (result[id]) result[id].cartAdds += Number(r.metricValues?.[0]?.value ?? 0);
    }
    return {complete:!!land.rows?.length && reportIsComplete(land,GA_LIMIT) && reportIsComplete(cart,GA_LIMIT)};
  };
  const [s,g,a] = await Promise.all([sales(),search(),analytics()]);
  return {version:1, generatedAt, searchWindow:{start:LAUNCH,end,recentStart},
    complete:s.complete && g.complete && a.complete, coverage:{sales:s, search:g, analytics:a},products:result};
}

// Existing admin authentication only. No public endpoint, no checkout mutation,
// no personal information, and no returned service-account or Stripe credentials.
let memo: {at:number;p:ReturnType<typeof readEvidence>} | undefined;
export async function GET(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!process.env.ADMIN_PASSWORD || !token || !isValidToken(token)) return reply({error:"Unauthorized"},401);
  try {
    if (!memo || Date.now()-memo.at > 60_000) {
      const p = readEvidence();
      memo = {at:Date.now(),p};
      p.catch(()=>{ if (memo?.p===p) memo=undefined; });
    }
    return reply(await memo.p);
  } catch { return reply({complete:false,error:"Evidence unavailable; SEO rewrite must be skipped."},502); }
}
