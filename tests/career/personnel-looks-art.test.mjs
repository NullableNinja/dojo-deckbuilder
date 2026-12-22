// The Personnel Track's looks are token-drawn only (owner, Dec 18, 2026: "every skin is 30+ new sprites … I don't
// have the money to BUILD the skins"): titles, stamps and nameplates drawn from the theme's tokens, never a sprite or
// a request for art. Each look is named, so the Personnel File can show it; a stamp shows beside the rank.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackLevels } from "../../app/forge/workshop.ts";

const TOKEN_SLOTS = new Set(["title", "file", "nameplate"]);

test("every look is token-drawn and named: no skin, no pose, no request for art", () => {
  const looks = trackLevels().filter((level) => level.cosmetic);
  assert.ok(looks.length > 0, "the track still has looks");
  for (const level of looks) {
    assert.ok(TOKEN_SLOTS.has(level.cosmetic.slot), `${level.id}: a ${level.cosmetic.slot} would need art`);
    assert.equal(level.cosmetic.artRequest, undefined, `${level.id} asks for no art`);
    assert.ok(level.cosmetic.label, `${level.id}'s look is named`);
  }
});

test("the Personnel File shows each earned stamp beside the rank, and promises no art", () => {
  const panel = readFileSync(new URL("../../app/career/fighter-track-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /trackCosmetics\(level\)\.filter\(\(look\) => look\.stamp\)\.map\(\(look\) => <BrassStamp key=\{look\.id\}/);
  assert.doesNotMatch(panel, /Art on order/);
});
