// Mat clarity from the new-player pass (docs/qa/new-player-30min.md rows 4 and 15): one name per phase on the mat (the
// tabs' Prep · Attack · Upgrade, with the rules term once), and turn labels that match whose turn it is.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { phoneDecision } from "../../app/mat/phone-decisions.ts";

const read = (path) => readFileSync(path, "utf8");
const base = { phase: "defense-window", viewer: 0, actor: "Your fighter", ownsDecision: true, selectedName: null, damage: null, pending: { kind: "defense", playerId: 0, zone: "Low", options: [] } };

test("a Defense on the opponent's turn is your answer, not your move; your own turn is your move", () => {
  assert.equal(phoneDecision({ ...base, game: { activePlayer: 1 } }).owner, "Your answer");
  assert.equal(phoneDecision({ ...base, game: { activePlayer: 0 }, phase: "player-yell", pending: null }).owner, "Your move");
});

test("the dock line no longer says Manual under the AUTO button (Auto shows its own state)", () => {
  const phone = read("app/mat/phone-mat.tsx");
  assert.doesNotMatch(phone, /Manual/);
  assert.match(phone, /<small>· Round \{game\.round\}<\/small>/);
});

test("one name per phase: PREP, ATTACK, UPGRADE on the mat; the rules term once in the explainer and in aria (PHASE_HELP is unchanged: tests/mat/dock-words-w1-28.test.mjs)", () => {
  const parts = read("app/mat/mat-parts.tsx");
  assert.match(parts, /"player-initiate": "PREP", "player-yell": "ATTACK", "player-ascend": "UPGRADE"/);
  assert.match(parts, /label: "Upgrade desk"/);
  assert.doesNotMatch(parts + read("app/mat/phone-desk.tsx") + read("app/mat/mat-ascend-desk.tsx"), /Ascend desk|Ascend Desk|"Ascend review/, "the desk is the Upgrade desk");
  const phone = read("app/mat/phone-mat.tsx");
  assert.match(phone, /return step \? `\$\{step\.short\} \(\$\{step\.label\}\)` : PHASE_WORD\[phase\]/, "the explainer reads 'Attack (Yell)'");
  assert.match(phone, /aria-label=\{`Explain \$\{step\.label\}`\}/, "the rules term stays in the screen-reader label");
  for (const tour of ["content/tours/first-match.json", "content/tours/first-match-second-printing.json"]) assert.doesNotMatch(read(tour), /Ascend desk/, tour);
});
