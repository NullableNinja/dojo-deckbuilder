// Phones held sideways (docs/decisions/mobile-landscape-bar.md): the bottom bar is 48px with 44px tabs, and Home's
// Orientation Day band puts its copy beside its buttons, so the first screen shows the Ladder card, not only chrome.
// Measured in a browser: at 740×360 the Ladder card shows 128px above the fold (43px before).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const LANDSCAPE = "@media (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {";

test("sideways, the bar is 48px and every tab keeps a 44px target", () => {
  const shell = read("app/shell/shell.css");
  const block = shell.slice(shell.indexOf(LANDSCAPE), shell.indexOf("}", shell.indexOf(".shell-tab {", shell.indexOf(LANDSCAPE))));
  assert.match(block, /--pf-shell-bar: 48px;/);
  const tabHeight = Number(block.match(/\.shell-tab \{[^}]*height: (\d+)px/)[1]);
  assert.ok(tabHeight >= 44, `tab height ${tabHeight}px`);
});

test("sideways, Orientation Day sets its copy beside a stacked pair", () => {
  const css = read("app/home/home-folder.css");
  assert.match(css, /@media \(max-width: 600px\), \(max-height: 500px\) and \(orientation: landscape\) \{\s*\.orientation-band \{/);
  assert.match(css, /@media \(min-width: 601px\) and \(max-height: 500px\) and \(orientation: landscape\) \{\s*\.orientation-band \{ grid-template-columns: minmax\(0, 1fr\) minmax\(12rem, 16rem\);/);
  assert.match(css, /\.orientation-band-actions \{ flex-direction: column; \}/);
  // Above 860px (915×412) globals.css still shows the stamp; two columns must hold exactly two children.
  const block = css.slice(css.indexOf("@media (min-width: 601px) and (max-height: 500px) and (orientation: landscape) {"));
  assert.match(block.slice(0, block.indexOf("\n  }")), /\.orientation-band-stamp \{ display: none; \}/);
});
