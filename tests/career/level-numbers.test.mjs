// New-player pass (docs/qa/new-player-30min.md row 8): the same Clearance progress read "282 / 450" on the match result
// and "174 / 300" on Home. Every meter now says how far into this level you are, of this level's span, as its bar is
// drawn, and calls the unit Merit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { economy } from "../../app/career/career.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("a level's progress is Merit into the level, of the level's span", () => {
  const level = economy.levels.find((entry) => entry.level === 3);
  const merit = level.meritTotal + 24;
  const progress = economy.levelProgress(merit);
  assert.equal(progress.into, merit - progress.floor);
  assert.equal(progress.span, progress.next - progress.floor);
});

test("Home, the match result and the payroll slip all print into / span", () => {
  assert.match(read("app/career/level-meter.tsx"), /\{progress\.into\.toLocaleString\(\)\} \/ \{progress\.span\.toLocaleString\(\)\}/);
  const result = read("app/result/match-result.tsx");
  assert.match(result, /\{\(now - progress\.floor\)\.toLocaleString\(\)\} \/ \{progress\.span\.toLocaleString\(\)\}/);
  assert.doesNotMatch(result, /\{now\.toLocaleString\(\)\} \/ \{progress\.next/, "no total-against-total line");
  assert.doesNotMatch(result, /points to \{clearanceGoalLabel/, "the unit is Merit everywhere");
  const slip = read("app/career/career-payroll.tsx");
  assert.match(slip, /const meterNext = meterLevel\.next === null \? null : meterLevel\.next - meterLevel\.floor;/);
  assert.match(slip, /meterMerit=\{meterInto\}/);
});
