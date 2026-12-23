// Screen transitions and swipe-back (mobile app-feel #4 and #12), built to the Accessibility lane's rules: push into a
// child page, pop up to a parent, nothing between Thumb Tabs; no transition at all under reduced motion, in a dialog or
// from a form field; 250ms or less; sheets move per component; the edge swipe only where the system has no back gesture.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { routeMove } from "../../app/shell/route-move.ts";
import { shellAppSource } from "../helpers/shell-source.mjs";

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
  assert.match(motion, /document\.startViewTransition\(async \(\) => \{ flushSync\(swap\); await pageShown\(120\); \}\)/, "the swap flushed in the update; the snapshot waits for the page, not its loading note");
  assert.match(motion, /if \(current !== transition\) return;/, "a quick second move keeps its slide");
  assert.match(motion, /transition\.ready\.catch\(skippedIsExpected\);/, "a skipped move is not an uncaught error");
  assert.match(motion, /if \(error instanceof DOMException && error\.name === "AbortError"\) return;\n\s*console\.error/, "only a skip is let go; anything else is reported");
  assert.match(motion, /if \(mine !== latest\) return;/, "a move overtaken while its page loaded steps aside");
  const app = shellAppSource();
  assert.match(app, /useRouteMoves\(setRoute, \(next\) => \{ const shown = publicRoute\(next\); if \(shown !== next\) replaceRoute\(shown\); return shown; \}\);/, "the shell hands its route swaps to the route mover");
  assert.match(motion, /const move = routeMover\(setRoute, \(route\) => \(routeOf\(route\.page\)\?\.page as Preloadable \| null \| undefined\)\?\.preload\);/);
  assert.match(motion, /void showRoute\(move, \(\) => show\(last \?\? route\), preloadOf\(route\)\)/, "the page's file is fetched before the slide, and the newest route is the one shown");
  assert.match(motion, /if \(pending > 0 && move === "none"\) return;/, "a change within the page joins a pending move");
  assert.match(app, /return arriveOnPage\(stageRef\.current, samePage\(route\.page\), byPage, screenTitle\(route\)\);/, "focus still lands from the shell's effect");
  const css = read("app/shell/route-motion.css");
  assert.match(css, /:root\[data-route-move\] \.view-stage \{ view-transition-name: pf-stage; background: var\(--pf-canvas\); \}/, "only the page moves, opaque");
  for (const name of ["shell-top", "shell-bar", "live-dock"]) assert.match(css, new RegExp(`:root\\[data-route-move\\] \\.${name} \\{ view-transition-name:`), `${name} holds still above the page`);
  assert.match(css, /::view-transition-group\(pf-top\), ::view-transition-group\(pf-bar\), ::view-transition-group\(pf-dock\) \{ z-index: 3; animation: none; \}/);
  assert.doesNotMatch(css, /:is\([^)]*::view-transition/, ":is() can't hold pseudo-elements: such a rule is dropped");
  assert.doesNotMatch(css, /opacity/, "a slide-over, no cross-fade");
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
  assert.match(swipe, /window\.addEventListener\("touchcancel", cancel/, "touch events: a real drag's pan cancels pointer events, not these");
  assert.match(swipe, /window\.addEventListener\("touchmove", move, \{ passive: true \}\);/, "a vertical scroll from the edge still scrolls");
  assert.doesNotMatch(swipe, /\.preventDefault\(/, "never cancels a scroll");
  assert.match(swipe, /const EDGE = 20, DECIDE = 10, COMMIT = 60;/);
  assert.match(swipe, /\.phone-mat, \.playtest-shell:not\(\.playtest-shell--setup\), \[data-pager-ignore\], dialog\[open\]/);
  assert.match(shellAppSource(), /useEdgeSwipeBack\(isTabRoot\(route\) \? null : \(\) => goRoute\(backRoute\(route\)\)\);/);
});
