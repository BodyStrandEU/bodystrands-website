import test from "node:test";
import assert from "node:assert/strict";
import {decideProduct,evidenceProblem,fingerprint,validateProposal} from "../scripts/seo-refresh-guard.mjs";
const now=Date.parse("2026-12-28T18:00:00Z"), product={id:"a",name:"Ring",dateAdded:"2026-06-10",description:"Ring",active:true};
const metrics={paidUnits:0,searchClicks:0,imageClicks:0,recentImpressions:100,topRankImpressions:0,sessions:0,aiSessions:0,landingPurchases:0,cartAdds:0,queries:[{q:"stainless ring",clicks:0,impressions:70,position:6}]};
const decide=(p={})=>decideProduct({product,phrase:"Ring",lastChanged:"2026-10-01",historyKnown:true,metrics,now,...p});
test("a mature low-CTR listing qualifies only on adequate real evidence",()=>assert.equal(decide().state,"eligible"));
test("every winner signal independently protects indefinitely",()=>{
  for(const k of ["paidUnits","searchClicks","imageClicks","topRankImpressions","aiSessions","landingPurchases","cartAdds"])assert.equal(decide({metrics:{...metrics,[k]:1}}).state,"protected",k);
  assert.equal(decide({metrics:{...metrics,sessions:10}}).state,"protected");
});
test("new listings, recent base edits, recent overrides and missing history are protected",()=>{
  assert.equal(decide({product:{...product,dateAdded:"2026-11-25"}}).state,"protected");
  assert.equal(decide({lastChanged:"2026-11-01"}).state,"protected");
  assert.equal(decide({override:{title:"x",updated:"2026-12-05"}}).state,"protected");
  assert.equal(decide({historyKnown:false}).state,"protected");
});
test("low impressions become research-only after 90 days, never auto rewrite",()=>{
  assert.equal(decide({lastChanged:"2026-09-01",metrics:{...metrics,recentImpressions:0}}).state,"research");
  assert.equal(decide({lastChanged:"2026-10-15",metrics:{...metrics,recentImpressions:10}}).state,"hold");
  assert.equal(decide({metrics:{...metrics,queries:[{...metrics.queries[0],position:12}]}}).state,"hold");
});
test("fingerprint tracks metadata text but not sales or photos",()=>{
  assert.equal(fingerprint({...product,images:["a"],price:20},"x",null),fingerprint({...product,images:["b"],price:30},"x",null));
  assert.notEqual(fingerprint(product,"x",null),fingerprint({...product,altText:"different"},"x",null));
});
test("evidence must be fresh, complete and cover current active catalog",()=>{
  const e={version:1,generatedAt:"2026-12-28T15:00:00Z",complete:true,coverage:{sales:{complete:true,paidOrders:4,unresolved:0},search:{complete:true},analytics:{complete:true}},searchWindow:{start:"2026-06-01",end:"2026-12-25",recentStart:"2026-11-25"},products:{a:metrics}};
  assert.equal(evidenceProblem(e,["a"],now),null);
  assert.ok(evidenceProblem({...e,complete:false},["a"],now));
  assert.ok(evidenceProblem({...e,generatedAt:"2026-12-20"},["a"],now));
  assert.ok(evidenceProblem(e,["a","b"],now));
});
test("only current eligible fingerprint, unique title and constrained metadata can be applied",()=>{
  const c=decide(),proposal={id:"a",fingerprint:c.fingerprint,title:"Stainless Ring for Everyday Wear | Bodystrands",description:"A simple stainless steel ring for everyday wear, easy to pair with casual outfits and other jewellery. Discover the details and fit."};
  assert.doesNotThrow(()=>validateProposal(proposal,c,new Set()));
  assert.throws(()=>validateProposal({...proposal,fingerprint:"wrong"},c,new Set()));
  assert.throws(()=>validateProposal(proposal,{...c,state:"protected"},new Set()));
  assert.throws(()=>validateProposal(proposal,c,new Set([proposal.title.toLowerCase()])));
});
