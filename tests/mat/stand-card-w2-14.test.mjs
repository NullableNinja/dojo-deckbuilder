// Design study W2-14 (MAT-6): the phone mat's stand card. It is anchored low, standing out of the fan, so the opponent's
// strip and the ring stay in sight; its 44px ‹ n of N › pager sits at its lower edge (kept: WCAG 2.5.1, the keyboard
// path); the damage preview is a ghost chunk on the HP bar of the fighter it hits, with the projection in the bar's own
// words and value text; and Read and To hand ride in the dock row, in thumb reach.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ghostValueWords, hpBarWords, hpGhost } from "../../app/mat/hp-ghost.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const fan = read("app/mat/phone-hand-fan.tsx");
const mat = read("app/mat/phone-mat.tsx");
const css = read("app/mat/phone-mat.css");
const portrait = css.slice(css.indexOf("@media (orientation: portrait) {"));

const line = (whose, hpBefore, hpAfter) => ({ whose, tone: "hit", amount: hpBefore - hpAfter, headline: "", detail: "", breakdown: "", hpBefore, hpAfter });

test("the ghost is the chunk the card would take off, on the bar of the fighter it hits", () => {
  assert.deepEqual(hpGhost(line("opponent", 30, 24), "ai", 30), { from: 80, width: 20, after: 24, lethal: false });
  assert.deepEqual(hpGhost(line("you", 25, 23), "player", 25), { from: 92, width: 8, after: 23, lethal: false });
  assert.equal(hpGhost(line("opponent", 30, 24), "player", 30), null, "an Attack never ghosts your own bar");
  assert.equal(hpGhost(line("you", 25, 25), "player", 25), null, "no chunk when nothing is lost");
  assert.equal(hpGhost({ ...line("opponent", 30, 24), hpBefore: null }, "ai", 30), null);
  assert.equal(hpGhost(null, "ai", 30), null);
  assert.deepEqual(hpGhost(line("opponent", 5, -3), "ai", 30), { from: 0, width: 16.67, after: 0, lethal: true }, "never below zero; a K.O.");
});

test("the HP bar draws the ghost and says the projection in words; a K.O. is louder", () => {
  assert.equal(hpBarWords(25, 25, null), "25/25", "one value while no card stands");
  assert.equal(hpBarWords(25, 25, { from: 92, width: 8, after: 23, lethal: false }), "25 → 23");
  assert.equal(hpBarWords(5, 30, { from: 0, width: 16.67, after: 0, lethal: true }), "5 → K.O.");
  assert.equal(ghostValueWords(null), "");
  assert.equal(ghostValueWords({ from: 92, width: 8, after: 23, lethal: false }), ", would drop to 23");
  assert.equal(ghostValueWords({ from: 0, width: 16.67, after: 0, lethal: true }), ", would drop to 0, K.O.");
  assert.match(mat, /\{ghost && <i className=\{`pm-hp-ghost\$\{ghost\.lethal \? " is-lethal" : ""\}`\} style=\{\{ left: `\$\{ghost\.from\}%`, width: `\$\{ghost\.width\}%` \}\} \/>\}/);
  assert.match(mat, /<strong className="pm-hp-value" aria-hidden="true">\{hpBarWords\(seat\.hp, seat\.maxHp, ghost\)\}<\/strong>/);
  assert.match(mat, /aria-valuetext=\{`\$\{hpValueText\(seat\.hp, seat\.maxHp\)\}\$\{ghostValueWords\(ghost\)\}`\}/);
  assert.match(css, /\.phone-mat \.pm-hp-ghost \{[^}]*repeating-linear-gradient/);
  assert.match(css, /\.phone-mat \.pm-hp-ghost\.is-lethal \{[^}]*background: var\(--pf-danger\);/, "a K.O. is solid danger, not stripes");
  assert.match(css, /\.phone-mat \.pm-hp:has\(> \.pm-hp-ghost\.is-lethal\) \+ \.pm-hp-value \{[^}]*color: var\(--pf-on-action\); background: var\(--pf-danger\);/, "the bar's words turn to the K.O. tag");
});

test("the floating preview chip is gone; its numbers ride in the hint", () => {
  assert.doesNotMatch(fan, /pm-stand-preview/);
  assert.match(fan, /\{preview && <small className="pm-stand-why">\{standPreviewWords\(preview\)\}<\/small>\}/);
  assert.match(fan, /const yours = preview\.whose === "you" \? hpText\(preview\) : null;/, "your own bar is under the card: a Defense says its projection in words");
});

test("the pager rides in the hand's top row, apart from the card, with 44px buttons (mat-clunky PR 1)", () => {
  assert.match(fan, /<div className="pm-stand-tools pm-stand-browse" role="group" aria-label="Browse hand">/);
  assert.match(read("app/mat/phone-stand.css"), /\.phone-mat \.pm-stand-tools \{ position: absolute; z-index: 32; top: 0;/);
  assert.match(css, /\.phone-mat \.pm-stand-browse button \{ min-width: 44px; min-height: 44px;/);
});

test("Read and To hand ride in the dock row; the stand keeps only the card", () => {
  assert.doesNotMatch(fan, /pm-stand-side|pm-stand-read|pm-stand-close/);
  assert.match(mat, /<button type="button" className="pm-dock-stand pm-dock-read" onClick=\{stand\.read\} aria-label=\{`Read all of \$\{stand\.name\}`\}>/);
  assert.match(mat, /<button type="button" className="pm-dock-stand pm-dock-back" onClick=\{stand\.back\} aria-label=\{`To hand: put \$\{stand\.name\} back in your hand`\}>/);
  assert.match(css, /\.phone-mat \.pm-dock-stand \{[^}]*min-width: 52px; min-height: 52px;/);
});

test("portrait stands the card above the hand, never over it; nothing filtered gets will-change", () => {
  assert.match(read("app/mat/phone-stand.css"), /@media \(orientation: portrait\) \{\n  \.phone-mat \.pm-hand > \.pm-stand \{ --pm-stand-w: min\(52vw, 200px, 22dvh\); bottom: calc\(100% \+ 4px\); \}/);
  assert.match(css, /\.phone-mat \.pm-stand-why \{ display: none;/, "landscape's stand stays as tall as it was");
  assert.match(portrait, /\.phone-mat \.pm-stand-why \{ display: block; \}/);
  assert.doesNotMatch(css, /will-change\s*:/);
});
