#!/usr/bin/env node
// REPLACES the old Anthropic rewrite script. No paid API calls, no --force.
// Default is read-only eligibility. Writing requires a separately researched
// proposal, fresh aggregate evidence, a full Git history, and an explicit output file.
// Only English product meta overrides are changed; product names, URLs, photos,
// localized content, blog and category SEO are untouched. See docs/seo-refresh.md.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decideProduct, evidenceProblem, productSeoSource, validateProposal, MAX_BATCH, REVIEW_AGE_DAYS } from "./seo-refresh-guard.mjs";

const args=process.argv.slice(2);
const value=(name, fallback)=>{ const i=args.indexOf(name); if(i<0)return fallback;if(!args[i+1]||args[i+1].startsWith("--"))throw Error("Missing value for "+name);return args[i+1]; };
if(args.includes("--force"))throw Error("Force rewrites are disabled; winner safeguards cannot be bypassed.");
const repo=resolve(value("--repo",process.cwd())), ref=value("--ref","HEAD");
const git=(...a)=>execFileSync("git",a,{cwd:repo,env:{...process.env,GIT_NO_LAZY_FETCH:"1"},encoding:"utf8",maxBuffer:25_000_000,stdio:["ignore","pipe","pipe"]}).trim();
const now=Date.now();
const cutoff=Math.floor((now-(REVIEW_AGE_DAYS+2)*86400000)/1000);
const sha=git("rev-parse",ref);
// On a partial clone, do not let Git lazily fetch giant historical image packs.
const allowHistoryFetch=args.includes("--fetch-history");
if(allowHistoryFetch && !/^https:\/\/github\.com\/BodyStrandEU\/bodystrands-website(?:\.git)?$/.test(git("remote","get-url","origin")))throw Error("History fetch is limited to Bodystrands origin.");
function read(rev,path) {
  const entry=git("ls-tree",rev,"--",path);
  const match=entry.match(/^\d+ blob ([0-9a-f]{40})\t/);
  if(!match)throw Error("Missing historical tree entry: "+path+" at "+rev);
  const blob=match[1]; let body;
  try { body=execFileSync("git",["cat-file","blob",blob],{cwd:repo,env:{...process.env,GIT_NO_LAZY_FETCH:"1"},maxBuffer:25_000_000,stdio:["ignore","pipe","pipe"]}); }
  catch {
    if(!allowHistoryFetch)throw Error("Historical JSON blob missing. Use a full repository or --fetch-history on the isolated Bodystrands clone.");
    const r=JSON.parse(execFileSync("gh",["api","repos/BodyStrandEU/bodystrands-website/git/blobs/"+blob],{cwd:repo,encoding:"utf8",maxBuffer:25_000_000,stdio:["ignore","pipe","pipe"]}));
    if(r.sha!==blob||r.encoding!=="base64")throw Error("Unexpected history response");
    body=Buffer.from(r.content,"base64");
  }
  const actual=createHash("sha1").update("blob "+body.length+"\0").update(body).digest("hex");
  if(actual!==blob)throw Error("Historical data blob does not match Git tree");
  return JSON.parse(body.toString("utf8"));
}
const productPath="data/products.json", phrasePath="data/product-title-phrases.json", overridePath="data/seo-overrides.json";
const products=read(sha,productPath), phrases=read(sha,phrasePath), overrides=read(sha,overridePath);
const active=products.filter(p=>p.active!==false);
const evidencePath=value("--evidence");
if(!evidencePath)throw Error("Fresh private SEO evidence is required; no changes made.");
const evidence=JSON.parse(readFileSync(resolve(evidencePath),"utf8"));
const problem=evidenceProblem(evidence,active.map(p=>p.id),now);
if(problem)throw Error(problem+"; no changes made.");
if(git("rev-parse","--is-shallow-repository")!=="false")throw Error("Full Git history required; no changes made.");
const changed=new Map(active.map(p=>[p.id,cutoff*1000]));
// Compare actual product text/metadata values rather than file timestamps.
// Photo uploads, stock or sale-price changes therefore don't reset all listings.
const configs=[
 [productPath, (data)=>Object.fromEntries(data.map(p=>[p.id,productSeoSource(p)]))],
 [phrasePath, (data)=>data],
 [overridePath, (data)=>Object.fromEntries(Object.entries(data).filter(([k])=>/^\/shop\/[^/]+$/.test(k)).map(([k,v])=>[k.slice(6),{title:v.title??null,description:v.description??null}]))],
];
for(const [path,normalize] of configs) {
  const old=git("log","--first-parent","-1","--format=%H","--before="+new Date(cutoff*1000).toISOString(),sha,"--",path);
  if(!old && path===productPath)throw Error("Cannot establish original catalog history; no changes made.");
  // The phrase/override dictionaries were introduced after the shop launched.
  // If full Git history proves no prior revision existed, their baseline is empty.
  let past=old ? normalize(read(old,path)) : {};
  const revisions=git("log","--first-parent","--full-history","--reverse","--format=%ct%x09%H","--since-as-filter="+new Date(cutoff*1000).toISOString(),sha,"--",path).split("\n").filter(Boolean);
  for(const line of revisions) {
    const [time,commit]=line.split("\t");
    const next=normalize(read(commit,path));
    for(const p of active) {
      if(JSON.stringify(past[p.id]??null)!==JSON.stringify(next[p.id]??null)) changed.set(p.id,Math.max(changed.get(p.id),Number(time)*1000));
    }
    past=next;
  }
  const current=normalize(read(sha,path));
  if(JSON.stringify(past)!==JSON.stringify(current))throw Error("Git history did not resolve current "+path+"; no changes made.");
}
const decisions=active.map(product=>decideProduct({product,phrase:phrases[product.id],override:overrides["/shop/"+product.id],
  lastChanged:new Date(changed.get(product.id)).toISOString(),historyKnown:true,metrics:evidence.products[product.id],now}));
