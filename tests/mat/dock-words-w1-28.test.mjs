// Design study W1-28 (re-score plan M2): the mat dock speaks the tabs' words (Prep · Attack · Upgrade), not the rules'
// phase names. "Start attacking →" leaves Initiate, "Done · Upgrade →" leaves Yell, "End turn" finishes Ascend; the rules
// terms stay in the phase help. The tours, the first-turn drill and the Story Mode measure say the same words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIRST_TURN } from "../../app/learn/first-turn-drill-state.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const OLD = /Proceed to (Yell|Ascend)|Skip · Ascend|Finish turn/;

test("the dock's three phase buttons use the tabs' words", () => {
  const parts = read("app/mat/mat-parts.tsx");
  assert.match(parts, /id: "to-yell", label: "Start attacking →"/);
  assert.match(parts, /id: "to-ascend", label: "Done · Upgrade →"/);
  assert.match(parts, /id: "finish", label: "End turn"/);
  assert.match(parts, /"Nothing to equip · Start attacking →"/, "the idle coach line names the button, it never auto-advances");
  assert.match(read("app/mat/mat-ascend-desk.tsx"), /onClick=\{finish\}>End turn<\/button>/);
  assert.match(read("app/mat/phone-desk.tsx"), /\{promote \? "End turn without promoting" : "End turn"\}/);
  for (const file of ["app/mat/mat-parts.tsx", "app/mat/phone-mat.tsx", "app/mat/phone-desk.tsx", "app/mat/mat-ascend-desk.tsx", "app/mat/phone-decisions.ts", "app/learn/first-turn-drill.tsx"]) {
    assert.doesNotMatch(read(file), OLD, file);
  }
});

test("the rules' phase names stay in the phase help", () => {
  const help = read("app/mat/phone-mat.tsx");
  assert.match(help, /"player-initiate": "Prepare your fighter\. Tag before equipping, then move on to Yell when ready\."/);
  assert.match(help, /\{ phase: "player-ascend", label: "Ascend", short: "Upgrade" \}/);
});

test("the tours, the drill and the Story Mode measure say the dock's words", () => {
  for (const file of ["content/tours/first-match.json", "content/tours/first-match-second-printing.json"]) {
    const tour = read(file);
    assert.doesNotMatch(tour, OLD, file);
    assert.match(tour, /press Start attacking\./, file);
    assert.match(tour, /Press Done · Upgrade to go shopping\./, file);
    assert.match(tour, /Press End turn\. Hide puts/, file);
  }
  assert.deepEqual(FIRST_TURN.map((step) => step.action), ["Start attacking →", "Play Basic Jab", "Done · Upgrade →"], "the drill's buttons are the dock's");
  assert.match(read("scripts/story/measure-story-mode.mjs"), /matPhaseButton: \/\^Start attacking\//);
});

test("End turn reads the same on the phone dock and the desk; the phone dock no longer renames it", async () => {
  const parts = read("app/mat/mat-parts.tsx");
  assert.match(parts, /END_TURN_WORDS = "End turn: Hide puts your hand away and draws a fresh one"/);
  assert.match(parts, /id: "finish", label: "End turn", ariaLabel: END_TURN_WORDS/);
  assert.match(read("app/mat/mat-ascend-desk.tsx"), /aria-label=\{END_TURN_WORDS\} onClick=\{finish\}>End turn</);
  assert.doesNotMatch(read("app/mat/phone-mat.tsx"), /button\.id === "finish"/);
  assert.match(read("app/mat/phone-decisions.ts"), /"Upgrade or end the turn"/);
});

test("a choice your own card asks for reads CHOICE, not REACTION; matPhase is unchanged", async () => {
  const { isOwnChoice } = await import("../../app/mat/mat-view.ts");
  const game = (kind) => ({ pendingChoice: kind ? { kind, playerId: 0 } : null });
  for (const kind of ["choice", "structured", "zone-choice", "hit-choice", "deck-look", "card-movement"]) assert.equal(isOwnChoice(game(kind)), true, kind);
  for (const kind of ["defense", "reaction", "reversal", "incoming-attack-choice"]) assert.equal(isOwnChoice(game(kind)), false, kind);
  assert.equal(isOwnChoice(game(null)), false);
  assert.match(read("app/mat/mat-parts.tsx"), /export const phaseWord = .*isOwnChoice\(game\) \? "CHOICE"/);
  const phone = read("app/mat/phone-mat.tsx");
  assert.match(phone, /word=\{phaseWord\(game, phase\)\}/);
  assert.match(phone, /`Your \$\{word\.toLowerCase\(\)\}`/);
  for (const path of ["app/mat/match-table.tsx", "app/mat/mat-arena.tsx"]) assert.doesNotMatch(read(path), /PHASE_WORD\[phase\]/, path);
});
