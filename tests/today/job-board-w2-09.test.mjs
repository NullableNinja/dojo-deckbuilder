// Design study W2-09: the Job Board shows what it pays. The hero's tally names the full-board bonus as content/packs.json
// writes it (it changes from a Ticket Stub to a Booster Ticket in the economy lane: never hardcoded), and the punch card
// is an always-visible ten-hole strip outside the records fold.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FULL_BOARD_BONUS, grantWords, PUNCH_PRIZE } from "../../app/today/job-pay.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/today/job-board-page.tsx");

test("the hero says what a full board pays, read from content and never written into the page", () => {
  assert.ok(Object.keys(FULL_BOARD_BONUS).length, "the full-board rule pays something today");
  assert.match(page, /<small className="jobs-full-board">Full board: \{grantWords\(FULL_BOARD_BONUS\)\}<\/small>/);
  const words = grantWords(FULL_BOARD_BONUS);
  assert.ok(!page.includes(words), `the page never spells out "${words}" itself`);
  assert.doesNotMatch(page, /Ticket Stub|Booster Ticket/, "no reward name is hardcoded");
});

test("the punch card is a ten-hole strip in the hero, always visible, with the prize from content", () => {
  const hero = page.slice(page.indexOf('<header className="page-hero">'), page.indexOf("</header>"));
  assert.match(hero, /<PunchStrip progress=\{progress\} \/>/, "in the hero, not in a fold");
  assert.match(page, /Array\.from\(\{ length: PUNCHES_PER_CARD \}/);
  assert.match(page, /full card: \{grantWords\(PUNCH_PRIZE, "a prize"\)\}/);
  assert.ok(Object.keys(PUNCH_PRIZE).length);
  const records = page.slice(page.indexOf("function JobRecords"), page.indexOf("export default function JobBoardPage"));
  assert.doesNotMatch(records, /PUNCHES_PER_CARD/, "the records fold no longer repeats the punch card");
});

test("rows fill the panel and \"Taking jobs as\" is framed at every width", () => {
  const css = read("app/today/job-board.css");
  assert.doesNotMatch(css, /\.jobs-board \{[^}]*max-width/, "the board has no width cap of its own");
  assert.match(css, /^\.jobs-fighter \{ display: grid; grid-template-columns: auto minmax\(0, 1fr\);[^}]*border: 1px solid var\(--pf-line-strong\);/m, "framed outside any media query");
  assert.match(css, /\.job-row-actions \{[^}]*gap: 10px;/, "a wider gap before Swap");
  const block = css.slice(css.indexOf("/* W2-09: what the board pays"), css.indexOf(".jobs-fighter {")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(block, /#[0-9a-f]{3,6}\b|rgb\(|green/i, "tokens only, no green");
});
