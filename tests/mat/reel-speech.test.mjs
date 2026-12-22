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
  assert.match(reel, /<p className="bout-reel__caption" aria-live=\{stepping \? "polite" : "off"\}>/);
  assert.match(reel, /openModal\(dialog\);\n\s*headingRef\.current\?\.focus\(\{ preventScroll: true \}\);/, "never a toggle or a speed the player did not pick");
  assert.match(reel, /<h2 id=\{titleId\} ref=\{headingRef\} tabIndex=\{-1\}>/);
});

test("an Auto-continue reel closes itself unless the player chose to stay: Stay, or their own Tab inside it (WCAG 2.2.1)", () => {
  const reel = readFileSync(new URL("../../app/mat/bout-reel-dialog.tsx", import.meta.url), "utf8");
  const close = readFileSync(new URL("../../app/mat/reel-auto-close.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(reel, /onPointerDownCapture|onKeyDownCapture/, "a tap, a scroll or the reel's own controls never hold it");
  assert.match(reel, /useAutoClose\(\{ reel: dialogRef, heading: headingRef, finish: finishRef \}, stamped && !onBreak, closeAfterMs, onClose\)/);
  assert.match(close, /if \(!stayRef\.current && !keyboardHolds\(reel\.current, heading\.current, tabbedTo\.current\)\) \{ onClose\(\); return; \}/);
  assert.match(close, /active === tabbedTo/, "only focus the player moved with Tab, never the reel's own (heading, Carry on)");
  assert.match(close, /PLAYS_ON = "\.bout-reel__ticker, \.bout-reel__speeds, \.bout-reel__skip, \.finish-it__choice"/, "Skip, speed, Let it play and Stop-after never hold it");
  assert.match(close, /aria-pressed=\{stay\} onClick=\{toggleStay\}>Stay</, "a Stay toggle any player can press");
  assert.match(close, /useEffect\(\(\) => \{ if \(paused\) finish\.current\?\.scrollIntoView\(\{ block: "nearest" \}\); \}, \[paused, finish\]\);/, "held, Carry on comes into view once the Paused line is drawn");
  assert.match(close, /role="status">\{paused \? `Paused · \$\{finishLabel\} when you're ready\.` : ""\}/, "and the reel says Paused once");
  assert.match(close, /Next fight in \$\{seconds\} .*\. Press Stay to stay\./, "the notice says how to stay");
  assert.match(close, /if \(!stayRef\.current\) setNotice\(/, "written once, in its own region, never once the player stays");
  assert.match(reel, /\[stampSaid, paidOff && payoffSentence\(paidOff\)\]\.filter\(Boolean\)\.join\(" "\)/, "the payoff sentence's region holds the payoff alone");
});
