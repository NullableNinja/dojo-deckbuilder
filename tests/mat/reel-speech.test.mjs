// What a screen reader is told while Ringside or the Ladder plays a bout (A11Y-D26, the watched-Auto pass): one line a
// bout, not one a hit. At 1× (the default) every hit was read, up to 160 characters a second; at 2× and 4× the winner was
// never said and each round's last line was said twice with stale HP (app/mat/bout-reel.ts spokenLine).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spokenLine } from "../../app/mat/bout-reel.ts";

const fighters = [{ name: "Coupon Carl" }, { name: "Bento" }];
const cardName = (id) => id;
const hit = (round, attacker, damage, hp) => ({ kind: "attack", round, attacker, damage, zone: null, card: "Jab", reversal: false, blocked: false, hp, at: 0 });
const beats = [hit(1, 0, 2, [22, 20]), hit(1, 1, 1, [21, 20]), hit(2, 0, 20, [21, 0]), { kind: "finish", round: 2, winner: 0, reason: "knockout", hp: [21, 0] }];

test("a bout is told: who fights, each round's end score once, the winner once; never a single hit", () => {
  const told = [-1, 0, 1, 2, 3].map((index) => spokenLine(beats, index, fighters, cardName));
  assert.deepEqual(told, [
    "Coupon Carl versus Bento.",
    null,
    "End of round 1: Coupon Carl 21, Bento 20 HP.",
    null,
    "Bento hits the carpet. Coupon Carl wins.",
  ], "a hit mid-round says nothing; a round's last hit gives the score after it lands, once; the K.O. round ends in the winner");
});

test("a reel taken back from the player says so; a coaching break is told", () => {
  assert.equal(spokenLine(beats, -1, fighters, cardName, 3), "Handed back, round 3: your agent plays on.");
  const withBreak = [hit(1, 0, 2, [22, 20]), { kind: "break", round: 2, hp: [22, 20] }];
  assert.match(spokenLine(withBreak, 1, fighters, cardName), /Time out before round 2/);
});

test("the reel reads its one line; the per-beat caption speaks only in Step; a modal reel opens on its heading", () => {
  const reel = readFileSync(new URL("../../app/mat/bout-reel-dialog.tsx", import.meta.url), "utf8");
  assert.match(reel, /<p className="sr-only" aria-live="polite">\{stepping \? "" : spoken\}<\/p>/);
  assert.match(reel, /\[stampSaid, paidOff && payoffSentence\(paidOff\), beat\?\.kind === "finish" && closeAfterMs !== undefined && nextFightWords\(closeAfterMs\)\]/, "after the winner: the payoff, then when the next fight starts")
  assert.match(reel, /press any key or tap to stay/, "and how to stay (WCAG 2.2.1)");
  assert.match(reel, /setTimeout\(\(\) => \{ if \(!handled\.current\) onClose\(\); \}, closeAfterMs\)/, "a key or a tap in the reel holds the close");
  assert.match(reel, /<p className="bout-reel__caption" aria-live=\{stepping \? "polite" : "off"\}>/);
  assert.match(reel, /openModal\(dialog\);\n\s*headingRef\.current\?\.focus\(\{ preventScroll: true \}\);/, "never a toggle or a speed the player did not pick");
  assert.match(reel, /<h2 id=\{titleId\} ref=\{headingRef\} tabIndex=\{-1\}>/);
  assert.match(reel, /window\.setTimeout\(\(\) => \{ if \(!handled\.current\) onClose\(\); \}, closeAfterMs\)/, "a player who touched the reel keeps it (WCAG 2.2.1)");
});
