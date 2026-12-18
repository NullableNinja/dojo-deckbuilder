// The phone mat's fighter strips, compacted (docs/decisions/mobile-mat-hud-compact.md, Mobile-28/29): a 44px head row
// (portrait | name over HP and Focus | Stats), one row of stats, statuses and the hand count or Combos, then the meter;
// and the Boss ladder as a three-step strip. Nothing is dropped: every value is still on the strip or one tap away.
// Arena heights per mode were measured in a browser and are in the PR.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const css = read("app/mat/phone-mat.css");
const mat = read("app/mat/phone-mat.tsx");
const hud = mat.slice(mat.indexOf("function PhoneHud("), mat.indexOf("function PhoneOpponentRail("));

test("a strip is a 44px head row, one stats row and the meter, in portrait and sideways alike", () => {
  assert.match(css, /\.phone-mat \.pm-hud \{[^}]*grid-template-columns: 44px minmax\(0, 1fr\) auto 44px; grid-template-areas: "portrait name name stats" "portrait hp side stats" "row row row row"/);
  assert.doesNotMatch(css, /"row row side"/, "sideways no longer keeps a tall side column");
  assert.match(css, /\.phone-mat \.pm-stat-glossary-trigger \{ grid-area: stats;[^}]*min-width: 44px; min-height: 44px;/);
});

test("every value stays on the strip: HP, Focus, ATK/DEF/SPD, gear, statuses, the hand count or Combos, the meter", () => {
  for (const piece of [/<strong>\{seat\.hp\}\/\{seat\.maxHp\} HP<\/strong>/, /className="pm-focus"[^>]*><StatGlyph stat="FP" \/><span>\{seat\.focus\}<\/span><small>FOCUS<\/small>/,
    /\["ATK", stats\.atk\], \["DEF", stats\.def\], \["SPD", stats\.speed\]/, /pm-stat--gear/, /className="pm-status"/, /<MomentumMeter game=\{game\} seat=\{seat\} compact \/>/]) assert.match(hud, piece);
  const row = hud.slice(hud.indexOf('<div className="pm-hud-row">'), hud.indexOf("<MomentumMeter"));
  assert.match(row, /className="pm-their-hand" aria-label=\{`\$\{seat\.hand\.length\} cards in hand`\}/);
  assert.match(row, /<ComboChip game=\{game\} seat=\{seat\} onOpen=\{onCombos\} className="pm-combos" \/>/);
});

test("Focus is a compact brass chip beside HP, still glyph, number and label", () => {
  assert.match(css, /\.phone-mat \.pm-focus \{ display: flex; align-items: center; gap: 3px;/);
  assert.match(css, /\.phone-mat \.pm-focus span \{ font: 400 17px\/1 var\(--pf-display\); \}/);
});

test("on the phone mat the Boss ladder is the three-step strip; its title and filing line stay for screen readers", () => {
  const brief = read("app/play/boss-run-brief.css");
  assert.match(brief, /\.phone-mat \.boss-run-brief > :is\(b, p\) \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
  assert.match(brief, /\.phone-mat \.boss-run-brief li span, \.phone-mat \.boss-run-brief li small \{[^}]*font-size: 12px;/);
});
