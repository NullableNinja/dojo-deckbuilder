// A sprite folder named differently from its card's slug belongs to that card's fighter, for the loader
// (app/mat/fighter-sprites.ts) and the art counts (scripts/measure/art-counts.mjs) alike.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { presentationSlug, spriteFolderOwner } from "../../app/mat/slug.ts";

test("Coupon Carl's sprites folder belongs to his card's slug; every other folder is its own", () => {
  const owner = spriteFolderOwner("coupon-carl");
  assert.equal(owner, presentationSlug("Coupon Carl, Black Belt in Fine Print"));
  assert.ok(existsSync(new URL(`../../app/assets/fighters/${owner}/portrait.webp`, import.meta.url)), "the owner's folder holds the portrait");
  assert.equal(spriteFolderOwner("auntie-parry"), "auntie-parry");
});
