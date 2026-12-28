import test from "node:test";
import assert from "node:assert/strict";
import {createJiti} from "jiti";
const {seoProductPath,paidProductId,reportIsComplete,isAiSource}=createJiti(import.meta.url)("../lib/seo-refresh-evidence.ts");
test("all local variants normalize to the same protected product",()=>{
  for(const url of ["/shop/chain","/shop/chain/variant?variant=Gold","https://www.bodystrands.com/de/shop/chain/variant?variant=Gold","/nl/shop/chain/"]) assert.equal(seoProductPath(url).id,"chain");
  assert.equal(seoProductPath("/de/shop/chain").english,false);
  assert.equal(seoProductPath("https://unrelated.example/shop/chain"),null);
  assert.equal(seoProductPath("/shop?category=Back"),null);
});
test("paid evidence uses stable product ID; ambiguous and unknown historical products are not guessed",()=>{
  const cat=[{id:"a",name:"Chain"},{id:"b",name:"Chain — Plus"},{id:"c",name:"Duplicate"},{id:"d",name:"Duplicate"}];
  assert.equal(paidProductId(cat,"a","renamed"),"a");
  assert.equal(paidProductId(cat,"unknown","Chain"),null);
  assert.equal(paidProductId(cat,undefined,"Chain — Plus — Gold Tone (Set price −10%)"),"b");
  assert.equal(paidProductId(cat,undefined,"Duplicate"),null);
  assert.equal(paidProductId(cat,undefined,"not a product"),null);
});
test("partial and thresholded reports fail closed",()=>{
  assert.equal(reportIsComplete({rows:[{}],rowCount:2},100),false);
  assert.equal(reportIsComplete({rows:[{}],metadata:{subjectToThresholding:true}},100),false);
  assert.equal(reportIsComplete({rows:[{}],metadata:{dataLossFromOtherRow:true}},100),false);
  assert.equal(reportIsComplete({rows:[{}],metadata:{samplingMetadatas:[{}]}},100),false);
  assert.equal(reportIsComplete({rows:[{}],rowCount:1},100),true);
  assert.ok(isAiSource("chatgpt.com AI Assistant"));
  assert.ok(!isAiSource("google organic"));
});
