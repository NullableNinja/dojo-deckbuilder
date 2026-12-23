// Story Auto's real-engine floor, on every live chapter (slow tier; docs/decisions/story-auto-floor.md): 14 Auto runs
// per chapter on the real engine, each bout's odds from the 8 ODDS_SEEDS, against the package's floors. A cell under its
// floor that content/story/auto-floor-known.json does not name fails here by chapter, kind and opponent, and a known
// cell that now passes must come off that list (npm run story:auto-floor -- --shrink): the list only shrinks. The
// simulator's calibration fitted from the same bouts must match content/story/auto-odds.json (a drift check). A cell
// under its floor on the 8 seeds fails only when the 40 confirmation seeds put it under too (SAF-8).
import assert from "node:assert/strict";
import test from "node:test";
import { confirmationLine, describeCell, runFloorCheck } from "../../scripts/story/check-auto-floor.mjs";
import { KNOWN_FILE } from "../../scripts/story/auto-floor.mjs";
import { ODDS_FILE } from "../../scripts/story/auto-odds-fit.mjs";

test("every live chapter's Auto bouts meet their floor, or are on the known list, which only shrinks", { timeout: 30 * 60_000 }, async (t) => {
  const { fresh, cleared, drifted, runs, minutes, workers, confirmation } = await runFloorCheck();
  t.diagnostic(`${runs.length} runs on ${workers} workers in ${minutes.toFixed(1)} min`);
  t.diagnostic(confirmationLine(confirmation));
  for (const cell of confirmation.passed) t.diagnostic(`cleared on confirmation: ${describeCell(cell)}`);
  assert.ok(runs.length >= 14 && runs.every((run) => run.bouts.length > 0), "every live chapter was run, and met bouts");
  assert.deepEqual(fresh.map(describeCell), [], "new cells under their floor (fix the content; never add them to the list)");
  assert.deepEqual(cleared, [], `known cells that pass now: remove them from ${KNOWN_FILE} (npm run story:auto-floor -- --shrink)`);
  assert.equal(drifted, false, `the simulator's calibration (${ODDS_FILE}) matches these bouts (npm run story:auto-floor -- --write-odds)`);
});
