// The ten Second Printing statuses (engine/effects/status-service.mjs), one behaviour at a time.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../../engine/effects/status-service.mjs";

const rules = S.statusRules(JSON.parse(readFileSync(new URL("../../content/editions/second-printing/statuses.json", import.meta.url), "utf8")));
const fresh = () => S.createStatusLedger(2);

test("caps come from the authoring contract and aliases resolve", () => {
  assert.deepEqual(rules.caps, { "Ink Blot": 3, Scorch: 3, Laminate: 1, Stapled: 1, Denied: 1, "Paper Cut": 2, "Wet Floor": 1, Barrier: 3, "Rush Order": 1, Crumpled: 2 });
  assert.equal(S.statusName(rules, "Haste"), "Rush Order");
  assert.equal(S.statusName(rules, "dog-eared"), "Crumpled");
  assert.throws(() => S.statusName(rules, "Static Shock"), /Removed status/);
  assert.throws(() => S.statusName(rules, "Sleepy"), /Unknown status/);
});

test("Ink Blot: capped at 3, ticks at Honor for its stacks, then fades by 1", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 1, "Ink Blot", 2);
  S.applyStatus(ledger, rules, 1, "Ink Blot", 2);
  assert.equal(S.stacksOf(ledger, 1, "Ink Blot"), 3);
  assert.deepEqual(S.honorTick(ledger, rules).losses, [{ seat: 1, status: "Ink Blot", amount: 3 }]);
  assert.equal(S.stacksOf(ledger, 1, "Ink Blot"), 2);
  S.beginTurn(ledger, 1); S.hideExpiry(ledger, rules, 1);
  assert.equal(S.stacksOf(ledger, 1, "Ink Blot"), 2, "Ink Blot never expires at Hide");
});

test("Scorch: two Honor ticks, reapplying refreshes them, and it melts Laminate without a tear", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 0, "Laminate");
  S.applyStatus(ledger, rules, 0, "Scorch", 2);
  assert.equal(S.stacksOf(ledger, 0, "Laminate"), 0);
  assert.equal(S.honorTick(ledger, rules).losses[0].amount, 2);
  S.applyStatus(ledger, rules, 0, "Scorch", 1);
  assert.equal(S.tokenOf(ledger, 0, "Scorch").honorTicks, 2, "refreshed");
  S.honorTick(ledger, rules); S.honorTick(ledger, rules);
  assert.equal(S.stacksOf(ledger, 0, "Scorch"), 0);
  assert.equal(S.honorTick(ledger, rules).losses.length, 0);
});

test("Laminate: Speed −2, the next Attack loses 2 Power, a Hit tears it for +1, and it cannot return before the next Honor", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 0, "Laminate");
  assert.equal(S.speedDelta(ledger, 0), -2);
  assert.equal(S.attackPlayed(ledger, rules, 0).powerPenalty, 2);
  assert.equal(S.stacksOf(ledger, 0, "Laminate"), 0);
  assert.equal(S.applyStatus(ledger, rules, 0, "Laminate").applied, false, "locked until the next Honor");
  S.honorTick(ledger, rules);
  assert.equal(S.applyStatus(ledger, rules, 0, "Laminate").applied, true);
  const strike = S.strikeDamage(ledger, rules, 0, 3);
  assert.equal(strike.damage, 4, "torn for +1");
  assert.equal(S.stacksOf(ledger, 0, "Laminate"), 0);
});

test("Stapled records a zone; Denied trims the next own-turn printed Focus by 1", () => {
  const ledger = fresh();
  assert.throws(() => S.applyStatus(ledger, rules, 0, "Stapled"), /recorded zone/);
  S.applyStatus(ledger, rules, 0, "Stapled", 1, { zone: "Low" });
  assert.equal(S.stapledZone(ledger, 0), "Low");
  S.applyStatus(ledger, rules, 0, "Denied");
  assert.equal(S.printedFocusGain(ledger, rules, 0, 2, false).reduction, 0, "not on the opponent's turn");
  assert.equal(S.printedFocusGain(ledger, rules, 0, 0, true).reduction, 0, "never a zero gain");
  assert.equal(S.printedFocusGain(ledger, rules, 0, 2, true).reduction, 1);
  assert.equal(S.stacksOf(ledger, 0, "Denied"), 0);
});

test("Paper Cut: each Attack play costs HP equal to stacks and removes 1", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 0, "Paper Cut", 5);
  assert.equal(S.stacksOf(ledger, 0, "Paper Cut"), 2);
  assert.equal(S.attackPlayed(ledger, rules, 0).hpLoss, 2);
  assert.equal(S.attackPlayed(ledger, rules, 0).hpLoss, 1);
  assert.equal(S.attackPlayed(ledger, rules, 0).hpLoss, 0);
});

test("Wet Floor: Speed −2 and Character DEF −1", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 1, "Wet Floor");
  assert.equal(S.speedDelta(ledger, 1), -2);
  assert.equal(S.characterDefenseDelta(ledger, 1), -1);
});

test("Barrier absorbs strike damage after bonuses and caps; Crumpled adds before Barrier and is spent only on a Hit", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 1, "Barrier", 3);
  S.applyStatus(ledger, rules, 1, "Crumpled", 2);
  const blocked = S.strikeDamage(ledger, rules, 1, 1);
  assert.deepEqual([blocked.damage, blocked.absorbed], [0, 3], "1 + 2 Crumpled, all absorbed: a Block");
  assert.equal(S.stacksOf(ledger, 1, "Crumpled"), 2, "no Hit, Crumpled stays");
  const hit = S.strikeDamage(ledger, rules, 1, 2, 3);
  assert.deepEqual([hit.damage, hit.bonus], [3, 1], "2 + 2 capped at 3");
  assert.equal(S.stacksOf(ledger, 1, "Crumpled"), 0);
  assert.equal(S.strikeDamage(ledger, rules, 1, 0).damage, 0, "a zero strike gains nothing");
});

test("Rush Order: Speed +2 and one extra draw at the next Initiate; refreshing never queues another", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 0, "Haste");
  assert.equal(S.speedDelta(ledger, 0), 2);
  assert.equal(S.beginTurn(ledger, 0).extraDraws, 1);
  S.applyStatus(ledger, rules, 0, "Rush Order");
  S.hideExpiry(ledger, rules, 0);
  assert.equal(S.stacksOf(ledger, 0, "Rush Order"), 1, "applied during this turn: lasts to the next turn's Hide");
  assert.equal(S.beginTurn(ledger, 0).extraDraws, 0, "the consumed draw is not replayed");
  S.hideExpiry(ledger, rules, 0);
  assert.equal(S.stacksOf(ledger, 0, "Rush Order"), 0);
});

test("expiry: a token applied between turns lasts through its controller's next turn", () => {
  const ledger = fresh();
  S.applyStatus(ledger, rules, 1, "Wet Floor");
  S.beginTurn(ledger, 1);
  assert.equal(S.stacksOf(ledger, 1, "Wet Floor"), 1);
  S.hideExpiry(ledger, rules, 1);
  assert.equal(S.stacksOf(ledger, 1, "Wet Floor"), 0);
});
