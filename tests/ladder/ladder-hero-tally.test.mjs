// The Ladder's timesheet tally (app/ladder/ladder-timesheet-panel.tsx, a dl.page-hero-tally) reads its labels at the
// 12px text floor in both themes: the shared rule in globals.css draws them at 10px, so the Ladder lifts its own.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the Ladder's hero tally labels are drawn at the text floor", () => {
  assert.match(read("app/ui/globals.css"), /--pf-text-floor: 12px;/);
  assert.match(read("app/ladder/ladder.css"), /\.field-page > \.page-hero dl\.page-hero-tally dt \{ font-size: var\(--pf-text-floor\); \}/);
  assert.match(read("app/ladder/ladder-timesheet-panel.tsx"), /<dl className="page-hero-tally">/);
});
