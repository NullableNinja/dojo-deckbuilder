// The live match's top bar (app/shell/shell-top.tsx): one pull tab hanging from the top edge (the tablet mat audit,
// Dec 22). It takes no height, so no strip of stage sits above the mat and the mat's page does not scroll by it; and
// while a dialog or sheet is up over the mat the tab steps aside, out of sight and out of the tab order, so nothing of
// the shell sits over the mat's own dialogs (the Fight log's close button on a tablet).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const top = read("app/shell/shell-top.tsx");
const css = read("app/shell/shell.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("the match bar takes no height: the tab hangs over the mat's edge, no strip above it", () => {
  assert.match(css, /\.shell-top--match \{ min-height: 0; height: 0;/);
  assert.match(css, /\.shell-match-tab \{\n\s*position: absolute; top: 0;/, "the tab still hangs from the top edge");
});

test("under a dialog over the mat the tab steps aside and is inert; the Desk it opens keeps it", () => {
  assert.match(top, /const underDialog = useUnderOtherDialog\(deskOpen\);/);
  assert.match(top, /const overlay = useShellOverlay\(\);/, "an overlay holding the shell, or any aria-modal element (the decision sheet), counts");
  assert.match(top, /className=\{`shell-top shell-top--match\$\{underDialog \? " is-under-dialog" : ""\}`\} inert=\{underDialog\}/);
  assert.match(css, /\.shell-top--match\.is-under-dialog \.shell-match-tab \{ visibility: hidden; \}/);
});

test("the overlay the Desk raised stays the Desk's until it drops, so its close hands focus back to a live tab", () => {
  assert.match(top, /if \(deskOpen && !deskOwnsOverlay\) setDeskOwnsOverlay\(true\);/);
  assert.match(top, /if \(!deskOpen && !overlay && deskOwnsOverlay\) setDeskOwnsOverlay\(false\);/);
  assert.match(top, /return overlay && !deskOpen && !deskOwnsOverlay;/);
  const shellCheck = read("scripts/check/shell-check.mjs");
  assert.match(shellCheck, /checkMatchDesk\(browser, server\.base, failures\)/, "the browser check opens the Desk, presses Escape and finds focus on the tab");
});
