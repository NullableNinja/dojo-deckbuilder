// Design study W2-12 on the Ladder (presentation only): the "+N Merit" stamp reads the filed payroll and never recomputes
// it; the run view keeps its 44px targets, reduced-motion stillness and tokens-only colours.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filedMeritStamp } from "../../app/ladder/ladder-merit-stamp.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the Merit stamp shows the filed amount, and nothing when the bout paid nothing", () => {
  assert.equal(filedMeritStamp({ eligible: true, merit: 54 }), 54);
  assert.equal(filedMeritStamp({ eligible: true, merit: 0 }), null, "Timesheet full or already paid: no stamp");
  assert.equal(filedMeritStamp({ eligible: false, merit: 54 }), null, "not eligible: no stamp");
  assert.equal(filedMeritStamp(null), null, "no career, or off the clock: no payroll, no stamp");
  const reports = read("app/ladder/ladder-reports.tsx");
  assert.match(reports, /filedMeritStamp\(report\.payroll\)/, "the report reads the payroll it filed");
});

test("the Key chip, the More button and the record strip keep 44px targets and Paper-Fu tokens", () => {
  const key = read("app/ladder/ladder-floor-ui.css");
  assert.match(key, /\.ladder-legend summary \{[^}]*min-width: 44px; min-height: 44px;/);
  const ladder = read("app/ladder/ladder.css");
  assert.match(ladder, /\.field-flavor-more \{[^}]*min-height: 44px;/);
  for (const block of [key.slice(key.indexOf("The map key: a 44px")), ladder.slice(ladder.indexOf("The phone's record before a run"))]) {
    assert.doesNotMatch(block.split("}").slice(0, 12).join("}"), /#[0-9a-f]{3,6}\b|rgb\(|green/i, "tokens only, no green");
  }
  const map = read("app/ladder/ladder-map.tsx");
  assert.match(map, /event\.key !== "Escape"/, "Escape closes the key");
  assert.match(map, /querySelector\("summary"\)\?\.focus\(\)/, "and puts focus back on the chip");
});

test("the floor strip is seven segments, and a half floor lights the floor above with its half number", () => {
  const strip = read("app/ladder/ladder-floor-map.tsx");
  assert.match(strip, /FLOORS\.map\(\(entry, index\) => <li key=\{entry\.id\}/);
  assert.match(strip, /index === floor && half \? half\.number : index \+ 1/);
  assert.match(read("app/ladder/ladder.css"), /\.field-floor-strip \{[^}]*grid-template-columns: repeat\(7, minmax\(0, 1fr\)\)/);
});
