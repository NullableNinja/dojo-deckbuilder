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
  assert.match(read("app/shell/companion-app.tsx"), /<div className="orientation-band-actions action-pair"><button type="button" className="button primary"/);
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
