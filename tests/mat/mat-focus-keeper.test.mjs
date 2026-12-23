// When the focused control leaves the mat (A11Y-D36), focus goes back: a closed sheet returns it to the control it
// opened over, and anything else (or a sheet whose opener left too: a played card) to the mat's turn heading. Never
// <body>, which leaves a screen reader silent and the next Tab at the top of the page. A focus the player has stays.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sheetReturnTarget } from "../../app/mat/mat-focus-keeper.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const body = { id: "body" };
const control = (shown = true, connected = true) => ({ isConnected: connected, getClientRects: () => (shown ? [{}] : []) });

test("focus goes back to the opener while it is still on the mat", () => {
  const opener = control(), heading = control();
  assert.equal(sheetReturnTarget({ opener, heading, active: body, body }), opener);
  assert.equal(sheetReturnTarget({ opener, heading, active: null, body }), opener);
});

test("an opener that left the page, or no longer shows, hands focus to the turn heading", () => {
  const heading = control();
  assert.equal(sheetReturnTarget({ opener: control(true, false), heading, active: body, body }), heading);
  assert.equal(sheetReturnTarget({ opener: control(false), heading, active: body, body }), heading);
  assert.equal(sheetReturnTarget({ opener: body, heading, active: body, body }), heading, "a sheet opened with focus on <body> returns to the heading");
  assert.equal(sheetReturnTarget({ opener: null, heading, active: body, body }), heading);
});

test("a focus the player still has (the next sheet's first button) is never moved", () => {
  assert.equal(sheetReturnTarget({ opener: control(), heading: control(), active: { id: "next sheet" }, body }), null);
});

test("the mat keeps it, for every sheet and step, the turn heading its fallback", () => {
  assert.match(read("app/mat/match-table.tsx"), /const headingRef = useMatFocusKeeper\(useHeadingFocusAfterRestart\(/);
  assert.doesNotMatch(read("app/mat/mat-choice-dialog.tsx"), /useFocusReturnOnClose/, "one keeper, not one per sheet");
});
