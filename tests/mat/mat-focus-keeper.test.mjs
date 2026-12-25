// When the focused control leaves the mat (A11Y-D36), focus goes back. A closed sheet returns it to the control it
// opened over. After a play, while it is still your turn, the next card in the hand takes it (the played card's place,
// or the one before when the last card went), so a keyboard player keeps their place. An empty hand, a passed turn
// or any other step hands it to the mat's turn heading. A control that goes from a sheet still open (a card bought in
// the Upgrade desk) leaves focus in that sheet. Never <body>. A focus the player has, or moved off the mat, stays.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { closeControl, focusReturnTarget, keepsHandPlace, movedOffByPlayer, roleClass, sheetFallback, slotTarget } from "../../app/mat/mat-focus-keeper.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const body = { id: "body" };
const control = (name, shown = true, connected = true) => ({ name, isConnected: connected, getClientRects: () => (shown ? [{}] : []) });
const heading = control("heading");
const hand = ["a", "b", "c"].map((name) => control(name));
const dropped = { active: body, body, heading, openSheet: null };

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
  assert.match(read("app/mat/mat-focus-keeper.ts"), /querySelectorAll<HTMLElement>\(HAND_CARD\)\]\.filter\(\(card\) => !card\.closest\(SHEET\)\)/, "the Upgrade desk's Market cards are not the hand");
});

test("a control that goes from a sheet still open keeps focus in that sheet, not behind it on the opener", () => {
  const desk = control("open desk"), opener = control("More");
  assert.equal(focusReturnTarget({ ...dropped, openSheet: desk, opener, hand, played: 1, yourTurn: true }), desk);
  assert.equal(focusReturnTarget({ ...dropped, openSheet: control("closed", true, false), opener, hand, played: null, yourTurn: true }), opener, "a sheet that has gone does not count");
});

test("focus the player moved off the mat (a tap on blank paper) is theirs: the keeper forgets the control", () => {
  const button = control("dock button");
  assert.equal(movedOffByPlayer({ target: button, related: null, active: body, body }), true);
  assert.equal(movedOffByPlayer({ target: control("removed", true, false), related: null, active: body, body }), false, "a control that left the page is the keeper's to handle");
  assert.equal(movedOffByPlayer({ target: button, related: control("next"), active: body, body }), false, "focus moved to another control");
  assert.equal(movedOffByPlayer({ target: button, related: null, active: control("elsewhere"), body }), false);
});

test("the hand's place is kept on the way to a play, and forgotten once focus goes elsewhere", () => {
  const element = (selector, inSheet = false) => ({ matches: (query) => query.split(",").map((part) => part.trim()).includes(selector), closest: () => (inSheet ? {} : null) });
  assert.equal(keepsHandPlace(element("[data-hand-card]")), true, "another hand card");
  assert.equal(keepsHandPlace(element('[data-tour="dock-use"]')), true, "the dock's Play button: card, Enter, Play, Enter");
  assert.equal(keepsHandPlace(element("button", true)), true, "a sheet the play opened");
  assert.equal(keepsHandPlace(element('[data-tour="dock-to-ascend"]')), false, "another dock step");
  assert.equal(keepsHandPlace(element("button")), false, "any other control: a later discard must not land on a hand card");
});

test("a control that goes from an open sheet: its peer now in that slot takes focus (a Market card after a buy)", () => {
  const slots = ["a", "b", "c"].map((name) => ({ name, disabled: false }));
  assert.equal(slotTarget(slots, 1).name, "b", "the card that took the bought card's slot");
  assert.equal(slotTarget(slots, 3).name, "c", "the bought card was last: the one before");
  const blocked = [{ name: "a", disabled: false }, { name: "b", disabled: true }, { name: "c", disabled: false }];
  assert.equal(slotTarget(blocked, 1).name, "c", "with nothing else in its slot, a card out of reach passes to the nearest one after it");
  assert.equal(slotTarget([{ name: "a", disabled: false }, { name: "b", disabled: true }], 1).name, "a", "then the nearest before it");
  assert.equal(slotTarget([{ name: "a", disabled: true }], 0), null, "none can take focus");
  assert.equal(slotTarget([], 0), null, "the Market is empty");
});

test("with no peer left, the sheet's Close control takes focus", () => {
  const button = (label, text = "") => ({ getAttribute: (name) => (name === "aria-label" ? label : null), textContent: text });
  assert.equal(closeControl([button(null, "Buy"), button("Close the Upgrade desk", "×"), button(null, "Next")]).getAttribute("aria-label"), "Close the Upgrade desk");
  assert.equal(closeControl([button(null, "Close")]).textContent, "Close");
  assert.equal(closeControl([button(null, "Buy")]), null);
});

test("in a sheet still open: the peer in the slot, else Close, else its first enabled button, else the sheet itself", () => {
  const button = (name, { disabled = false, label = null } = {}) => ({ name, disabled, getAttribute: (key) => (key === "aria-label" ? label : null), textContent: name });
  const sheet = { name: "sheet" };
  const peers = [button("card a"), button("card b")];
  assert.equal(sheetFallback({ peers, place: 1, buttons: [button("Close", { label: "Close the desk" }), ...peers], sheet }).name, "card b");
  assert.equal(sheetFallback({ peers: [], place: 0, buttons: [button("Undo", { disabled: true }), button("×", { label: "Close the desk" })], sheet }).name, "×");
  assert.equal(sheetFallback({ peers: [], place: 0, buttons: [button("Undo", { disabled: true }), button("Done")], sheet }).name, "Done", "no tabindex and no Close (a decision sheet): its first enabled button");
  assert.equal(sheetFallback({ peers: [], place: 0, buttons: [button("Undo", { disabled: true })], sheet }), sheet, "nothing can take focus: the sheet");
});

test("peers match on their role class, not on state classes that come and go", () => {
  assert.equal(roleClass("play-card-main"), "play-card-main");
  assert.equal(roleClass("qd-order__card is-selected"), "qd-order__card");
  assert.equal(roleClass("is-card has-glyph qd-choice__option"), "qd-choice__option");
  assert.equal(roleClass("  is-ready  "), "", "a control with state classes only has no role class");
});

test("a refill out of reach: the same slot's other control (its Inspect lens) takes focus, so the player stays put", () => {
  const lens = { name: "Inspect b", disabled: false };
  const slots = [{ name: "a", disabled: false }, { name: "b", disabled: true }, { name: "c", disabled: false }];
  const alongside = (peer) => (peer.name === "b" ? [peer, lens] : [peer]);
  assert.equal(slotTarget(slots, 1, alongside), lens, "not another slot, not Close");
  assert.equal(slotTarget(slots, 0, alongside).name, "a", "a refill in reach takes focus itself");
  assert.equal(slotTarget([], 0, alongside), null, "the slot is gone: the caller goes on to Close");
});
