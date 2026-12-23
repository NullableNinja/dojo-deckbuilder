// The Boss host plays its cards as printed (CARDS W3; docs/decisions/cards-printed-text-wins.md): the Boss host bugs
// the CARDS audit found, each pinned by the card that prints the rule. They are `todo` until W3's host fixes land
// (after the Bosses V3 flip): each runs, and reports what the host does today.
//   - A Block is a Defense card's Block (the core rule, game-base.mjs: damage 0 with a Defense played), not any strike
//     that dealt no damage: The Warranty Void counts Blocked Boss Attacks.
//   - A Boss Guard's budget is shared by the strikes of a repeated Attack ("Reduce damage from the next High Attack by
//     up to 3"), not spent by the first strike.
//   - Compulsory Demonstration reads the printed Power an Attack uses after a substitution.
import assert from "node:assert/strict";
import test from "node:test";
import { MARK } from "../../engine/bosses/boss-marks.mjs";
import { bossStrikes, gameWith, guard, instance, nextRound, plainBossAttack, reveal, starterDefense } from "../helpers/boss-fixture-game.mjs";

/** One-Two-Oh-No (repeat a single-strike Punch exactly once) and a single-strike High Punch: a two-strike Attack. */
const REPEAT_COMBO = "DDB-CMB-CORE-030", HIGH_PUNCH = "DDB-ATK-PPR-001";
const SUBSTITUTING_COMBO = "DDB-CMB-CORE-050", PRINTED_POWER_2_KICK = "DDB-STA-CORE-002", HAND_JAB = "DDB-STA-CORE-003";

const W3 = "CARDS W3: Boss host fix after the Bosses V3 flip";
const piercingArmed = (game) => game.marks().filter((mark) => mark.kind === MARK.nextBossAttackPiercing).map((mark) => mark.amount);

test("The Warranty Void: a Boss Attack stopped by the player's DEF alone, with no Defense card played, is not Blocked", { todo: W3 }, () => {
  const { game, player } = gameWith(["DDB-BPR-CORE-010"]);
  player.def = 30;
  bossStrikes(game, plainBossAttack(game));
  assert.deepEqual(piercingArmed(game), [], "no Defense card: no Block, so nothing is armed");
  nextRound(game);
  bossStrikes(game, plainBossAttack(game), { defenseCard: starterDefense(game) });
  assert.deepEqual(piercingArmed(game), [2], "Blocked by a Defense card: Piercing 2 is armed");
});

// The Backlog Registrar (DDB-BPR-CORE-012, "the first time a Boss Attack is Blocked each round") is a revision-2 Profile:
// its test joins this file on the revision the Bosses V3 flip leaves it on.

/** The player's Yell, with the Combo slotted and Momentum to pay for it. */
function playersYell(game, player) {
  for (let guard = 0; guard < 30 && !(game.phase === "Yell" && game.activePlayer === player.id); guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else if (game.pendingChoice) game.resolveChoice({ optionId: game.pendingChoice.options[0].id });
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
}

test("Hard-Hat Complaint Box: the Guard's 3 is shared by both strikes of a repeated High Attack, not spent by the first", { todo: W3 }, () => {
  const { game, boss, player } = gameWith(["DDB-BDF-CORE-001", REPEAT_COMBO, HIGH_PUNCH]);
  playersYell(game, player);
  boss.def = 0; player.atk = 0; player.tempo = false;
  game.gainMomentum(player, 1000, "test");
  game.slotLearnedCombo(player.id, game.data.byId.get(REPEAT_COMBO));
  player.hand = [instance(game, HIGH_PUNCH)];
  guard(game, "DDB-BDF-CORE-001");
  const before = game.events.length;
  assert.ok(game.applyAction(game.getLegalActions(player.id).find((action) => action.type === "activate-combo")));
  for (let step = 0; step < 20 && game.pendingChoice; step += 1) {
    const { kind, options } = game.pendingChoice;
    game.resolveChoice({ optionId: ["defense", "reaction", "reversal"].includes(kind) ? "pass" : (options.find((option) => option.id === "High") ?? options[0]).id });
  }
  const [first, second] = game.events.slice(before).filter((event) => event.type === "attack");
  assert.ok(first && second, "two strikes");
  assert.ok(first.attack < 3, "the first strike leaves part of the Guard's 3");
  assert.equal(first.damage, 0);
  assert.equal(second.damage, Math.max(0, second.attack - (3 - first.attack)), "the second strike meets the rest of the Guard's 3");
});

/** A printed-Power substitution: a Learned Combo plays a Kick whose first strike uses the revealed Hand Attacks'
 * printed Power (capped) in place of its own (DDB-CMB-CORE-050), against a Boss that may have revealed the mark. */
function substitutedKick(marked) {
  const { game, boss, player } = gameWith(["DDB-BTQ-CORE-003", SUBSTITUTING_COMBO]);
  playersYell(game, player);
  boss.def = 0;
  game.gainMomentum(player, 1000, "test");
  if (marked) reveal(game, instance(game, "DDB-BTQ-CORE-003"));
  game.slotLearnedCombo(player.id, game.data.byId.get(SUBSTITUTING_COMBO));
  player.hand = [PRINTED_POWER_2_KICK, HAND_JAB, HAND_JAB].map((id) => instance(game, id));
  assert.ok(game.applyAction(game.getLegalActions(player.id).find((action) => action.type === "activate-combo")));
  for (let step = 0; step < 20 && game.pendingChoice; step += 1) {
    const { kind, options } = game.pendingChoice;
    game.resolveChoice({ optionId: ["defense", "reaction", "reversal"].includes(kind) ? "pass" : options[0].id });
  }
  return game.events.filter((event) => event.type === "attack").at(-1);
}

test("Compulsory Demonstration: an Attack whose printed Power is 3+ after a substitution takes the -1", { todo: W3 }, () => {
  const plain = substitutedKick(false);
  assert.ok(plain.breakdown.attackParts.some((part) => part.label === "Effect" && part.value > 0), "the Kick's printed 2 was substituted upward");
  assert.equal(substitutedKick(true).attack, plain.attack - 1, "the Power it uses is 3+, so the mark applies");
});
