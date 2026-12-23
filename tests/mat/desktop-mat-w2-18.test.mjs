// Design study W2-18: the desktop mat clean-up. The calls get a lane under the HUD rail instead of bubbles over the clash,
// the HUD's headline is the fighter (who plays it is the small line), and a Defense or Reaction window raises the hand only
// when a card in it can answer. Presentation only: no rule is decided here, and nothing new animates or uses will-change.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("on a tall desktop table the calls sit in a lane the combat column keeps free, one row, up to two lines each", () => {
  const css = read("app/mat/commentary-desk.css");
  const query = "@media (min-width: 1101px) and (min-height: 1000px)";
  const lane = css.slice(css.indexOf(query));
  assert.match(css, /@media \(min-width: 1101px\) and \(min-height: 1000px\)[,\s{]/, "only where the stage has the height to spare");
  assert.match(lane.slice(0, lane.indexOf("{")), /\(orientation: portrait\) and \(min-height: 1100px\)/, "an upright tablet tall enough shares the lane");
  assert.match(lane, /\.combat-stage-column \{ --commentary-lane: 54px; padding-top: var\(--commentary-lane\); \}/);
  assert.match(lane, /\.commentary-chyron \{ top: 0; left: 0; right: 0; height: var\(--commentary-lane\);/);
  assert.match(lane, /\.commentary-line \{ grid-row: 1;/, "both calls share the lane's one row, whichever arrives first");
  assert.match(lane, /-webkit-line-clamp: 2; line-clamp: 2;/);
  assert.doesNotMatch(css, /will-change/, "no will-change (the speed lane's rule for filtered elements)");
  assert.match(read("app/mat/commentary-desk.tsx"), /role="log" aria-live="polite"/, "the whole call is still read out");
});

test("the HUD's headline is the fighter; the small line says who plays it, never repeating the name", () => {
  const hud = read("app/mat/mat-hud.tsx");
  assert.match(hud, /<span><small>\{hudKicker\(seat, side, title, kicker\)\}<\/small><\/span><b>\{seat\.character\.name\}<\/b>/);
  assert.match(hud, /import \{ hudKicker \} from "\.\/hud-kicker\.ts";/);
});

test("a Defense or Reaction window raises the hand only when a card in it can answer", () => {
  const table = read("app/mat/match-table.tsx");
  assert.match(table, /const \{ handOpen, setHandOpen, hoverHand \} = useHandRaise\(answering && human\.hand\.some\(handCardEnabled\)\);/);
  assert.match(table, /const handRaised = !over && \(handOpen \|\| Boolean\(selected\)\);/, "a selected card and Show hand still raise it");
  const hook = read("app/mat/use-hand-raise.ts");
  assert.match(hook, /useEffect\(\(\) => setHandOpen\(answerInHand\), \[answerInHand\]\);/);
  assert.match(hook, /setTimeout\(\(\) => setHandOpen\(answerInHand\), TUCK_AFTER_MS\)/, "leaving the hand tucks it back to the same rule");
  assert.match(hook, /const TUCK_AFTER_MS = 260;/);
  assert.doesNotMatch(table, /setHandOpen\(answering\)/);
});

test("the small line: just YOU on your side (SN-125), the computer's title, a boss, never the fighter twice", async () => {
  const { hudKicker } = await import("../../app/mat/hud-kicker.ts");
  const fighter = (name, isBoss = false) => ({ isBoss, character: { name } });
  assert.equal(hudKicker(fighter("Auntie Parry"), "player", "Eternal Inbox"), "YOU");
  assert.equal(hudKicker(fighter("Auntie Parry"), "player", "Eternal Inbox", "Thrifty Underdog"), "YOU", "no worn title after YOU: it read like a name");
  assert.equal(hudKicker(fighter("Sir Kixalot"), "ai", "COMPUTER"), "COMPUTER");
  assert.equal(hudKicker(fighter("Sir Kixalot"), "ai", "Dana", "OPPONENT"), "OPPONENT · Dana");
  assert.equal(hudKicker(fighter("The Nerfhammer", true), "ai", "The Nerfhammer"), "BOSS", "a boss whose title is its name");
});
