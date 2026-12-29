#!/usr/bin/env node
// No network, no API key. Validate a reviewed draft against the current catalog
// and append it to an external output file without rewriting historical posts.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DAY = 86400000;
const cats = new Set(["Style Guide","Gift Guide","Care & Quality","Personalized Jewelry","Inspiration","Plus Size"]);
const staticPaths = new Set(["/shop","/gifts","/plus-size","/men","/christmas","/personalized","/bridal","/size-guide","/faq","/care","/shipping","/return-policy","/about"]);
const fail = (why) => { throw new Error(why); };
const nonempty = (v) => typeof v === "string" && v.trim().length > 0;
const norm = (v) => String(v ?? "").normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}]+/gu," ").replace(/\s+/g," ").trim();
const dateString = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
export function cadence(posts, today) {
  if (!dateString(today) || posts.some(p=>!dateString(p.date))) fail("Invalid journal date");
  const latest = posts.map(p=>p.date).sort().at(-1);
  const next = latest ? new Date(Date.parse(latest) + 7 * DAY).toISOString().slice(0,10) : today;
  return { latest: latest ?? null, next, eligible: today >= next };
}
export function prepareJournal({posts,products,redirects,draft,today}) {
  const c = cadence(posts,today);
  if (!c.eligible) fail("7-day publication interval: next eligible UTC date " + c.next);
  if (draft.date !== today) fail("Draft date must be current UTC date");
  if (!nonempty(draft.slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug)) fail("Invalid slug");
  const postPaths = new Set(posts.map(p=>"/blog/"+p.slug));
  const redirectsPaths = new Set(redirects.map(r=>r.source));
  if (postPaths.has("/blog/"+draft.slug) || redirectsPaths.has("/blog/"+draft.slug)) fail("Slug already exists or is redirected");
  if (!nonempty(draft.title) || (draft.title+" | Bodystrands").length>65 || /[<>]/.test(draft.title)) fail("Invalid title or metadata length");
  if (!nonempty(draft.topic) || posts.some(p=>norm(p.topic)===norm(draft.topic) || norm(p.title)===norm(draft.title))) fail("Duplicate/empty topic or title");
  if (!nonempty(draft.excerpt) || draft.excerpt.length>160 || /[<>]/.test(draft.excerpt)) fail("Invalid meta description");
  if (!cats.has(draft.category)) fail("Invalid category");
  const active = new Map(products.filter(p=>p.active!==false).map(p=>[p.id,p]));
  const categories = new Set([...active.values()].map(p=>p.category));
  const ids = draft.featuredProductIds;
  if (!Array.isArray(ids) || ids.length<1 || ids.length>4 || new Set(ids).size!==ids.length || ids.some(id=>!active.has(id))) fail("Choose 1–4 distinct active featured products");
  const linked = new Set();
  const validateLink = (href) => {
    if (href.startsWith("/shop/")) {
      const id=href.slice(6);
      if (!active.has(id)) fail("Link points to missing/inactive product: "+href);
      linked.add(id);
      return;
    }
    if (href.startsWith("/shop?category=")) {
      const u=new URL(href,"https://www.bodystrands.com");
      if ([...u.searchParams.keys()].length!==1 || !categories.has(u.searchParams.get("category"))) fail("Unknown linked category");
      return;
    }
    if (staticPaths.has(href) || postPaths.has(href)) return;
    // Research source links can appear in the report; no arbitrary HTML or
    // external embeds in the article. Keep published anchors site-internal.
    fail("Unsupported or broken article link: "+href);
  };
  const cleanText = (text, links=true) => {
    if (!nonempty(text)) fail("Empty article text");
    const plain = text.replace(/<a href="([^"<>\s]+)">([^<>]+)<\/a>/g,(all,href,label)=>{
      if (!links) fail("Links not allowed in this field");
      validateLink(href); return label;
    });
    if (/[<>]/.test(plain)) fail("Only safe internal anchor markup allowed");
    return plain;
  };
  const lines=[];
  if (!Array.isArray(draft.content) || draft.content.length<4) fail("Too few content blocks");
  let headings=0;
  for (const b of draft.content) {
    if (b.type==="paragraph") lines.push(cleanText(b.text));
    else if (b.type==="heading") {headings++;lines.push(cleanText(b.text,false));}
    else if (b.type==="list" && Array.isArray(b.items) && b.items.length>1) {
      if(b.text!==undefined) lines.push(cleanText(b.text));
      for(const item of b.items) lines.push(cleanText(item));
    } else fail("Invalid content block");
  }
  if (headings<2) fail("Use at least two meaningful sections");
  const words=lines.join(" ").trim().split(/\s+/).length;
  if (words<350) fail("Article too short for this journal workflow; add genuinely useful depth, not filler");
  if (ids.some(id=>!linked.has(id))) fail("Each featured product must have an explicit relevant link in the article");
  if (!Array.isArray(draft.faq) || draft.faq.length<2 || draft.faq.length>6) fail("Include 2–6 useful FAQs");
  for(const f of draft.faq){cleanText(f.question,false); cleanText(f.answer,false);}
  if (!Array.isArray(draft.tags) || draft.tags.length<2 || draft.tags.length>8 || draft.tags.some(t=>!nonempty(t)||/[<>]/.test(t)) || new Set(draft.tags.map(norm)).size!==draft.tags.length) fail("Invalid/duplicate tags");
  const featuredProducts=ids.map(id=>{
    const p=active.get(id);
    const image=[...(p.images??[]),...(p.gallery??[])].find(x=>typeof x==="string"&&x.startsWith("/images/"));
    if (!image || !Number.isFinite(p.price)) fail("Featured product missing local photo/price: "+id);
    return {id,name:p.name,price:"€"+p.price,image,url:"/shop/"+id};
  });
  const result={slug:draft.slug,title:draft.title,excerpt:draft.excerpt,content:draft.content,faq:draft.faq,date:today,category:draft.category,topic:draft.topic,source:"research",researchModel:"dot",tags:draft.tags,readTime: Math.max(3,Math.ceil(words/200))+" min read",featuredProducts};
  return [result,...posts];
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const read = path=>JSON.parse(readFileSync(path,"utf8"));
  try {
    const posts=read(resolve(ROOT,"data/blog-posts.json"));
    const today=new Date().toISOString().slice(0,10);
    if(process.argv[2]==="--check") console.log(JSON.stringify({posts:posts.length,...cadence(posts,today)},null,2));
    else{
      const [input,output]=process.argv.slice(2);
      if(!input||!output) fail("Usage: node scripts/prepare-journal-post.mjs <draft.json> <new-output.json> or --check");
      const next=prepareJournal({posts,products:read(resolve(ROOT,"data/products.json")),redirects:read(resolve(ROOT,"data/blog-redirects.json")),draft:read(resolve(input)),today});
      writeFileSync(resolve(output),JSON.stringify(next,null,2),{flag:"wx"});
      console.log("Validated and prepared: "+next[0].slug+"; all "+posts.length+" previous posts retained. Review output before commit.");
    }
  }catch(e){console.error(e.message);process.exitCode=1;}
}
