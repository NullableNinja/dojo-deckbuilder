// W1-28: the dock speaks plain words ("Start attacking →", "Done · Upgrade →", "End turn"),
// the rules terms stay in the phase help, and your own card's choice is not called a reaction.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isOwnChoice } from "../../app/mat/mat-view.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const parts = read("app/mat/mat-parts.tsx");
const phone = read("app/mat/phone-mat.tsx");

test("the dock buttons use the plain words", () => {
  assert.match(parts, /label: "Start attacking →"/);
  assert.match(parts, /"Done · Upgrade →"/);
  assert.match(parts, /label: "End turn"/);
  assert.match(parts, /END_TURN_WORDS = "End turn: Hide puts your hand away and draws a fresh one"/);
  assert.doesNotMatch(phone, /button\.id === "finish"/, "the phone dock no longer renames the finish button");
});

test("the phase help keeps the rules terms", () => {
  assert.match(phone, /"player-yell": "Attack, practice a Defense/);
  assert.match(phone, /"player-ascend": "Spend Focus in the Market/);
});

test("a choice your own card asks for is not a reaction", () => {
  const game = (kind) => ({ pendingChoice: kind ? { kind, playerId: 0 } : null });
  for (const kind of ["choice", "structured", "zone-choice", "hit-choice", "deck-look", "card-movement"]) assert.equal(isOwnChoice(game(kind)), true, kind);
  for (const kind of ["defense", "reaction", "reversal", "incoming-attack-choice"]) assert.equal(isOwnChoice(game(kind)), false, kind);
  assert.equal(isOwnChoice(game(null)), false);
});

test("every phase word on the mat goes through phaseWord", () => {
  assert.match(parts, /export const phaseWord = .*isOwnChoice\(game\) \? "CHOICE"/);
  assert.match(phone, /word=\{phaseWord\(game, phase\)\}/);
  assert.match(phone, /`Your \$\{word\.toLowerCase\(\)\}`/);
  for (const path of ["app/mat/match-table.tsx", "app/mat/mat-arena.tsx"]) assert.doesNotMatch(read(path), /PHASE_WORD\[phase\]/, path);
});
