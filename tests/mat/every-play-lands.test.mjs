// "Every play lands" (docs/briefs/x-factor-case-study.md, proposal 6; it absorbs M4's feel): a landed strike slaps
// (a take per zone), ticks once under the thumb, and shows an HP number sized by the hit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the HP number grows with the hit (1 + 0.05 a point, capped at 12), on the desk and the phone", () => {
  const feedback = read("app/mat/hit-feedback.tsx");
  assert.match(feedback, /const SCALE_PER_HP = 0\.05;/);
  assert.match(feedback, /const SCALE_CAP_HP = 12;/);
  assert.match(feedback, /"--hit-scale": hitScale\(float\.amount\)/);
  assert.match(read("app/mat/hit-feedback.css"), /font-size: calc\(28px \* var\(--hit-scale, 1\)\)/);
  assert.match(read("app/mat/phone-mat.css"), /\.phone-mat \.pm-fighter \.hit-fx__number \{ font-size: calc\(22px \* var\(--hit-scale, 1\)\); \}/);
  // Reduced motion keeps the number still: it only fades (the grow is size, never an animation).
  assert.match(read("app/mat/hit-feedback.css"), /@media \(prefers-reduced-motion: no-preference\) \{\n  \.playtest-shell--live:not\(\.motion-off\):not\(\.motion-reduced\) \.hit-fx__number\.is-loss \{ animation:/);
});

test("a landed strike ticks the phone once, through the guarded haptics door", () => {
  const table = read("app/mat/match-table.tsx");
  assert.match(table, /if \(landsOn\(fresh, HUMAN\)\) haptic\(IMPACT_TICK_MS\);/);
  assert.match(table, /import \{ haptic \} from "\.\.\/ui\/haptics\.ts";/);
});
