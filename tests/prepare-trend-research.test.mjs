import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareTrendResearch, RESEARCH_MODEL } from "../scripts/prepare-trend-research.mjs";

const base = {
  products: [{id:"belt",category:"Belly Chains",images:["/a.webp"]},
    {id:"hidden",category:"Belly Chains",images:["/b.webp"],active:false}],
  posts:[{title:"Already published",topic:"Published topic"}],
  queue:[{query:"Old search",source:"calendar"}],
  signals:[{date:"2026-12-28",researchModel:"claude-opus-5",trends:[],gaps:[],blogIdeas:[]}],
};
const entry = {query:"How to style a belly chain",keywords:["belly chain outfit"],productIds:["belt"],
  category:"Style Guide",months:[1,2],productCategories:["Belly Chains"],why:"Example primary report https://example.com/report"};
const trend = {name:"Belly chains",what:"A jewelry styling trend.",searches:["belly chains"],evidence:"Primary report reports increased interest.",
  sources:[{name:"Example",url:"https://example.com/report"}],missing:[],momentum:"rising",fit:"we sell it",productIds:["belt"],idea:"Show existing chain."};
function report(overrides={}) { return {date:"2027-01-04",entries:[entry],trends:[trend],gaps:[],...overrides}; }

test("preserves historical catalog outputs and writes compatible additions without mutation", () => {
  const snapshot = JSON.stringify(base);
  const x = prepareTrendResearch(base,report());
  assert.equal(x.queue.length,2);
  assert.deepEqual(x.queue[1],base.queue[0]);
  assert.deepEqual(x.signals[1],base.signals[0]);
  assert.equal(x.queue[0].source,"research");
  assert.equal(x.queue[0].researchModel,RESEARCH_MODEL);
  assert.equal(x.signals[0].blogIdeas[0].query,entry.query.toLowerCase());
  assert.equal(x.digest.blogIdeas,1);
  assert.equal(JSON.stringify(base),snapshot);
});

test("idempotent for same date and skips existing posts/queued search topics", () => {
  const x = prepareTrendResearch(base,report({entries:[{...entry,query:"OLD SEARCH"}, {...entry,query:"Already published"},entry]}));
  assert.equal(x.added.length,1);
  const y = prepareTrendResearch({...base,queue:x.queue,signals:x.signals},report());
  assert.equal(y.duplicate,true);
  assert.deepEqual(y.queue,x.queue);
  assert.deepEqual(y.signals,x.signals);
});

test("rejects invented catalog matches and unsupported trends", () => {
  assert.throws(()=>prepareTrendResearch(base,report({entries:[{...entry,productIds:["hidden"]}]})),/active catalog/);
  assert.throws(()=>prepareTrendResearch(base,report({entries:[{...entry,why:"No source"}]})),/verified HTTPS/);
  assert.throws(()=>prepareTrendResearch(base,report({trends:[{...trend,sources:[]}]})),/named verified/);
  assert.throws(()=>prepareTrendResearch(base,report({trends:[{...trend,fit:"gap"}]})),/must not have matching/);
  assert.throws(()=>prepareTrendResearch(base,report({entries:[{...entry,months:[13]}]})),/relevance months/);
});

test("genuine unmatched opportunity stays a gap; zero findings are allowed", () => {
  const x = prepareTrendResearch(base,report({entries:[],trends:[{...trend,fit:"gap",missing:["actual new motif"],productIds:[]}]}));
  assert.equal(x.queue.length,base.queue.length);
  assert.equal(x.digest.gaps,1);
  assert.deepEqual(x.signals[0].trends[0].productIds,[]);
  const y = prepareTrendResearch(base,report({entries:[],trends:[],gaps:[]}));
  assert.equal(y.digest.trends,0); assert.equal(y.digest.blogIdeas,0);
});

test("paid scheduled research is disabled and explicit manual approval is required", () => {
  const yaml = readFileSync(new URL("../.github/workflows/blog-research.yml",import.meta.url),"utf8");
  const script = readFileSync(new URL("../scripts/research-blog-keywords.mjs",import.meta.url),"utf8");
  assert.doesNotMatch(yaml,/^\s*schedule:/m);
  assert.match(yaml,/confirm_paid_fallback:/);
  assert.match(yaml,/default: false/);
  assert.match(yaml,/if: \$\{\{ inputs\.confirm_paid_fallback == true \}\}/);
  assert.match(script,/process\.env\.CONFIRM_PAID_RESEARCH !== "true"/);
  assert.ok(script.indexOf("process.env.CONFIRM_PAID_RESEARCH") < script.indexOf("new Anthropic"));
});
