// B1, the Replay page on a phone: one ember control in the viewer, readable portraits and seat lines, archive rows
// with faces and relative dates, a compact landscape hero, and the page's own styles kept out of the mat's chunk.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { relativeDay } from "../../app/replay/relative-day.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/replay/replay-page.tsx");
const css = read("app/replay/replay-page.css");
const viewer = page.slice(page.indexOf("function Viewer("), page.indexOf("function SeatFace("));

test("relative dates: calendar days in the player's zone, then a short date", () => {
  const now = new Date(2026, 11, 14, 15, 0);
  assert.equal(relativeDay(new Date(2026, 11, 14, 0, 5).toISOString(), now), "Today");
  assert.equal(relativeDay(new Date(2026, 11, 13, 23, 55).toISOString(), now), "Yesterday", "a calendar day, not 24 hours");
  assert.equal(relativeDay(new Date(2026, 11, 9, 19).toISOString(), now), "5 days ago");
  assert.equal(relativeDay(new Date(2026, 11, 2).toISOString(), now), new Date(2026, 11, 2).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  assert.match(relativeDay(new Date(2025, 10, 2).toISOString(), now), /2025/, "another year names it");
  assert.equal(relativeDay("not a date", now), "", "never Invalid Date");
  assert.equal(relativeDay(new Date(2026, 11, 15).toISOString(), now), "Today", "a clock a little ahead is still today");
});

test("the viewer has one ember control: the transport's Play", () => {
  assert.doesNotMatch(viewer, /button primary/, "Watch is no longer a primary button");
  assert.match(page, /className="replay-reel-button"[^>]*aria-label=\{index === 0 \? "Watch as a reel"/, "it is a ghost inside the transport");
  const ember = css.split("\n").filter((line) => /background: var\(--pf-action\)/.test(line));
  assert.deepEqual(ember.map((line) => line.trim().split(" {")[0]), [".replay-transport button.is-play"]);
  assert.doesNotMatch(css, /accent-color: var\(--pf-action\)/, "the scrubber is not ember either");
});

test("Practice and Speed come before the transport in reading order; the reel button after the scrubber", () => {
  const at = (needle) => { const found = viewer.indexOf(needle); assert.ok(found >= 0, needle); return found; };
  assert.ok(at('className="replay-actions"') < at('className="replay-speed"') && at('className="replay-speed"') < at("<ReplayTransport "));
  const transport = page.slice(page.indexOf("function ReplayTransport("), page.indexOf("function Viewer("));
  assert.ok(transport.indexOf('className="replay-scrub"') < transport.indexOf('className="replay-reel-button"'));
});

test("phone portraits are 72px or more and the seat line fits instead of clipping", () => {
  assert.match(css, /\.replay-portrait \{ width: clamp\(72px, 24vw, 120px\); max-width: 100%; \}/);
  assert.doesNotMatch(css, /text-overflow: ellipsis/, "no part of a seat line is cut off");
  assert.match(page, /<small><span>\{seat\.hp\}\/\{seat\.maxHp\}<span className="replay-seat-unit"> HP<\/span><\/span> <span>· \{seat\.belt\}<span className="replay-seat-unit"> Belt<\/span><\/span><span className="replay-seat-xp"> · \{seat\.xp\} XP<\/span><\/small>/,
    "HP and Belt are each one unbreakable piece, so a narrow seat wraps between them");
  assert.match(css, /\.replay-seat small > span \{ white-space: nowrap; \}/);
  assert.match(css, /\.replay-seat-unit, \.replay-seat-xp \{ display: none; \}/, "phones read 25/25 · White");
  assert.match(page, /aria-label=\{`\$\{seat\.name\}: \$\{seat\.hp\} of \$\{seat\.maxHp\} HP, \$\{seat\.belt\} Belt, \$\{seat\.xp\} XP`\}/, "the seat's label names all three, which phones shorten");
});

test("the selected looks use the blue line and fill, which hold in dark mode too", () => {
  assert.doesNotMatch(css, /var\(--pf-blue\)/, "--pf-blue is a light grey at night");
  assert.equal(css.match(/border-color: var\(--pf-blue-line\); background: var\(--pf-blue-fill\)/g)?.length, 2, "bookmarks and speed");
});

test("archive rows carry both fighters' faces and a relative date", () => {
  assert.match(page, /<span className="replay-faces" aria-hidden="true"><SeatFace catalogId=\{match\.fighters\[match\.human\]\} \/>/);
  assert.match(page, /<time dateTime=\{match\.at\}>\{relativeDay\(match\.at\)\}<\/time>/);
  assert.match(css, /\.replay-face \{[^}]*width: 40px; height: 40px;/);
  assert.match(css, /\.replay-faces \{ grid-column: 1; grid-row: 2; [^}]*\}/, "the faces stack under the stamp, so the names keep their column");
  assert.match(css, /\.replay-result \{ grid-column: 1; grid-row: 1; /);
});

test("the compact hero is a landscape-phone rule scoped to Replay, and the page's styles load with the page only", () => {
  const query = "@media (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)";
  assert.ok(css.includes(query), "the same sideways-phone guard as the shell's W2-02");
  const landscape = css.slice(css.indexOf(query));
  const rules = landscape.slice(landscape.indexOf("{") + 1, landscape.indexOf("\n  }")).trim().split("\n").map((line) => line.trim());
  assert.ok(rules.length >= 2 && rules.every((line) => line.startsWith(".replay-page")), "every rule in it starts at .replay-page");
  assert.doesNotMatch(landscape.slice(0, landscape.indexOf("\n  }")), /h1/, "W2-02 in globals already hides the title");
  assert.match(page, /import "\.\/replay-page\.css";/);
  assert.doesNotMatch(read("app/replay/incident-report-ui.tsx"), /replay-page\.css/, "the match result never loads it");
  assert.doesNotMatch(read("app/replay/incident-report.css"), /\.replay-(stage|transport|archive|seat)\b/, "nothing of the page is left in the shared file");
});
