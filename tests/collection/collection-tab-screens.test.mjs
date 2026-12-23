// Supply, the Dojo Record and Unlocks on an upright phone (APP-FEEL): each tab is one screen under the folder tabs, its
// content scrolling in the screen's body and the page still. Their actions live in their panels: no action row.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/collection/collection-page.tsx");

test("each of the three tabs is its own PfScreen, with no action row", () => {
  for (const tab of ["supply", "record", "unlocks"]) assert.match(page, new RegExp(`\\{tab === "${tab}" && <PfScreen className="collection-tab-screen">`), tab);
  assert.doesNotMatch(page, /<PfScreen className="collection-tab-screen" action=/);
});

test("shell:check measures all three: the page stays still and each body scrolls to its end", () => {
  assert.match(read("scripts/check/phone-screens.mjs"), /\{ hash: "#collection\/supply" \},\n\s*\{ hash: "#collection\/record" \},\n\s*\{ hash: "#collection\/unlocks" \},/);
});
