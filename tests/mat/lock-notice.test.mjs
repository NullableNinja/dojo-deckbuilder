// The lock notice (app/mat/use-lock-notice.ts, mat-clunky PR 3): a play that locks cards that were playable gets one
// line naming the cause; a lock already there, a hand with nothing newly locked, or the first look at a hand gets none.
// The hook is wired so the opponent's turn, open dialogs and Auto stay silent (app/mat/match-table.tsx).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { newLockLine } from "../../app/mat/use-lock-notice.ts";

const ban = { kind: "restricted", action: "playAttack", source: "DDB-X", sourceName: "Weaponized Serenity", until: "thisTurnEnd" };
const hand = (entries) => new Map(entries);

test("a Combo that ends your Attacks: one line, the card's name, how long, and how many it locked", () => {
  const before = hand([["a", null], ["b", null], ["c", { kind: "timing", window: "Ascend" }]]);
  const after = hand([["a", ban], ["b", ban], ["c", { kind: "timing", window: "Ascend" }]]);
  assert.equal(newLockLine(before, after), "Weaponized Serenity: no more Attacks this Yell (2 in hand).");
});

test("Stapled with nothing left to discard says the zone", () => {
  assert.equal(newLockLine(hand([["kick", null]]), hand([["kick", { kind: "stapled", zone: "High" }]])), "Stapled to High: only a High Attack can be played (1 locked).");
});

test("no line for a lock that was already there, a general lock with no card behind it, or a first look", () => {
  assert.equal(newLockLine(hand([["a", ban]]), hand([["a", ban]])), null, "already locked");
  assert.equal(newLockLine(hand([["a", null]]), hand([["a", { kind: "restricted" }]])), null, "no card named: the chip says LOCKED, no notice");
  assert.equal(newLockLine(hand([]), hand([["a", ban]])), null, "a hand seen for the first time");
});

test("the mat watches only while the player can act on their own turn, and never under Auto, a dialog or a reveal", () => {
  const table = readFileSync("app/mat/match-table.tsx", "utf8");
  assert.match(table, /useLockNotice\(\{ hand: human\.hand, why: handWhy, ownTurn: !over && game\.activePlayer === HUMAN, acting: !autoOn && !game\.pendingChoice, quiet: facingOff \|\| Boolean\(sceneReveal\) \|\| domModalOpen\(document\), tick \}\);/);
  const hook = readFileSync("app/mat/use-lock-notice.ts", "utf8");
  assert.match(hook, /if \(!ownTurn\) \{ last\.current = null; return; \}\n    if \(quiet \|\| !acting\) return;/, "the opponent's turn resets the comparison; their Defense inside your turn does not (the Staple lands there)");
  assert.match(hook, /toast\(\{ kind: "note", group: "mat-lock", title: line, duration: 5000 \}\)/, "one toast group: a new lock replaces the last line");
});

test("with nothing left to play, the action bar says what holds the hand and to move to Ascend", async () => {
  const { phoneDecision } = await import("../../app/mat/phone-decisions.ts");
  const base = { game: {}, phase: "player-yell", viewer: 0, actor: "Your fighter", ownsDecision: true, pending: null, selectedName: null, damage: null };
  assert.deepEqual(phoneDecision({ ...base, lock: ban }), { owner: "Your move", title: "Nothing left to play", detail: "Press Done · Upgrade to move to Ascend.", priority: "action" });
  assert.equal(phoneDecision({ ...base, lock: null }).title, "Make your play", "no lock: the usual line");
  assert.equal(phoneDecision({ ...base, phase: "player-ascend", lock: ban }).title, "Upgrade or finish the turn", "only the Yell says it");
  const { firstPlayLock } = await import("../../app/mat/why-chip.ts");
  const why = (id) => (id === "b" ? ban : { kind: "not-now" });
  assert.deepEqual(firstPlayLock([{ instanceId: "a" }, { instanceId: "b" }], why), ban);
  assert.equal(firstPlayLock([{ instanceId: "a" }], why), null);
  assert.match(readFileSync("app/mat/match-table.tsx", "utf8"), /lock: legal\.some\(\(action\) => action\.cardId\) \? null : firstPlayLock\(human\.hand, handWhy\)/, "only when no card is legal");
});

test("a Combo whose program ends your Attacks warns on the button before the tap, read from its program", async () => {
  const { programEndsAttacks } = await import("../../engine/combos/program-ops.mjs");
  assert.equal(programEndsAttacks([{ trigger: "onPlay", action: "choice", target: "self", options: { operation: "endAttacks" } }]), true);
  assert.equal(programEndsAttacks([{ trigger: "onHit", action: "conditional", then: [{ action: "choice", target: "self", options: { kind: "restrictActions", actions: ["playAttack"], expires: "thisTurnEnd" } }] }]), true, "nested in a branch");
  assert.equal(programEndsAttacks([{ action: "choice", target: "opponent", options: { kind: "restrictActions", actions: ["playAttack"], expires: "thisTurnEnd" } }]), false, "a lock on the opponent is not yours");
  assert.equal(programEndsAttacks([{ action: "choice", target: "self", options: { kind: "restrictActions", actions: ["normalReversal"], expires: "thisRound" } }]), false);
  assert.equal(programEndsAttacks([{ action: "draw", amount: 2 }]), false);
  const parts = readFileSync("app/mat/mat-parts.tsx", "utf8");
  assert.match(parts, /const warning = combo && programEndsAttacks\(game\.program\?\.\(combo\) \?\? \[\]\) \? ENDS_ATTACKS : undefined;/);
  assert.match(parts, /const ENDS_ATTACKS = "Ends your Attacks this Yell";/);
  for (const file of ["app/mat/phone-mat.tsx", "app/mat/match-table.tsx"]) assert.match(readFileSync(file, "utf8"), /warning && <small className="combo-warning">/, `${file} shows it, not only a tooltip`);
});
