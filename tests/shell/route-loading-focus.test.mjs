// The two hand-offs of a watched Auto bout keep focus off <body> (A11Y-D29). scripts/check/watched-focus.mjs plays them
// in a browser; these pin the wiring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("a lazy page's loading status holds focus a move dropped, until the page's heading takes it", () => {
  const loading = read("app/shell/route-loading.tsx");
  assert.match(loading, /useLandFocus\(status\);/, "only when focus dropped, on a page the player has used (A11Y-D28)");
  assert.match(loading, /<div ref=\{status\} className="mat-loading" role="status" tabIndex=\{-1\}>/);
  for (const name of ["MatLoading", "PageLoading", "ForgeLoading"]) assert.match(loading, new RegExp(`export const ${name} = \\(\\) => <RouteLoading `));
  const shell = read("app/shell/companion-app.tsx");
  assert.match(shell, /import \{ ForgeLoading, MatLoading, PageLoading \} from "\.\/route-loading";/);
  assert.doesNotMatch(shell, /const MatLoading = /, "one definition");
});

test("Finish it? takes focus from where the page parked it, never from a control the player chose", () => {
  const prompt = read("app/ladder/ladder-finish-it.tsx");
  assert.match(prompt, /const focusIsParked = \(active: Element \| null, reel: Element \| null\) => !active \|\| active === document\.body \|\| Boolean\(reel\?\.contains\(active\)\) \|\| active\.getAttribute\("tabindex"\) === "-1";/);
  assert.match(prompt, /if \(focusIsParked\(document\.activeElement, first\.current\?\.closest\("\.bout-reel"\) \?\? null\)\) first\.current\?\.focus/);
  assert.match(read("scripts/check/shell-check.mjs"), /checkWatchedFocus\(browser, server\.base, failures\)/);
});

test("Pause and save review lands focus on the review's Resume, never <body>", () => {
  const panel = read("app/today/quarterly-review-panel.tsx");
  assert.match(panel, /const pauseAndLand = \(\) => \{ pause\(\); window\.requestAnimationFrame\(\(\) => landFocus\(startButton\.current\)\); \};/);
  assert.match(panel, /<button type="button" ref=\{startButton\} className="bout-fight qr-start"/);
  assert.match(panel, /onDismiss=\{pauseAndLand\} dismissLabel="Pause and save review"/);
});

test("a face-off with no scene card after it lands focus on what needs the player, else the mat's heading", () => {
  const hooks = read("app/mat/mat-table-hooks.ts");
  assert.match(hooks, /useFocusAfterFaceOff\(facingOff, headingRef\);/);
  assert.match(hooks, /if \(document\.querySelector\("dialog:modal"\)\) return;\s*landFocus\(whatNeedsYou\(null\) \?\? heading\.current\);/, "a scene card takes focus itself");
  assert.match(read("app/mat/auto-battle-ui.tsx"), /export function whatNeedsYou\(root: HTMLElement \| null\): HTMLElement \| null/, "one order, shared with taking the seat back from Auto");
  assert.match(read("app/mat/match-table.tsx"), /useHeadingFocusAfterRestart\(restarted, facingOff \|\| packOpen \|\| Boolean\(sceneReveal\), facingOff\)/);
});
