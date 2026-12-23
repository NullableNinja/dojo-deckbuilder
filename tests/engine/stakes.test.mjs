// Escalate to HR (engine/table-rules/stakes.mjs): the raised-stakes table rule. A table option (or the Play house rule
// "escalate") switches it on; `escalate` raises a pending "escalation" choice for the other side, answered with
// `accept-escalation` or `settle`; the computer answers from seeded rollouts of the real engine; saves and replays record
// every escalation; and the result receipt carries the stake to the payroll, priced by earnRules.ideas "escalate".
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import { boutSummary, playOut, quickDuel } from "../fixtures/game.mjs";
import { ACCEPT, ESCALATION, SETTLE, TAKE_POINT, answerOdds, canEscalate, escalationOdds, primeEscalationOdds, rolloutAnswer } from "../../engine/table-rules/stakes.mjs";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { economy } from "../../app/career/career.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { friendSetup } from "../../app/play/friend-duel.ts";
import { HOUSE_RULES, QUICK_DUEL_HOUSE_RULES } from "../../app/play/house-rules.ts";
import { withEdition } from "../../app/play/editions.ts";
import { withoutHandsOn } from "../helpers/full-pay.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const STAKES = { stakes: { doubling: true } };

/** Play the bots' moves until the active seat may escalate in round `round` or later (or the bout ends). */
function untilEscalation(game, round = 3) {
  for (let steps = 0; game.winner === null && steps < 3000; steps += 1) {
    game.advanceAutomaticEvents();
    if (game.winner !== null) break;
    if (game.pendingChoice) { game.resolveChoice(game.defaultChoice()); continue; }
    if (game.round >= round && canEscalate(game, game.activePlayer)) return game;
    game.applyAction(game.defaultAction(game.getLegalActions()));
  }
  return game;
}

test("off by default: a plain table records no stakes and offers no escalation", () => {
  const game = untilEscalation(quickDuel({ seed: 2 }));
  assert.equal(game.tableOptions.stakes, undefined);
  assert.equal(game.getLegalActions().some((action) => action.type === "escalate"), false);
});

test("the Play house rule 'escalate' switches on the stakes option and never reaches houseRules", () => {
  const game = quickDuel({ seed: 2, table: { houseRules: ["escalate"] } });
  assert.deepEqual(game.tableOptions.stakes, { doubling: true });
  assert.deepEqual(game.tableOptions.houseRules, []);
  assert.throws(() => quickDuel({ seed: 2, table: { stakes: { doubling: true, limit: 3 } } }), /limit/);
  assert.ok(QUICK_DUEL_HOUSE_RULES.some((rule) => rule.id === "escalate"), "Play offers it in Quick Duel");
  assert.equal(HOUSE_RULES.filter((rule) => rule.id === "escalate").length, 1);
});

test("the bots never escalate on their own, so a stakes table plays the same bout as a plain one", () => {
  for (const seed of [3, 5, 8]) {
    const plain = boutSummary(playOut(quickDuel({ seed })));
    const raised = playOut(quickDuel({ seed, table: STAKES }));
    assert.deepEqual(boutSummary(raised), plain, `seed ${seed}`);
    assert.equal(raised.stakes?.stake ?? 1, 1);
  }
});

test("escalate asks the other side; signing doubles the stake and hands them the memo", () => {
  const game = untilEscalation(quickDuel({ seed: 1, table: STAKES }));
  const escalator = game.activePlayer;
  const other = 1 - escalator;
  assert.ok(game.getLegalActions().some((action) => action.type === "escalate"));
  assert.equal(game.applyAction({ type: "escalate", playerId: escalator }), true);
  assert.equal(game.pendingChoice.kind, ESCALATION);
  assert.equal(game.pendingChoice.playerId, other);
  assert.deepEqual(game.pendingChoice.options.map((option) => option.id), [ACCEPT, SETTLE]);
  assert.equal(game.resolveChoice({ optionId: ACCEPT }), true);
  assert.deepEqual({ stake: game.stakes.stake, holder: game.stakes.holder }, { stake: 2, holder: other });
  assert.equal(game.winner, null);
  // The escalator no longer holds the memo: only the side that signed may escalate next, and never twice in one turn.
  assert.equal(canEscalate(game, escalator), false);
  assert.ok(game.events.some((event) => event.type === "escalation-accepted" && event.stake === 2));
});

