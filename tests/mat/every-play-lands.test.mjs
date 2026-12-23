// "Every play lands" (docs/briefs/x-factor-case-study.md, proposal 6; it absorbs M4's feel): a landed strike slaps
// (a take per zone), ticks once under the thumb (never while Auto plays), and shows an HP number sized by the hit.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { impactOf } from "../../app/mat/impact.ts";
import { landsOn, IMPACT_TICK_MS } from "../../app/mat/foley-cues.ts";

import { tableMatSource } from "../helpers/mat-source.mjs";
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the HP number speaks the reel's impact language: sized by its share of the fighter's full HP", () => {
  const feedback = read("app/mat/hit-feedback.tsx");
  assert.match(feedback, /import \{ impactOf \} from "\.\/impact\.ts"/);
  assert.match(feedback, /"--hit-scale": impactOf\(Math\.abs\(float\.amount\), maxHp\)\.scale/, "the number's size is the reel's pop scale");
  assert.match(feedback, /impact\.damage >= HEAVY_DAMAGE \|\| impact\.ko/, "the heavy mark is the poses' and the tear's shared 7+");
  assert.doesNotMatch(feedback, /HEAVY = \d/, "no heavy threshold copy of its own");
  assert.equal(existsSync(new URL("../../app/mat/hit-size.ts", import.meta.url)), false, "the old absolute sizes are gone");
  for (const arena of ["app/mat/mat-arena.tsx", "app/mat/phone-arena.tsx"]) assert.match(read(arena), /<HitFeedback hp=\{seat\.hp\} maxHp=\{seat\.maxHp\}/, `${arena} passes full HP`);
  // The same hit reads bigger on a small fighter, as it does in the reel.
  assert.ok(impactOf(3, 9).scale > impactOf(3, 30).scale);
});

test("a landed strike ticks once for the player who threw or took it, and never while Auto plays their seat", () => {
  const strike = [{ type: "attack", attacker: 0, defender: 1, damage: 3 }];
  assert.equal(IMPACT_TICK_MS, 10);
  assert.equal(landsOn(strike, 0), true);
  assert.equal(landsOn(strike, 0, { auto: true }), false);
  assert.equal(landsOn([{ type: "attack", attacker: 1, defender: 2, damage: 3 }], 0), false);
  assert.match(tableMatSource(), /landsOn\(fresh, seat, \{ auto: autoOn \}\)/, "the beat reader passes whether Auto plays");
  assert.match(read("app/mat/match-table.tsx"), /beatReader\(\{\s*game, seat: HUMAN, seenEvents, autoOn,/, "for the player's own seat");
});

test("the number's size is capped by the fighter's height on a short phone, and a heavy hit on the desk keeps its old floor", () => {
  assert.match(read("app/mat/phone-mat.css"), /\.hit-fx__number \{ font-size: min\(calc\(22px \* var\(--hit-scale, 1\)\), 10px \+ 13cqh\); \}/);
  assert.match(read("app/mat/hit-feedback.css"), /\.hit-fx__number\.is-heavy \{ font-size: max\(42px, calc\(28px \* var\(--hit-scale, 1\)\)\);/);
});
