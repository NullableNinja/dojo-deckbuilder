// The Auto mode floor (slow tier; docs/decisions/daily/auto-mode-floors.md): every cell of content/auto-mode-floors.json
// played by your agent on the default style, on the real engine, as the mode deals it. A rate under its floor that
// content/auto-mode-floors-known.json does not name fails here, and a listed key that now passes must come off that list
// (npm run modes:floor -- --shrink): the list only shrinks. The other styles and Temp contracts are reported by the
// nightly Auto soak, never here.
import assert from "node:assert/strict";
import test from "node:test";
import { describeRate, runModeFloorCheck, styleIds } from "../../scripts/today/check-auto-mode-floor.mjs";
import { KNOWN_FILE, readFloors } from "../../scripts/today/auto-mode-floor.mjs";

test("every Auto mode cell meets its floor on the default style, or is on the known list, which only shrinks", { timeout: 20 * 60_000 }, async (t) => {
  const { fresh, cleared, rates, minutes, workers } = await runModeFloorCheck();
  t.diagnostic(`${rates.length} rates on ${workers} workers in ${minutes.toFixed(1)} min`);
  const { cells } = readFloors();
  for (const cell of cells) assert.ok(rates.some((rate) => rate.key === `${cell.id}:${styleIds().defaultStyle}` && rate.bouts === cell.bouts), `${cell.id}: played in full`);
  assert.deepEqual(fresh.map(describeRate), [], "new rates under their floor (retune the mode; never add it to the list)");
  assert.deepEqual(cleared, [], `listed keys that pass now: remove them from ${KNOWN_FILE} (npm run modes:floor -- --shrink)`);
});