test("settling concedes the bout to the escalating side at the old stake", () => {
  const game = untilEscalation(quickDuel({ seed: 4, table: STAKES }));
  const escalator = game.activePlayer;
  game.applyAction({ type: "escalate", playerId: escalator });
  game.resolveChoice({ optionId: SETTLE });
  assert.equal(game.winner, escalator);
  assert.equal(game.reason, "settled");
  assert.equal(game.stakes.stake, 1);
});

test("the stake stops at its limit", () => {
  const game = untilEscalation(quickDuel({ seed: 1, table: { stakes: { doubling: true, limit: 2 } } }));
  game.applyAction({ type: "escalate", playerId: game.activePlayer });
  game.resolveChoice({ optionId: ACCEPT });
  for (let turn = 0; turn < 4 && game.winner === null; turn += 1) {
    assert.equal(canEscalate(game, game.activePlayer), false);
    untilEscalation(game, game.round + 1);
  }
});

test("the computer's answer is seeded rollouts of the real engine: the same table always gets the same answer", () => {
  for (const seed of [1, 5]) {
    const game = untilEscalation(quickDuel({ seed, table: STAKES }));
    game.applyAction({ type: "escalate", playerId: game.activePlayer });
    const before = JSON.stringify(game.getState?.() ?? game.players.map((player) => player.hp));
    const odds = escalationOdds(game);
    assert.equal(escalationOdds(game), odds, "deterministic per seed");
    assert.equal(JSON.stringify(game.getState?.() ?? game.players.map((player) => player.hp)), before, "the real table never moves");
    assert.ok(odds >= 0 && odds <= 1);
    assert.deepEqual(game.defaultChoice(), { optionId: rolloutAnswer(odds) });
    // Odds primed from the worker are the same number, read without replaying the rollouts.
    primeEscalationOdds(game, odds);
    assert.equal(answerOdds(game), odds);
  }
  assert.equal(rolloutAnswer(TAKE_POINT), ACCEPT);
  assert.equal(rolloutAnswer(TAKE_POINT - 0.01), SETTLE);
});

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: ["escalate"] }, "second-printing");
const setupFor = (seed) => ({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], rulesVersion: "stakes-test", table: TABLE, difficulty: "certified", career: false });

/** A mat session where seat 0 escalates at its first chance from round 3; the computer (seat 1) answers. */
function escalatedSession(seed) {
  const session = new EngineSession(setupFor(seed));
  for (let guard = 0; guard < 400 && session.game.winner === null; guard += 1) {
    session.stepBots(200);
    if (session.game.round >= 3 && session.legalFor(0).some((action) => action.type === "escalate")) {
      assert.equal(session.act({ type: "escalate", playerId: 0 }), true);
      session.stepBots(1);
      return session;
    }
    const legal = session.legalFor(0);
    if (session.game.pendingChoice?.playerId === 0) session.choose(session.game.defaultChoice().optionId);
    else if (legal.length) session.act(session.game.defaultAction(legal));
  }
  return session;
}

/** Play the session to its end, the person's seat by the engine's default moves. */
function finish(session) {
  for (let guard = 0; guard < 2000 && session.game.winner === null; guard += 1) {
    session.stepBots(200);
    if (session.game.winner !== null) break;
    if (session.game.pendingChoice?.playerId === 0) { session.choose(session.game.defaultChoice().optionId); continue; }
    const legal = session.legalFor(0);
    if (legal.length) session.act(session.game.defaultAction(legal));
  }
  return session;
}

