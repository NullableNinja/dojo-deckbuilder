// After-Hours Disciplinary Pit prints no Boss exemption (docs/decisions/cards-printed-text-wins.md CARDS-R4): its
// program taxes an over-equipped Blocked target whoever controls it, a Boss included.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plainProgram } from "../../engine/effects/effect-compositions.mjs";

const programs = JSON.parse(readFileSync(new URL("../../content/editions/second-printing/effects.json", import.meta.url), "utf8")).programs;

test("After-Hours Disciplinary Pit's program has no condition its card does not print (no player-controlled-only target)", () => {
  const program = JSON.stringify(plainProgram(programs["DDB-LOC-CORE-050"])); // conditions nest under the composition's steps
  assert.ok(program.includes('"firstStrikeBlocked"'), "the printed condition stays");
  assert.ok(!program.includes('"targetIsPlayerControlled"'));
});
