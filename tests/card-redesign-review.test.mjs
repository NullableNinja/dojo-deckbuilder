import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReview } from "../scripts/card-redesign-review.mjs";
const read = p => JSON.parse(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const base=read("content/cards.json"), proposal=read("content/redesign/proposal.json");
const review=buildReview(base,proposal);
test("complete unique catalog and source continuity",()=>{
  assert.equal(review.rows.length,base.cards.length+proposal.additions.length);
  assert.equal(new Set(review.rows.map(r=>r.catalogId)).size,review.rows.length);
  assert.equal(review.rows.filter(r=>r.beforeKind==="canonical").length,base.cards.length);
  assert.equal(review.rows.filter(r=>r.beforeKind==="experimental draft").length,49);
  assert.equal(review.rows.filter(r=>r.state==="New"&&!r.before).length,10);
  for(const r of review.rows){assert.ok(r.after.name&&r.after.rulesText&&r.after.flavorText,r.catalogId);assert.doesNotMatch(r.after.rulesText,/\bred tape\b|\bdog.eared\b|\bshort circuit\b/i);}
});
test("explicit condition or null, and independent 100-Momentum combos",()=>{
 for(const r of review.rows){const c=r.after;const eq=["Weapon","Defense Equipment","Gear"].includes(c.subtype);assert.equal(Boolean(c.durability),eq,c.catalogId);if(eq&&c.durability.quality!=="Disposable"){assert.equal(c.durability.initialCondition,100);assert.ok(c.durability.wearPerUse>0);}if(c.subtype==="Learned Combo"){assert.equal(c.momentumCost,100);assert.equal(c.comboSlot,"independent");}}
});
test("checked-in review data matches the authoring source",()=>{
 assert.deepEqual(read("public/redesign/data/manifest.json"),review.manifest);
 for(const [file,rows] of Object.entries(review.files))assert.deepEqual(read("public/redesign/data/"+file),rows);
 assert.deepEqual(read("public/redesign/data/proposed-cards.json").cards,review.afterCards);
});

test("retired status IDs are absent from proposed effect descriptors",()=>{
 for(const r of review.rows){const text=JSON.stringify(r.proposedEffects??[]);assert.doesNotMatch(text,/"redtape"|"shortcircuit"/i,r.catalogId);}
 assert.ok(!proposal.statusEffects.some(x=>x.id==="redtape"));
});
