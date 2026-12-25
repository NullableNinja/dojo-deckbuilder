// U1 action groups (docs/owner-decisions.md Mobile-1 to Mobile-4): peer actions share the `.action-pair` primitive so they
// pair or stack deliberately. The layout itself is measured in a browser by scripts/probes/action-groups-check.mjs; these
// check the source contract that probe relies on.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the action-pair primitive pairs equal-width peers or gives each a full row, and keeps 44px targets", () => {
  const css = read("app/ui/globals.css");
  assert.match(css, /\.action-pair \{ display: flex; flex-wrap: wrap; gap: 8px; \}/);
  assert.match(css, /\.action-pair > :is\(\.button, a\.button, button\) \{ flex: 1 1 0; min-width: fit-content; min-height: 44px; \}/);
  assert.doesNotMatch(css, /\.action-pair[^{]*\{[^}]*white-space: nowrap/);
});

test("Orientation Day, tour offers and first-visit cards use the primitive with the primary first", () => {
  assert.match(read("app/home/mobile-dojo-home.tsx"), /<div className="home-lead-actions action-pair">\s*\{lead\.onAct \? <button type="button" className=\{actionClass\}/);
  assert.match(read("app/learn/tour/guided-tours.tsx"), /<div className="tour-offer__actions action-pair">\s*<button ref=\{accept\} type="button" className="button primary"/);
  assert.match(read("app/ui/hero-card.tsx"), /<div className="hero-card__actions action-pair">\s*<button type="button" className="button primary"/);
  // Their old one-off flex rules are gone, so the primitive is the only layout.
  assert.doesNotMatch(read("app/ui/hero-card.css"), /\.hero-card__actions \{[^}]*display: flex/);
  assert.doesNotMatch(read("app/learn/tour/guided-tours.css"), /\.tour-offer__actions \{[^}]*display: flex/);
});

test("the Ladder's four roster filters are one row of equal cells or a 2×2, never 3 + 1", () => {
  const css = read("app/ladder/ladder-roster-search.css");
  assert.match(css, /\.field-roster-filter \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
  assert.match(css, /@media \(max-width: 335px\) \{ \.field-roster-filter \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \} \}/);
});

test("the friend tabs keep labels short enough for one row and size columns to them", () => {
  const page = read("app/play/friends-page.tsx");
  const ways = page.match(/const FRIEND_WAYS.*\];/)[0];
  const labels = [...ways.matchAll(/label: "([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(labels, ["Pass & play", "By link", "Open invite"]);
  assert.ok(labels.every((label) => label.length <= 11), "each tab label fits a third of a 320px phone");
  assert.match(read("app/play/friends.css"), /\.friend-ways \{ display: grid; grid-template-columns: repeat\(3, auto\);/);
});

test("Search's filter chips have one owner: no other stylesheet sets their flex or turns them into a scroller", () => {
  const owner = read("app/shell/search-page.css");
  // Phone: one row beside All, each chip as wide as its label and never wrapping it, scrolling sideways when they do not
  // fit (the first result stays on screen with the keyboard up; #565 review).
  assert.match(owner, /\.search-page \.search-dashboard-filters \{ display: flex; flex-wrap: nowrap; gap: 6px; overflow-x: auto;/);
  assert.match(owner, /\.search-page \.search-dashboard-filters > button \{ flex: 0 0 auto; min-width: 0; white-space: nowrap; \}/);
  for (const path of ["app/ui/globals.css", "app/shell/mobile-pages.css"]) {
    assert.doesNotMatch(read(path), /search-dashboard-filters > button \{[^}]*flex:/, `${path} must not size the chips`);
    assert.doesNotMatch(read(path), /search-dashboard-filters \{[^}]*overflow-x: auto/, `${path} must not make the chips a scroller`);
  }
});

test("every Search group type has a chip colour, and the Places disc stays visible at night", async () => {
  const { SEARCH_GROUP_ORDER } = await import("../../app/shell/search-text.ts");
  const css = read("app/ui/globals.css");
  for (const type of SEARCH_GROUP_ORDER) assert.match(css, new RegExp(`\\.search-page \\.${type} \\{ --chip: var\\(--search-`), `${type} has a chip colour`);
  assert.doesNotMatch(css, /\.search-page \.(glossary|ruling|house-rule) \{/, "no selectors for retired group types");
  assert.match(css, /:root\[data-theme="dark"\] \.search-page \{ --search-place: color-mix\(in srgb, var\(--pf-blue\) 68%, var\(--pf-canvas\)\); \}/);
});
