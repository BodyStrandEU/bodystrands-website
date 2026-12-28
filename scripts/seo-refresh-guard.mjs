// No paid model, credentials, writes or network calls in this decision layer.
// Feed it a fresh admin-only evidence report and real Git metadata-edit history.
import { createHash } from "node:crypto";
export const MIN_AGE_DAYS = 60;
export const REVIEW_AGE_DAYS = 90;
export const MIN_IMPRESSIONS = 100;
export const MAX_BATCH = 3;
const DAY = 86_400_000;
const SEO_FIELDS = ["name","description","fullDescription","altText","category","material","specs","faq","variants","variantGroups","plusSize","christmas","audience","personalized","active"];
export function productSeoSource(p) {
  if (!p) return null;
  return Object.fromEntries(SEO_FIELDS.map(k=>[k,p[k]??null]));
}
export const fingerprint = (product, phrase, override) => createHash("sha256").update(JSON.stringify({
  product: productSeoSource(product), phrase: phrase??null,
  override: override ? {title:override.title??null,description:override.description??null} : null,
})).digest("hex");
const number = (v) => typeof v==="number" && Number.isFinite(v) && v>=0;
const validDate = (v) => typeof v==="string" && Number.isFinite(Date.parse(v));
const fields=["paidUnits","searchClicks","imageClicks","recentImpressions","topRankImpressions","sessions","aiSessions","landingPurchases","cartAdds"];
export function evidenceProblem(e, activeIds, now=Date.now()) {
  if (!e || e.version!==1 || e.complete!==true || !e.coverage?.sales?.complete ||
      !e.coverage?.search?.complete || !e.coverage?.analytics?.complete ||
      !number(e.coverage.sales.paidOrders) || e.coverage.sales.paidOrders===0 || e.coverage.sales.unresolved!==0) return "Incomplete data (paid orders/search/analytics)";
  if (!validDate(e.generatedAt) || Date.parse(e.generatedAt)>now || now-Date.parse(e.generatedAt)>DAY) return "Evidence older than 24 hours";
  const ids=Object.keys(e.products??{}).sort();
  if (JSON.stringify(ids)!==JSON.stringify([...activeIds].sort())) return "Catalog changed since evidence was collected";
  if (!validDate(e.searchWindow?.start) || e.searchWindow.start>"2026-06-01" ||
      !validDate(e.searchWindow?.end) || now-Date.parse(e.searchWindow.end)>5*DAY ||
      !validDate(e.searchWindow?.recentStart) || Date.parse(e.searchWindow.end)-Date.parse(e.searchWindow.recentStart)<29*DAY) return "Search history window incomplete";
  for (const id of ids) {
    const p=e.products[id];
    if(!fields.every(k=>number(p?.[k])) || !Array.isArray(p.queries) ||
      p.queries.some(q=>typeof q.q!=="string" || !number(q.impressions) || !number(q.clicks) || !number(q.position))) return "Invalid or missing product evidence";
  }
  return null;
}
export function decideProduct({product, phrase, override, lastChanged, historyKnown, metrics, now=Date.now()}) {
  const f=fingerprint(product,phrase,override);
  const output=(state,reason,more={})=>({id:product.id,name:product.name,state,reason,fingerprint:f,...more});
  if(product.active===false) return output("protected","Inactive");
  if(!metrics || !fields.every(k=>number(metrics[k]))) return output("protected","Missing data");
  if(metrics.paidUnits>0||metrics.landingPurchases>0) return output("protected","Confirmed purchase");
  if(metrics.searchClicks>0||metrics.imageClicks>0) return output("protected","Google search clicks");
  if(metrics.topRankImpressions>0) return output("protected","Top-two Google ranking");
  if(metrics.aiSessions>0) return output("protected","AI referral");
  if(metrics.cartAdds>0) return output("protected","Added to cart");
  if(metrics.sessions>=10) return output("protected","Meaningful website sessions");
  if(!historyKnown||!validDate(lastChanged)||!validDate(product.dateAdded)) return output("protected","Edit/publication age unknown");
  const dates=[Date.parse(product.dateAdded),Date.parse(lastChanged)];
  if(override?.updated) {
    if(!validDate(override.updated))return output("protected","Override age unknown");
    dates.push(Date.parse(override.updated));
  }
  const latest=Math.max(...dates), days=Math.floor((now-latest)/DAY);
  if(days<MIN_AGE_DAYS)return output("protected","Published or SEO edited within 60 days",{days});
  const queries=metrics.queries.filter(q=>q.clicks===0&&q.impressions>=15&&q.position>=3&&q.position<=10);
  if(metrics.recentImpressions<MIN_IMPRESSIONS||!queries.length) return output(days>=REVIEW_AGE_DAYS?"research":"hold","Insufficient search evidence for automatic rewrite",{days,recentImpressions:metrics.recentImpressions});
  return output("eligible","Mature, no traction, relevant search opportunity",{days,recentImpressions:metrics.recentImpressions,queries});
}
const BANNED=/elevat|effortless|timeless|stunning|curated|must-have|etsy|316l|solid gold|link in bio/i;
export function validateProposal(proposal, candidate, knownTitles) {
  if(!proposal||proposal.id!==candidate.id||proposal.fingerprint!==candidate.fingerprint||candidate.state!=="eligible") throw new Error("Ineligible or changed product: "+proposal?.id);
  const {title,description}=proposal;
  if(typeof title!=="string"||typeof description!=="string"||title.trim()!==title||description.trim()!==description||
    !title.endsWith(" | Bodystrands")||title.length>65||description.length<110||description.length>158||BANNED.test(title+" "+description))throw new Error("Invalid metadata for "+proposal.id);
  if(knownTitles.has(title.toLowerCase()))throw new Error("Duplicate/unchanged title for "+proposal.id);
  if(/[<>]/.test(title+description))throw new Error("HTML not allowed in metadata");
  knownTitles.add(title.toLowerCase());
}