const counts={};for(const d of decisions)counts[d.state]=(counts[d.state]??0)+1;
const eligible=decisions.filter(x=>x.state==="eligible").sort((a,b)=>b.recentImpressions-a.recentImpressions);
const planPath=value("--apply"), out=value("--out");
if(!planPath) {
  console.log(JSON.stringify({ref:sha,generatedAt:evidence.generatedAt,counts,eligible,manualResearch:decisions.filter(x=>x.state==="research"),protected:decisions.filter(x=>x.state==="protected")},null,2));
  process.exit(0);
}
if(!out)throw Error("--apply requires an explicit output file. No changes made.");
const plan=JSON.parse(readFileSync(resolve(planPath),"utf8"));
if(plan.ref!==sha||!Array.isArray(plan.proposals)||plan.proposals.length===0||plan.proposals.length>MAX_BATCH)throw Error("Plan must match the exact current commit and contain 1–3 eligible proposals.");
const titleFor=(p)=>overrides["/shop/"+p.id]?.title??(p.name+" | "+(phrases[p.id]??(p.christmas?"Christmas "+p.category:p.plusSize?"Plus Size "+p.category:p.category))+" | Bodystrands");
const titles=new Set(products.map(p=>titleFor(p).toLowerCase()));
for(const [key,v] of Object.entries(overrides))if(v.title)titles.add(v.title.toLowerCase());
const next={...overrides};const seen=new Set();
for(const p of plan.proposals) {
  if(seen.has(p.id))throw Error("Duplicate proposal");seen.add(p.id);
  const candidate=eligible.find(x=>x.id===p.id);
  if(!candidate)throw Error("Not currently eligible: "+p.id);
  validateProposal(p,candidate,titles);
  const key="/shop/"+p.id, old=overrides[key], source=products.find(x=>x.id===p.id);
  next[key]={title:p.title,description:p.description,
    was:{title:titleFor(source),description:old?.description??source.altText??source.description},
    previousOverride:old??null,searches:candidate.queries.map(q=>q.q),impressions:candidate.recentImpressions,
    updated:new Date(now).toISOString().slice(0,10)};
}
// Never write a working tree catalog by default. Exclusive create prevents accidental overwrites.
writeFileSync(resolve(out),JSON.stringify(next,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({ref:sha,changed:plan.proposals.map(p=>"/shop/"+p.id),out}));
