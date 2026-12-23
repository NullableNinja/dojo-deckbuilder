// When the focused control leaves the mat (A11Y-D36), focus goes back. A closed sheet returns it to the control it
// opened over. After a play, while it is still your turn, the next card in the hand takes it (the played card's place,
// or the one before when the last card went), so a keyboard player keeps their place. An empty hand, a passed turn
// or any other step hands it to the mat's turn heading. Never <body>. A focus the player has stays.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { focusReturnTarget } from "../../app/mat/mat-focus-keeper.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const body = { id: "body" };
const control = (name, shown = true, connected = true) => ({ name, isConnected: connected, getClientRects: () => (shown ? [{}] : []) });
const heading = control("heading");
const hand = ["a", "b", "c"].map((name) => control(name));
const dropped = { active: body, body, heading };

test("a closed sheet hands focus back to its opener while it is on the mat", () => {
  const opener = control("opener");
  assert.equal(focusReturnTarget({ ...dropped, opener, hand, played: null, yourTurn: true }), opener);
  assert.equal(focusReturnTarget({ ...dropped, opener, hand, played: 1, yourTurn: true, active: null }), opener);
});

test("after a play on your turn, the card now in the played card's place takes focus", () => {
  assert.equal(focusReturnTarget({ ...dropped, opener: null, hand, played: 1, yourTurn: true }).name, "b");
  assert.equal(focusReturnTarget({ ...dropped, opener: control("gone", true, false), hand, played: 0, yourTurn: true }).name, "a", "an opener that left does not count");
});

test("the last card played: the one before it takes focus", () => {
  assert.equal(focusReturnTarget({ ...dropped, opener: null, hand, played: 3, yourTurn: true }).name, "c");
  assert.equal(focusReturnTarget({ ...dropped, opener: null, hand: hand.slice(0, 1), played: 4, yourTurn: true }).name, "a");
});

test("an empty hand, a passed turn or a step that was not a play: the turn heading", () => {
  assert.equal(focusReturnTarget({ ...dropped, opener: null, hand: [], played: 0, yourTurn: true }), heading);
  assert.equal(focusReturnTarget({ ...dropped, opener: null, hand, played: 1, yourTurn: false }), heading);
  assert.equal(focusReturnTarget({ ...dropped, opener: null, hand, played: null, yourTurn: true }), heading);
  assert.equal(focusReturnTarget({ ...dropped, opener: body, hand, played: null, yourTurn: true }), heading, "a sheet opened over <body>");
  assert.equal(focusReturnTarget({ ...dropped, opener: null, hand: [control("hidden", false)], played: 0, yourTurn: true }), heading, "a card not on screen is skipped");
});

test("a focus the player still has (the next sheet's first button) is never moved", () => {
  assert.equal(focusReturnTarget({ opener: control("opener"), hand, played: 1, yourTurn: true, heading, active: { id: "next sheet" }, body }), null);
});

test("the mat keeps it for every sheet and step, 'your turn' being the seat the game waits on (an answer window too); hand cards on both mats are marked for it", () => {
  assert.match(read("app/mat/match-table.tsx"), /const headingRef = useMatFocusKeeper\(useHeadingFocusAfterRestart\(.*\), \(game\.pendingChoice\?\.playerId \?\? game\.activePlayer\) === HUMAN && !over\);/);
  assert.match(read("app/mat/phone-hand-card.tsx"), /className=\{`pm-card pm-card--\$\{cardKind\(card\)\}`\} data-card-id=\{card\.id\} data-hand-card=""/);
  assert.match(read("app/mat/mat-hand-fan.tsx"), /className="qd-hand-card-face" data-hand-card=""/);
  assert.doesNotMatch(read("app/mat/mat-choice-dialog.tsx"), /useFocusReturnOnClose/, "one keeper, not one per sheet");
});
