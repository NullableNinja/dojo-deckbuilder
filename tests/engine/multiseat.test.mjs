// Tag Team and Free-for-All on the Second Printing engine (docs/second-printing-cutover-plan.md, M9): the plain
// Second Printing game seated by the mode's data (players, rosters, teams), with statuses that belong to the fighter,
// a recorded target choice, the opposing-fighter list, "each player" in seat order, every way a match ends, and
// seeded matches that repeat and replay exactly. The 200-seed sweeps are in second-printing-multiseat-sweep.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { createSecondPrintingModeGame, secondPrintingReadiness } from "../../engine/game-factory.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { SECOND_PRINTING_ENGINE_MODES, secondPrintingEngineRuns } from "../../engine/table-modes.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { data, fighters, replayDecisions, rosterFor, seatGame, withoutScenes } from "../helpers/seats.mjs";

const INK = "Ink Blot";

/** Pass until the active player reaches `phase` (Honor resolves on its own). */
function toPhase(game, phase) {
  for (let guard = 0; game.phase !== phase && guard < 40; guard += 1) {
    if (game.pendingChoice) game.resolveChoice(game.defaultChoice());
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, phase);
  return game.players[game.activePlayer];
}
/** Finish rounds until the next Honor has ticked. */
function throughHonor(game) {
  const round = game.round;
  for (let guard = 0; game.round === round && game.winner === null && guard < 60; guard += 1) {
    if (game.pendingChoice) game.resolveChoice(game.defaultChoice());
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  game.advanceAutomaticEvents();
}

test("the Second Printing engine plays Tag Team and Free-for-All, and neither waits for anything", () => {
  assert.deepEqual([...SECOND_PRINTING_ENGINE_MODES].sort(), ["dojo-drama", "quick-duel", "standard-clash", "tag-team"]);
  for (const mode of ["tag-team", "standard-clash"]) {
    assert.ok(secondPrintingEngineRuns(mode));
    assert.deepEqual(secondPrintingReadiness(data)[mode], []);
    const game = createSecondPrintingModeGame(data, { seed: 3, mode, players: 3, ...(mode === "tag-team" ? { rosters: [0, 1, 2].map(rosterFor) } : {}) });
    assert.ok(game instanceof SecondPrintingGame);
    assert.equal(game.mode.id, mode);
    assert.equal(game.players.length, 3);
  }
});

test("seats come from the mode's data: rosters of three in Tag Team, one fighter a seat in a six-fighter Brawl, teams when named", () => {
  const tag = seatGame("tag-team", { seed: 4 });
  assert.deepEqual(tag.players.map((player) => player.roster.length), [3, 3]);
  assert.ok(tag.players.every((player) => player.hp === tag.mode.startingHp));
  const brawl = seatGame("standard-clash", { seed: 4, players: 6 });
  assert.equal(brawl.players.length, 6);
  assert.equal(new Set(brawl.players.map((player) => player.character.catalogId)).size, 6, "every seat has its own fighter");
  assert.deepEqual(brawl.players.map((player) => player.team), [0, 1, 2, 3, 4, 5], "everyone for themselves");
  const war = seatGame("tag-team", { seed: 4, players: 4, teams: [[0, 2], [1, 3]] });
  assert.deepEqual(war.players.map((player) => player.team), [0, 1, 0, 1]);
  assert.deepEqual(war.turnOrder.slice().sort(), [0, 1, 2, 3], "every seat takes a turn each round");
});

test("Tag Team: tag once in Initiate; the fighter's statuses go to the bench with it and come back with it", () => {
  const game = withoutScenes(seatGame("tag-team", { seed: 8 }));
  const player = toPhase(game, "Initiate");
  game.giveStatus(player, INK, 2);
  const first = player.activeIndex;
  const tag = game.getLegalActions(player.id).find((action) => action.type === "tag");
  assert.ok(tag && game.applyAction(tag));
  assert.notEqual(player.activeIndex, first);
  assert.equal(game.statusStacks(player, INK), 0, "the incoming fighter is clean");
  assert.deepEqual(game.benchedStatusNames(player, first), [`${INK} ×2`]);
  assert.ok(!game.getLegalActions(player.id).some((action) => action.type === "tag"), "one tag a turn");
  const hpOnBench = player.roster[first].hp;
  throughHonor(game);
  assert.equal(player.roster[first].hp, hpOnBench, "a benched fighter's Ink Blot does not tick");
  game.swapActive(player, first);
  assert.equal(game.statusStacks(player, INK), 2, "Ink Blot returns with its fighter");
  assert.deepEqual(game.benchedStatusNames(player, first), []);
});

test("Tag Team: a knocked-out fighter's statuses leave play with it; the replacement starts clean", () => {
  const game = withoutScenes(seatGame("tag-team", { seed: 9 }));
  const [attacker, victim] = game.players;
  game.giveStatus(victim, INK, 3);
  victim.hp = 0; victim.lastDamagedBy = attacker.id;
  game.checkWinner();
  assert.equal(victim.roster.filter((fighter) => fighter.knockedOut).length, 1);
  assert.ok(victim.hp > 0, "a benched fighter came in");
  assert.equal(game.statusStacks(victim, INK), 0);
  assert.equal(game.winner, null);
});

test("Free-for-All: an eliminated seat's statuses leave play and never tick again", () => {
  const game = withoutScenes(seatGame("standard-clash", { seed: 10, players: 4 }));
  const victim = game.players[2];
  game.giveStatus(victim, INK, 3);
  victim.hp = 0; victim.lastDamagedBy = 0;
  game.checkWinner();
  assert.ok(victim.eliminated);
  assert.equal(game.statusStacks(victim, INK), 0);
  assert.equal(game.winner, null, "three fighters still stand");
});

test("Boss fights keep the seat's statuses (they have not opted in to fighter-owned statuses)", () => {
  assert.equal(data.definition.modes.find((mode) => mode.id === "dojo-drama").roster.statusesStayWithFighter, undefined);
  assert.ok(seatGame("tag-team", { seed: 1 }).statusesStayWithFighter);
  assert.ok(!new SecondPrintingGame(data, { seed: 1, characters: [fighters[0], fighters[1]] }).statusesStayWithFighter);
});

test("targets: any opposing active fighter, never a teammate, yourself or an eliminated fighter", () => {
  const war = seatGame("tag-team", { seed: 5, players: 4, teams: [[0, 2], [1, 3]] });
  assert.deepEqual(war.legalTargets(war.players[0]).map((player) => player.id), [1, 3]);
  assert.deepEqual(war.host().opponentIds(0), [1, 3], "the opposing-fighter list never holds a teammate");
  const brawl = seatGame("standard-clash", { seed: 5, players: 6 });
  assert.deepEqual(brawl.host().opponentIds(2), [3, 4, 5, 0, 1], "clockwise from the player");
  brawl.players[4].hp = 0; brawl.players[4].lastDamagedBy = null; brawl.checkWinner();
  assert.deepEqual(brawl.host().opponentIds(2), [3, 5, 0, 1], "an eliminated fighter is off the list");
  assert.deepEqual(brawl.legalTargets(brawl.players[2]).map((player) => player.id), [3, 5, 0, 1]);
});

test("\"each opposing active fighter\" damage hits every opponent once, in clockwise order", () => {
  const game = withoutScenes(seatGame("standard-clash", { seed: 6, players: 5 }));
  const run = { host: game.host(), actorId: 1, ctx: { player: game.players[1] }, bindings: {} };
  const before = game.players.map((player) => player.hp);
  for (const id of run.host.opponentIds(1)) run.host.loseHP(run, id, 2, {});
  assert.deepEqual(game.players.map((player, index) => before[index] - player.hp), [2, 0, 2, 2, 2]);
});

test("\"each player\" effects go in seat order starting from the active player (decision 226)", () => {
  const game = seatGame("standard-clash", { seed: 7, players: 5 });
  game.activePlayer = 3;
  assert.deepEqual(game.scenePlayers().map((player) => player.id), [3, 4, 0, 1, 2]);
  game.players[0].hp = 0; game.players[0].eliminated = true;
  assert.deepEqual(game.scenePlayers().map((player) => player.id), [3, 4, 1, 2]);
});

test("set-target: the active player names their target; untargeted effects and the next Attack follow it; it lasts until Hide", () => {
  const game = withoutScenes(seatGame("standard-clash", { seed: 11, players: 4 }));
  const player = toPhase(game, "Yell");
  const others = game.legalTargets(player).map((target) => target.id);
  const pick = others.at(-1);
  assert.ok(!game.applyAction({ type: "set-target", playerId: (player.id + 1) % 4, targetId: pick }), "only the active player chooses");
  assert.ok(!game.applyAction({ type: "set-target", playerId: player.id, targetId: player.id }), "never yourself");
  assert.ok(game.applyAction({ type: "set-target", playerId: player.id, targetId: pick }));
  assert.ok(!game.applyAction({ type: "set-target", playerId: player.id, targetId: pick }), "naming the same target again is no decision");
  assert.equal(game.events.at(-1).type, "target");
  assert.equal(game.opponentOf(player).id, pick, "an unnamed opponent is the chosen target");
  assert.equal(game.host().opponentId(player.id), pick, "card programs read the same target");
  assert.ok(!game.getLegalActions(player.id).some((action) => action.type === "set-target"), "bots never need it");
  const attack = game.getLegalActions(player.id).find((action) => action.type === "play-attack");
  assert.ok(attack, "the opening hand holds an Attack");
  assert.ok(game.applyAction({ type: attack.type, playerId: attack.playerId, cardId: attack.cardId }), "an Attack without a named target");
  // A starter Attack with a choice as it is played (Wild Swing: Focus or Power) asks it before the strike is aimed.
  for (let guard = 0; game.pendingChoice?.kind === "sp-precommit" && guard < 5; guard += 1) game.resolveChoice(game.defaultChoice());
  const defender = game.pendingChoice?.kind === "attack-zone" ? game.pendingChoice.targetId : game.combat?.defenderId ?? [...game.events].reverse().find((event) => event.type === "attack")?.defender;
  assert.equal(defender, pick, "the Attack goes to the chosen target");
  for (let guard = 0; game.pendingChoice && guard < 20; guard += 1) game.resolveChoice(game.defaultChoice());
  game.hide(player);
  assert.equal(player.targetId, null, "Hide clears the pick");
});

test("set-target is refused in a duel, for a teammate and for an eliminated fighter", () => {
  const duel = new SecondPrintingGame(data, { seed: 12, characters: [fighters[0], fighters[1]] });
  toPhase(duel, "Yell");
  assert.ok(!duel.applyAction({ type: "set-target", playerId: duel.activePlayer, targetId: 1 - duel.activePlayer }), "one opponent: nothing to choose");
  const war = seatGame("tag-team", { seed: 12, players: 4, teams: [[0, 2], [1, 3]] });
  const player = toPhase(war, "Yell");
  const mate = war.players.find((other) => other.id !== player.id && other.team === player.team);
  assert.ok(!war.applyAction({ type: "set-target", playerId: player.id, targetId: mate.id }));
  const foes = war.players.filter((other) => other.team !== player.team);
  for (const fighter of foes[0].roster) { fighter.knockedOut = true; fighter.hp = 0; }
  foes[0].hp = 0; foes[0].eliminated = true;
  assert.ok(!war.applyAction({ type: "set-target", playerId: player.id, targetId: foes[0].id }));
});

test("win path: last fighter standing (a Brawl, one KO at a time)", () => {
  const game = seatGame("standard-clash", { seed: 13, players: 6 });
  for (const victim of game.players.slice(1)) { victim.hp = 0; victim.lastDamagedBy = 0; game.checkWinner(); }
  assert.equal(game.winner, 0);
  assert.equal(game.reason, "last-fighter-standing");
  assert.equal(game.result().winningTeam, 0);
});

test("win path: 2v2 victory is shared by the team, even after one teammate is out", () => {
  const game = seatGame("tag-team", { seed: 14, players: 4, teams: [[0, 2], [1, 3]] });
  const knockOutSeat = (seat) => { for (let guard = 0; !game.players[seat].eliminated && guard < 3; guard += 1) { game.players[seat].hp = 0; game.players[seat].lastDamagedBy = 1; game.checkWinner(); } };
  knockOutSeat(0);
  assert.equal(game.winner, null, "seat 2 still fights for team 0");
  knockOutSeat(1); knockOutSeat(3);
  assert.equal(game.winner, 2);
  assert.equal(game.winningTeam, 0);
  assert.equal(game.reason, "last-fighter-standing");
});

test("win path: Black Belt ends Tag Team and Free-for-All on the Second Printing", () => {
  for (const mode of ["tag-team", "standard-clash"]) {
    const game = seatGame(mode, { seed: 15, players: 3 });
    const player = game.players[1];
    player.beltIndex = data.definition.progression.belts.length - 2; player.xp = 99;
    game.canPromote = () => true; game.phase = "Ascend"; game.activePlayer = 1;
    assert.ok(game.promote(player));
    assert.equal(game.winner, 1, mode);
    assert.equal(game.reason, "black-belt");
  }
});

test("win path: a simultaneous knockout from status ticks goes to the tiebreakers", () => {
  const game = withoutScenes(seatGame("standard-clash", { seed: 16, players: 3 }));
  const [left, right, third] = game.players;
  third.hp = 0; third.lastDamagedBy = 0; game.checkWinner();
  assert.ok(third.eliminated);
  for (const player of [left, right]) { player.hp = 1; game.giveStatus(player, INK, 1); }
  throughHonor(game);
  assert.equal(game.reason, "simultaneous-knockout");
  assert.ok([left.id, right.id].includes(game.winner));
});

test("win path: the round cap ranks Tag Team by conscious fighters, then total HP", () => {
  const game = seatGame("tag-team", { seed: 17 });
  const [left, right] = game.players;
  right.roster[2].knockedOut = true; right.roster[2].hp = 0;
  game.roundLimitReached = true;
  game.checkWinner();
  assert.equal(game.winner, left.id);
  assert.equal(game.reason, "round-limit");
});

for (const [label, config] of [
  ["Tag Team", { mode: "tag-team" }],
  ["2v2 Dojo War", { mode: "tag-team", players: 4, teams: [[0, 2], [1, 3]] }],
  ["three-way Free-for-All", { mode: "standard-clash", players: 3 }],
  ["Six-Fighter Brawl", { mode: "standard-clash", players: 6 }],
]) {
  test(`${label}: a seeded match repeats exactly and its decisions replay to the same finish`, () => {
    for (const seed of [21, 22, 23]) {
      const play = () => seatGame(config.mode, { ...config, seed }).run({ maxSteps: 400000 });
      const first = play();
      assert.deepEqual(first.invariantFailures, []);
      assert.notEqual(first.winner, null);
      assert.deepEqual(play(), first, "same seed, same match");
      const replayed = replayDecisions(seatGame(config.mode, { ...config, seed }), first.decisions);
      assert.equal(replayed.winner, first.winner);
      assert.equal(replayed.reason, first.reason);
      assert.deepEqual(replayed.getState(), first.state);
    }
  });
}

test("Master and Certified computers finish Tag Team and a Brawl clean", () => {
  for (const [mode, players] of [["tag-team", 2], ["standard-clash", 6]]) for (const level of ["certified", "master"]) {
    const result = seatGame(mode, { seed: 31, players }).run({ policy: difficultyPolicy(level), maxSteps: 400000 });
    assert.notEqual(result.winner, null, `${mode} ${level}`);
    assert.deepEqual(result.invariantFailures, []);
  }
});

test("a defender eliminated mid-strike by a direct HP loss: its Defense card leaves the game once (2v2 seed 118)", () => {
  const game = seatGame("tag-team", { seed: 118, players: 4, teams: [[0, 2], [1, 3]] });
  const result = game.run({ maxSteps: 400000 });
  assert.deepEqual(result.invariantFailures, []);
  const out = game.players.filter((player) => player.eliminated);
  assert.ok(out.length >= 2);
  for (const player of out) assert.deepEqual(["hand", "deck", "discard", "played"].map((zone) => player[zone].length), [0, 0, 0, 0]);
});
