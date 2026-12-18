// Design study W2-14 (MAT-6): the phone mat's stand card. It is anchored low, standing out of the fan, so the opponent's
// strip and the ring stay in sight; its 44px ‹ n of N › pager sits at its lower edge (kept: WCAG 2.5.1, the keyboard
// path); the damage preview is a ghost chunk on the HP bar of the fighter it hits, with the projection in the bar's own
// words and value text; and Read and To hand ride in the dock row, in thumb reach.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hpGhost } from "../../app/mat/hp-ghost.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const fan = read("app/mat/phone-hand-fan.tsx");
const mat = read("app/mat/phone-mat.tsx");
const css = read("app/mat/phone-mat.css");
const portrait = css.slice(css.indexOf("@media (orientation: portrait) {"));

const line = (whose, hpBefore, hpAfter) => ({ whose, tone: "hit", amount: hpBefore - hpAfter, headline: "", detail: "", breakdown: "", hpBefore, hpAfter });

test("the ghost is the chunk the card would take off, on the bar of the fighter it hits", () => {
  assert.deepEqual(hpGhost(line("opponent", 30, 24), "ai", 30), { from: 80, width: 20, after: 24 });
  assert.deepEqual(hpGhost(line("you", 25, 23), "player", 25), { from: 92, width: 8, after: 23 });
  assert.equal(hpGhost(line("opponent", 30, 24), "player", 30), null, "an Attack never ghosts your own bar");
  assert.equal(hpGhost(line("you", 25, 25), "player", 25), null, "no chunk when nothing is lost");
  assert.equal(hpGhost({ ...line("opponent", 30, 24), hpBefore: null }, "ai", 30), null);
  assert.equal(hpGhost(null, "ai", 30), null);
  assert.deepEqual(hpGhost(line("opponent", 5, -3), "ai", 30), { from: 0, width: 16.67, after: 0 }, "never below zero");
});

test("the HP bar draws the ghost and says the projection in words", () => {
  assert.match(mat, /\{ghost && <i className="pm-hp-ghost" style=\{\{ left: `\$\{ghost\.from\}%`, width: `\$\{ghost\.width\}%` \}\} \/>\}/);
  assert.match(mat, /<strong>\{ghost \? `\$\{seat\.hp\} → \$\{ghost\.after\}` : `\$\{seat\.hp\}\/\$\{seat\.maxHp\}`\} HP<\/strong>/);
  assert.match(mat, /aria-valuetext=\{`\$\{hpValueText\(seat\.hp, seat\.maxHp\)\}\$\{ghost \? `, would drop to \$\{ghost\.after\}` : ""\}`\}/);
  assert.match(css, /\.phone-mat \.pm-hp-ghost \{[^}]*repeating-linear-gradient/);
});

test("the floating preview chip is gone; its numbers ride in the hint", () => {
  assert.doesNotMatch(fan, /pm-stand-preview/);
  assert.match(fan, /\{preview && <small className="pm-stand-why">\{standPreviewWords\(preview\)\}<\/small>\}/);
  assert.match(fan, /const yours = preview\.whose === "you" \? hpText\(preview\) : null;/, "your own bar is under the card: a Defense says its projection in words");
});

test("the pager sits at the card's lower edge with 44px buttons", () => {
  const row = fan.indexOf('<div className="pm-stand-row">');
  const browse = fan.indexOf('<div className="pm-stand-browse" role="group" aria-label="Browse hand">');
  assert.ok(row > 0 && browse > row, "the pager follows the card");
  assert.match(css, /\.phone-mat \.pm-stand-browse button \{ min-width: 44px; min-height: 44px;/);
});

test("Read and To hand ride in the dock row; the stand keeps only the card", () => {
  assert.doesNotMatch(fan, /pm-stand-side|pm-stand-read|pm-stand-close/);
  assert.match(mat, /<button type="button" className="pm-dock-stand pm-dock-read" onClick=\{stand\.read\} aria-label=\{`Read all of \$\{stand\.name\}`\}>/);
  assert.match(mat, /<button type="button" className="pm-dock-stand pm-dock-back" onClick=\{stand\.back\} aria-label=\{`Put \$\{stand\.name\} back in your hand`\}>/);
  assert.match(css, /\.phone-mat \.pm-dock-stand \{[^}]*min-width: 52px; min-height: 52px;/);
});

test("portrait anchors the stand low; nothing filtered gets will-change", () => {
  assert.match(portrait, /\.phone-mat \.pm-stand \{ bottom: 8px; \}/);
  assert.match(css, /\.phone-mat \.pm-stand-why \{ display: none;/, "landscape's stand stays as tall as it was");
  assert.match(portrait, /\.phone-mat \.pm-stand-why \{ display: block; \}/);
  assert.doesNotMatch(css, /will-change\s*:/);
});
