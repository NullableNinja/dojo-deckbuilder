// The Clearance meters say what their bars show (design study W1-17): every label counts the Merit inside the level, as
// the fill does, and past the last level the goal is the next bonus, never "Level 31".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { clearanceGoalLabel } from "../../app/career/clearance-words.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("both forms of the level meter label the Merit inside the level, the numbers its bar fills by", () => {
  const meter = read("app/career/level-meter.tsx");
  const labels = meter.match(/\{progress\.into\.toLocaleString\(\)\} \/ \{progress\.span\.toLocaleString\(\)\}/g) ?? [];
  assert.equal(labels.length, 2, "the simple form and the full form");
  assert.match(meter, /aria-valuenow=\{Math\.min\(progress\.into, progress\.span \|\| 1\)\}/, "the bar fills by into / span");
  assert.doesNotMatch(meter, /Math\.max\(state\.merit, progress\.floor\)\.toLocaleString\(\)\} \/ \{progress\.next/, "no lifetime total against the next level's total");
});

test("past the last level the goal is the next bonus, on the meter and on the Desk", () => {
  const top = economy.levels.at(-1);
  const maxed = economy.progressOf({ ...economy.newCareer({ profileId: "top", createdAt: "2027-01-01T00:00:00Z", rngSeed: 1 }), merit: top.meritTotal + 100 });
  assert.equal(maxed.maxed, true);
  assert.equal(clearanceGoalLabel(maxed, true), "the next bonus reward");
  assert.ok(maxed.into >= 0 && maxed.into <= maxed.span, "the bar's numbers stay inside the bonus step");
  const desk = read("app/shell/desk.tsx");
  assert.match(desk, /summary\.progress\.maxed \? "the next bonus" : `Level \$\{summary\.level \+ 1\}`/);
  assert.doesNotMatch(desk, /to Level \$\{summary\.level \+ 1\}`\}/, "the Desk never names a level past the last");
  assert.match(desk, /\$\{summary\.progress\.into\.toLocaleString\(\)\} \/ \$\{summary\.progress\.span\.toLocaleString\(\)\} Merit to \$\{goalOf\(summary\)\}/);
});
