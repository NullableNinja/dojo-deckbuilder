// "Every play lands" (docs/briefs/x-factor-case-study.md, proposal 6; it absorbs M4's feel): a landed strike slaps
// (a take per zone), ticks once under the thumb (never while Auto plays), and shows an HP number sized by the hit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hitScale } from "../../app/mat/hit-size.ts";
import { landsOn, IMPACT_TICK_MS } from "../../app/mat/foley-cues.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the HP number grows 5% a point, gains and losses alike, capped at 12 points", () => {
  assert.equal(hitScale(-1), 1.05);
  assert.equal(hitScale(-10), 1.5);
  assert.equal(hitScale(3), hitScale(-3));
  assert.equal(hitScale(-12), hitScale(-30), "capped");
  assert.ok(hitScale(-8) > hitScale(-2));
});

test("a landed strike ticks once for the player who threw or took it, and never while Auto plays their seat", () => {
  const strike = [{ type: "attack", attacker: 0, defender: 1, damage: 3 }];
  assert.equal(IMPACT_TICK_MS, 10);
  assert.equal(landsOn(strike, 0), true);
  assert.equal(landsOn(strike, 0, { auto: true }), false);
  assert.equal(landsOn([{ type: "attack", attacker: 1, defender: 2, damage: 3 }], 0), false);
  assert.match(read("app/mat/match-table.tsx"), /landsOn\(fresh, HUMAN, \{ auto: autoOn \}\)/, "the mat passes whether Auto plays");
});

test("the number's size is capped by the fighter's height on a short phone, and a heavy hit on the desk keeps its old floor", () => {
  assert.match(read("app/mat/phone-mat.css"), /\.hit-fx__number \{ font-size: min\(calc\(22px \* var\(--hit-scale, 1\)\), 10px \+ 13cqh\); \}/);
  assert.match(read("app/mat/hit-feedback.css"), /\.hit-fx__number\.is-heavy \{ font-size: max\(42px, calc\(28px \* var\(--hit-scale, 1\)\)\);/);
});
