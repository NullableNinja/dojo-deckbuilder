// Reduced motion on every page but the mat (app/ui/reduced-motion-pages.ts): the page-wide `*` rule lives in a sheet the
// shell switches on only when it applies, so the mat's taps never test it. The mat keeps its own rules; the browser
// check scripts/probes/mat-motion-check.mjs (npm run motion:check) proves nothing on it animates.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pagesNeedStillness } from "../../app/ui/reduced-motion-pages.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the page-wide rule applies under reduced motion on every page but the mat and the Design Lab", () => {
  assert.equal(pagesNeedStillness(true, "home"), true);
  assert.equal(pagesNeedStillness(true, "cards"), true);
  assert.equal(pagesNeedStillness(true, "playtest"), false);
  assert.equal(pagesNeedStillness(true, "lab"), false);
  assert.equal(pagesNeedStillness(false, "home"), false);
});

test("the rule moved whole into its own sheet, and the shell switches it with the motion setting", () => {
  const sheet = read("app/ui/reduced-motion-pages.css");
  for (const part of ["*", "*::before", "*::after"]) assert.ok(sheet.includes(`:root[data-motion="reduced"]:not([data-app-route="playtest"]):not([data-app-route="lab"]) .site-frame ${part}`), part);
  assert.match(sheet, /animation: none !important;\s*transition: none !important;\s*scroll-behavior: auto !important;/);
  assert.doesNotMatch(read("app/ui/globals.css"), /\.site-frame \*/, "globals.css no longer carries it");
  assert.match(read("app/shell/companion-app.tsx"), /syncReducedMotionPages\(reducedMotionPagesCss, presentationPreferences\.reducedMotion, view\);/);
});

test("the shell's live-match sizes key on a root attribute, not :has(), set before paint", () => {
  assert.match(read("app/shell/shell.css"), /:root\[data-frame="match"\] \{ --pf-shell-bar: 0px;/);
  assert.doesNotMatch(read("app/shell/shell.css"), /:root:has\(\.site-frame--match\)/);
  assert.match(read("app/shell/companion-app.tsx"), /useLayoutEffect\(\(\) => \{ document\.documentElement\.dataset\.frame = shellMatch \? "match" : "page"; \}, \[shellMatch\]\);/);
});

test("a conversation in the Face-off is still under the Reduced motion setting, not only the system's", () => {
  assert.match(read("app/mat/face-off.css"), /\.face-off\.is-still\.is-conversation :is\(\.face-off-fighter, \.face-off-bubble\) \{ transition: none; animation: none; transform: none; \}/);
});