test("save and replay record every escalation and its answer", () => {
  const session = escalatedSession(11);
  const answers = session.game.events.filter((event) => event.type === "escalation-accepted" || event.type === "escalation-settled");
  assert.equal(answers.length, 1, "the computer answered");
  assert.ok(session.decisions.some((decision) => decision.kind === "action" && decision.action.type === "escalate"));
  const saved = JSON.parse(JSON.stringify(session.save()));
  assert.deepEqual(saved.setup.table.stakes ?? session.game.tableOptions.stakes, { doubling: true });
  const restored = EngineSession.restore(saved);
  assert.ok(restored);
  assert.deepEqual(restored.game.stakes, session.game.stakes);
  assert.equal(restored.game.winner, session.game.winner);
  assert.deepEqual(restored.game.events.filter((event) => event.type.startsWith("escalat")), session.game.events.filter((event) => event.type.startsWith("escalat")));
});

test("a friend duel with the house rule plays at a stakes table on both devices", () => {
  const setup = friendSetup({ seed: 9, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], rulesVersion: "x", id: "d1", kind: "hotseat", edition: "second-printing", escalate: true });
  assert.deepEqual(setup.table.houseRules, ["escalate"]);
  const session = new EngineSession(setup);
  assert.deepEqual(session.game.tableOptions.stakes, { doubling: true });
  const plain = new EngineSession(friendSetup({ seed: 9, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], rulesVersion: "x", id: "d2", kind: "hotseat", edition: "second-printing" }));
  assert.equal(plain.game.tableOptions.stakes, undefined);
});

test("the receipt carries a raised stake, and only a raised one", () => {
  const session = finish(escalatedSession(11));
  const stake = session.game.stakes?.stake ?? 1;
  const receipt = matchReceipt(session);
  assert.ok(receipt);
  if (stake > 1) assert.equal(receipt.stake, stake); else assert.equal("stake" in receipt, false);
  const plain = new EngineSession({ ...setupFor(11), table: { ...TABLE, houseRules: [] } });
  finish(plain);
  assert.equal("stake" in matchReceipt(plain), false);
});

const packs = withoutHandsOn(economy.packs);
const withEscalate = (enabled) => ({ ...packs, earnRules: { ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: packs.earnRules.ideas.rules.map((rule) => (rule.id === "escalate" ? { ...rule, enabled } : rule)) } } });
const DAY = "2027-03-02";
const receiptOf = (overrides) => ({ matchId: `m-${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, day: DAY, ...overrides });
const fresh = (econ) => econ.newCareer({ profileId: "stakes", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
const payOf = (econ, overrides) => econ.applyMatchResult(fresh(econ), receiptOf(overrides)).payroll;
const meritOf = (payroll) => payroll.lines.reduce((sum, line) => sum + line.merit, 0);

test("payout only on the result receipt: a won raised stake adds the capped bonus, a lost one forfeits the result's Merit", () => {
  const on = createEconomy(withEscalate(true), [], null);
  const off = createEconomy(withEscalate(false), [], null);
  const rule = withEscalate(true).earnRules.ideas.rules.find((entry) => entry.id === "escalate");
  const plainWin = payOf(on, {});
  const win = payOf(on, { stake: 2 });
  const resultMerit = plainWin.lines.find((line) => line.id === "win").merit;
  const bonus = win.lines.find((line) => line.id === "stake");
  assert.equal(bonus.merit, Math.min(resultMerit * (rule.stakeMultiplier - 1), rule.stakeCapMerit));
  assert.ok(bonus.merit <= rule.stakeCapMerit, "Merit stakes are capped");
  assert.equal(meritOf(win), meritOf(plainWin) + bonus.merit);
  const loss = payOf(on, { result: "loss", stake: 2 });
  assert.equal(loss.lines.find((line) => line.id === "loss").merit, 0);
  assert.ok(loss.lines.find((line) => line.id === "stake").forfeited > 0);
  // Off, unescalated or practice: the stake changes nothing.
  assert.equal(meritOf(payOf(off, { stake: 2 })), meritOf(payOf(off, {})));
  assert.equal(payOf(on, { stake: 1 }).lines.some((line) => line.id === "stake"), false);
  assert.equal(payOf(on, { stake: 2, practice: true }).lines.find((line) => line.id === "stake")?.merit ?? 0, 0);
});
