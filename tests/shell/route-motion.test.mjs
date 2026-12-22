// Screen transitions and swipe-back (mobile app-feel #4 and #12), built to the Accessibility lane's rules: push into a
// child page, pop up to a parent, nothing between Thumb Tabs; no transition at all under reduced motion, in a dialog or
// from a form field; 250ms or less; sheets move per component; the edge swipe only where the system has no back gesture.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { routeMove } from "../../app/shell/route-move.ts";

const read = (path) => readFileSync(path, "utf8");

test("a page under the current one pushes, one above it pops, a Thumb Tab switch and a change within a page do not move", () => {
  assert.equal(routeMove({ page: "learn" }, { page: "fundamentals" }), "push");
  assert.equal(routeMove({ page: "fundamentals" }, { page: "learn" }), "pop");
  assert.equal(routeMove({ page: "learn" }, { page: "home" }), "none");
  assert.equal(routeMove({ page: "home" }, { page: "learn" }), "none");
  assert.equal(routeMove({ page: "rules" }, { page: "rules", sectionId: "x" }), "none");
});

test("motion only where welcome: never under reduced motion, in a dialog, or from a form field; the swap flushed in the update", () => {
  const motion = read("app/shell/route-motion.ts");
  assert.match(motion, /!document\.documentElement\.matches\('\[data-motion="reduced"\]'\) && !window\.matchMedia\?\.\("\(prefers-reduced-motion: reduce\)"\)\.matches/);
  assert.match(motion, /if \(document\.querySelector\("dialog\[open\]"\)\) return false;/);
  assert.match(motion, /active\.matches\("input, select, textarea, \[contenteditable\]/);
  assert.match(motion, /if \(!mayAnimate\(move\)\) \{ swap\(\); return; \}/, "otherwise the swap is exactly as before");
  assert.match(motion, /document\.startViewTransition\(\(\) => flushSync\(swap\)\)/);
  const app = read("app/shell/companion-app.tsx");
  assert.match(app, /showRoute\(routeMove\(from, shown\), \(\) => setRoute\(shown\)\);/);
  assert.match(app, /return arriveOnPage\(stageRef\.current, samePage\(route\.page\), byPage\);/, "focus still lands from the shell's effect");
  const css = read("app/shell/route-motion.css");
  assert.match(css, /:root\[data-route-move\] \.view-stage \{ view-transition-name: pf-stage; \}/, "only the page moves; the bars stay");
  for (const [, ms] of css.matchAll(/(\d+)ms/g)) assert.ok(Number(ms) <= 250, `${ms}ms holds taps too long`);
  assert.doesNotMatch(read("app/ui/globals.css"), /pf-route-in/, "the old fade-up is gone");
});

test("sheets slide up per component, still under reduced motion", () => {
  assert.match(read("app/play/play-phone.css"), /@media \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-motion="reduced"\]\) dialog\.play-sheet\[open\] \{ animation: play-sheet-up/);
  assert.match(read("app/ui/file-sheet.css"), /:root:not\(\[data-motion="reduced"\]\) dialog\.file-sheet\[open\] \{ animation: file-sheet-up/);
  assert.match(read("app/shell/shell.css"), /@keyframes pf-desk-in \{ from \{ opacity: 0; transform: translateY\(32px\); \} \}/);
});

test("the edge swipe answers only in the installed iOS app, the same back as the header's arrow", () => {
  const swipe = read("app/shell/edge-swipe.ts");
  assert.match(swipe, /\(navigator as Navigator & \{ standalone\?: boolean \}\)\.standalone === true/);
  assert.match(swipe, /window\.addEventListener\("pointercancel", cancel/);
  assert.doesNotMatch(swipe, /\.preventDefault\(/, "never cancels a scroll");
  assert.match(swipe, /const EDGE = 20, DECIDE = 10, COMMIT = 60;/);
  assert.match(swipe, /\.phone-mat, \.playtest-shell:not\(\.playtest-shell--setup\), \[data-pager-ignore\], dialog\[open\]/);
  assert.match(read("app/shell/companion-app.tsx"), /useEdgeSwipeBack\(isTabRoot\(route\) \? null : \(\) => goRoute\(backRoute\(route\)\)\);/);
});
