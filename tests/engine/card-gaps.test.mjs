// Engine gaps the Second Printing card rewrite reported (redesign/shared-effects/BATCH-01, -05 and -06):
// - "each opposing active fighter" (target allOpponents) for direct HP loss;
// - a limit shared by player and keyword ("once per round across all Reimburse sources");
// - Equipment whose printed Slot is a Hand slot occupies those Hands, like a Weapon;
// - an Equipment "When your Defense card Blocks" ability ignores a Blocked Reversal of its wearer.
// Cards are picked from the live pack by what they print and run, never by name or ID.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { inspectCardProgram, inspectProgram, LIMIT_KEYWORDS, normalizeLimit } from "../../engine/effects/effect-program.mjs";
import { keywords as authoredKeywords } from "../../scripts/card-authoring/standard.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const livePack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, livePack);
const fighters = base.cards.filter((card) => card.cardType === "Character");

const programOf = (card) => data.secondPrinting.programs.get(card.catalogId) ?? [];
const opsOf = (program) => program.flatMap((op) => [op, ...opsOf([].concat(op.then ?? []))]);
const liveCard = (predicate) => data.cards.find((card) => card.edition === "second-printing" && predicate(card));
const starter = (type, zone) => base.cards.find((card) => card.cardType === "Starter" && card.details?.Type === type && card.zone === zone);

const replyAllAttack = liveCard((card) => card.subtype === "Attack" && opsOf(programOf(card)).some((op) => op.action === "loseHP" && op.target === "allOpponents"));
const reimburseWeapon = liveCard((card) => card.subtype === "Weapon" && programOf(card).some((op) => op.limit?.keyword === "reimburse"));
const handSlotArmor = liveCard((card) => card.subtype === "Defense Equipment" && card.stats.Slot === "1 Hand");
const twoHandSlotArmor = liveCard((card) => card.subtype === "Defense Equipment" && card.stats.Slot === "2 Hands");
const chestArmor = liveCard((card) => card.subtype === "Defense Equipment" && card.stats.Slot === "Chest");
const oneHandedWeapon = liveCard((card) => card.subtype === "Weapon" && card.stats.Hands === "1");
const twoHandedWeapon = liveCard((card) => card.subtype === "Weapon" && card.stats.Hands === "2");
// "When your Defense card Blocks: gain 1 Barrier", with no other condition and no limit (the Armor's own zones do not
// gate its Block abilities).
const blockBarrierArmor = liveCard((card) => card.subtype === "Defense Equipment" && programOf(card).some((op) => op.trigger === "onBlock" && !op.limit
  && (op.conditions ?? []).length === 1 && op.conditions[0].kind === "strikeRole" && op.conditions[0].value === "defender"
  && [].concat(op.then ?? []).some((child) => child.action === "applyStatus" && child.target === "self" && child.status === "Barrier")));
const highJab = starter("Attack", "High");
const anyGuard = starter("Defense", "Any");

/** A game at the active seat's Yell, hands emptied into decks, neutral combat stats. */
function yell(config) {
  const game = new SecondPrintingGame(config.data ?? data, { seed: 7, characters: [fighters[0], fighters[1], fighters[2], fighters[3]].slice(0, config.players ?? 2), ...config });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  for (let guard = 0; game.phase !== "Yell" && guard < 40; guard += 1) {
    // A Location's On Reveal choice is answered before Honor decides initiative (decision 226): choices come first.
    if (game.pendingChoice) game.resolveChoice(game.defaultChoice());
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
  game.rng.next = () => 0; // the d100 wear roll never breaks an item mid-test
  for (const player of game.players) Object.assign(player, { atk: 0, def: 0, tempo: false });
  return game;
}
const instance = (game, card) => game.cardInstance(card);
const equip = (game, player, card) => { const item = instance(game, card); player.equipment.push(item); return item; };
/** Answer every pending choice: `pick(pending)` names an option id, else the defender passes and programs take the first option. */
function answerAll(game, pick = () => undefined) {
  for (let guard = 0; game.pendingChoice && guard < 40; guard += 1) {
    const pending = game.pendingChoice;
    const chosen = pick(pending) ?? (["defense", "reaction", "reversal"].includes(pending.kind) ? "pass" : pending.options[0].id);
    assert.ok(game.resolveChoice({ optionId: chosen }), `choice ${pending.kind} → ${chosen}`);
  }
  assert.equal(game.pendingChoice, null);
}
function attackWith(game, attacker, card, target, pick) {
  const attack = instance(game, card);
  attacker.hand.push(attack);
  assert.ok(game.applyAction({ type: "play-attack", playerId: attacker.id, cardId: attack.instanceId, targetId: target.id }));
  answerAll(game, pick);
}
const lastAttack = (game) => game.events.filter((event) => event.type === "attack").at(-1);

test("fixtures: the live pack prints every card these gaps were reported for", () => {
  assert.ok(replyAllAttack && reimburseWeapon && handSlotArmor && twoHandSlotArmor && chestArmor && oneHandedWeapon && twoHandedWeapon && blockBarrierArmor && highJab && anyGuard);
});

// ---- 1. Each opposing active fighter -----------------------------------------------------------------

test("allOpponents runs for direct HP loss, but never as a cost one fighter pays", () => {
  assert.deepEqual(inspectProgram([{ trigger: "afterResolve", action: "loseHP", target: "allOpponents", amount: 1 }]), []);
  assert.deepEqual(inspectProgram([{ trigger: "afterResolve", action: "loseHP", target: "allOpponents", amount: 1, options: { cost: true } }]), ["loseHP cost target allOpponents"]);
  assert.deepEqual(inspectProgram([{ trigger: "afterResolve", action: "heal", target: "allOpponents", amount: 1 }]), ["heal target allOpponents"], "only direct HP loss names every opponent");
});

test("the shared enumeration: opposing active fighters only, clockwise, never teammates or eliminated fighters", () => {
  const game = yell({ mode: "standard-clash", players: 4, teams: [[0, 2], [1, 3]] });
  const [first, second, third, fourth] = game.players;
  assert.deepEqual(game.activeOpponentsOf(first).map((player) => player.id), [second.id, fourth.id]);
  assert.deepEqual(game.activeOpponentsOf(second).map((player) => player.id), [third.id, first.id], "clockwise from the asking seat");
  fourth.eliminated = true;
  assert.deepEqual(game.activeOpponentsOf(first).map((player) => player.id), [second.id]);
  second.hp = 0;
  assert.deepEqual(game.activeOpponentsOf(first), [], "a knocked-out fighter is out of play");
});

test("Reply-All: every opposing active fighter loses the HP; the attacker, teammates and benches do not", () => {
  const game = yell({ mode: "tag-team", players: 4, teams: [[0, 2], [1, 3]] });
  const me = game.players[game.activePlayer];
  const teammate = game.players.find((player) => player !== me && player.team === me.team);
  const [target, other] = game.activeOpponentsOf(me);
  assert.ok(teammate && target && other);
  const hpBefore = new Map(game.players.map((player) => [player.id, player.hp]));
  const benchBefore = other.roster.map((fighter) => fighter.hp);
  attackWith(game, me, replyAllAttack, target);
  const struck = lastAttack(game).damage;
  assert.equal(target.hp, hpBefore.get(target.id) - struck - 1, "the target takes its strike, then the reply");
  assert.equal(other.hp, hpBefore.get(other.id) - 1, "the untargeted opponent is on the thread too");
  assert.equal(me.hp, hpBefore.get(me.id));
  assert.equal(teammate.hp, hpBefore.get(teammate.id), "teammates are never opponents");
  other.roster.forEach((fighter, index) => { if (index !== other.activeIndex) assert.equal(fighter.hp, benchBefore[index], "a bench fighter is not active"); });
  const losses = game.events.filter((event) => event.type === "direct-hp-loss" && event.source === replyAllAttack.catalogId);
  assert.deepEqual(losses.map((event) => event.player).sort(), [target.id, other.id].sort());
});

/** A three-seat free-for-all Reply-All: the attack targets the second opponent in seat order, the first sits at `firstHp`. */
function freeForAllReply({ firstHp, targetHpOverStrike = null }) {
  const setUp = () => {
    const game = yell({ mode: "standard-clash", players: 3 });
    const me = game.players[game.activePlayer];
    const [first, target] = game.activeOpponentsOf(me);
    return { game, me, first, target };
  };
  // The strike's damage is seeded, so a rehearsal on the same table measures it.
  const rehearsal = setUp();
  attackWith(rehearsal.game, rehearsal.me, replyAllAttack, rehearsal.target);
  const struck = lastAttack(rehearsal.game).damage;
  const table = setUp();
  table.first.hp = firstHp;
  if (targetHpOverStrike !== null) table.target.hp = struck + targetHpOverStrike;
  const targetBefore = table.target.hp;
  attackWith(table.game, table.me, replyAllAttack, table.target);
  return { ...table, struck, targetBefore };
}

test("free-for-all Reply-All: the first opponent K.O.'d by the reply does not end the match; the next still loses the HP", () => {
  const { game, first, target, struck, targetBefore } = freeForAllReply({ firstHp: 1 });
  assert.ok(first.eliminated, "the reply knocked the first opponent out");
  assert.equal(game.winner, null, "another opponent is still standing");
  assert.equal(target.hp, targetBefore - struck - 1, "the rest of the thread still gets the reply");
});

test("free-for-all Reply-All: when the reply K.O.s every opponent the attacker wins, and nothing lands after the win", () => {
  const { game, me, first, target } = freeForAllReply({ firstHp: 1, targetHpOverStrike: 1 });
  assert.ok(first.eliminated && target.eliminated);
  assert.equal(game.winner, me.id);
  assert.equal(game.reason, "last-fighter-standing");
  const victory = game.events.findIndex((event) => event.type === "victory");
  assert.ok(!game.events.slice(victory).some((event) => event.type === "direct-hp-loss"), "no HP is lost once the match is decided");
});

test("Reply-All in a duel reaches the one opponent", () => {
  const game = yell({ mode: "standard-clash", players: 2 });
  const me = game.players[game.activePlayer], them = game.opponentOf(me);
  const before = them.hp;
  attackWith(game, me, replyAllAttack, them);
  assert.equal(them.hp, before - lastAttack(game).damage - 1);
});

// ---- 2. A limit shared by keyword ----------------------------------------------------------------------

test("a keyword limit needs its keyword, and is keyed by player and keyword", () => {
  assert.deepEqual(normalizeLimit({ per: "round", count: 1, sharedBy: "player+keyword", keyword: "reimburse" }), { period: "round", max: 1, ability: "", keyword: "reimburse" });
  assert.equal(normalizeLimit({ per: "round", count: 1, sharedBy: "player+keyword" }), "limit keyword");
});

test("a keyword limit is one limit whatever the case: \"Reimburse\" and \"reimburse\" share it", () => {
  const limit = (keyword) => normalizeLimit({ per: "round", count: 1, sharedBy: "player+keyword", keyword });
  assert.deepEqual(limit("Reimburse"), limit("reimburse"));
  assert.equal(limit("  "), "limit keyword");
});

test("a keyword limit must name a keyword its card prints, or the card does not run", () => {
  const program = [{ trigger: "onHit", action: "heal", target: "self", amount: 1, limit: { per: "round", count: 1, sharedBy: "player+keyword", keyword: "reimburse" } }];
  assert.deepEqual(inspectCardProgram({ tags: ["Weapon", "Reimburse"] }, program), []);
  assert.deepEqual(inspectCardProgram({ tags: ["Weapon"] }, program), ["limit keyword reimburse not printed on the card"]);
  const typo = [{ ...program[0], then: [{ ...program[0], limit: { ...program[0].limit, keyword: "reimburs" } }] }];
  assert.ok(inspectCardProgram({ tags: ["Reimburse"] }, typo).includes("limit keyword reimburs not printed on the card"), "nested operations are checked too");
});

test("a keyword limit must name a registered keyword: a type tag the card prints is not one", () => {
  const sharedByTag = (keyword) => [{ trigger: "onHit", action: "heal", target: "self", amount: 1, limit: { per: "round", count: 1, sharedBy: "player+keyword", keyword } }];
  assert.deepEqual(inspectCardProgram({ tags: ["Weapon", "Reimburse"] }, sharedByTag("weapon")), ["limit keyword weapon is not a registered keyword"]);
  assert.deepEqual(inspectCardProgram({ tags: ["Focus"] }, sharedByTag("Focus")), ["limit keyword focus is not a registered keyword"]);
});

test("the engine's limit keywords are the authoring vocabulary's keywords", () => {
  assert.deepEqual([...LIMIT_KEYWORDS].sort(), Object.keys(authoredKeywords).map((keyword) => keyword.toLowerCase()).sort());
});

test("every keyword limit in the live pack names a keyword its card prints", () => {
  const keywordLimited = livePack.cards.filter((card) => JSON.stringify(livePack.programs[card.catalogId] ?? []).includes("player+keyword"));
  assert.ok(keywordLimited.length, "the pack has keyword limits to check");
  for (const card of keywordLimited) assert.deepEqual(inspectCardProgram(card, livePack.programs[card.catalogId]).filter((reason) => reason.startsWith("limit keyword")), [], card.catalogId);
});

test("Reimburse is once per round across all of a player's Reimburse sources, not once per card", () => {
  // A second Reimburse catalog: the same printed program under another identity.
  const secondId = `${reimburseWeapon.catalogId}-SECOND-SOURCE`;
  const source = livePack.cards.find((card) => card.catalogId === reimburseWeapon.catalogId);
  const twoSources = createSecondPrintingData(base, { ...livePack, cards: [...livePack.cards, { ...source, catalogId: secondId, id: `${source.id}-second` }], programs: { ...livePack.programs, [secondId]: livePack.programs[reimburseWeapon.catalogId] } });
  const game = yell({ data: twoSources, mode: "standard-clash", players: 2 });
  const me = game.players[game.activePlayer], them = game.opponentOf(me);
  equip(game, me, twoSources.byId.get(reimburseWeapon.catalogId));
  equip(game, me, twoSources.byId.get(secondId));
  me.hp = me.maxHp - 5;
  attackWith(game, me, highJab, them);
  assert.ok(lastAttack(game).damage >= 2, "a qualifying Hit");
  assert.equal(me.hp, me.maxHp - 4, "two Reimburse sources still recover only 1 HP");
  attackWith(game, me, highJab, them);
  assert.equal(me.hp, me.maxHp - 4, "the round's Reimburse is spent");
  game.round += 1; // a new round opens a new window
  attackWith(game, me, highJab, them);
  assert.equal(me.hp, me.maxHp - 3, "the next round reimburses again");
});

// ---- 3. Hand-slot Equipment takes Hands -----------------------------------------------------------------

test("hand-slot Armor occupies its Hands like a Weapon; other Armor slots take none", () => {
  const game = yell({ mode: "standard-clash", players: 2 });
  const me = game.players[game.activePlayer];
  assert.equal(game.handsOccupiedBy(instance(game, handSlotArmor)), 1);
  assert.equal(game.handsOccupiedBy(instance(game, twoHandSlotArmor)), 2);
  assert.equal(game.handsOccupiedBy(instance(game, chestArmor)), 0);
  const shield = equip(game, me, handSlotArmor);
  equip(game, me, chestArmor);
  assert.equal(game.handsOccupied(me), 1);
  assert.deepEqual(game.equipReplacementOptions(me, instance(game, oneHandedWeapon)), [[]], "one Hand is still free");
  assert.deepEqual(game.equipReplacementOptions(me, instance(game, twoHandedWeapon)), [[shield.instanceId]], "a two-handed Weapon must replace the shield");
});

test("with both Hands full, hand-slot Armor replaces a held Weapon and the Hands limit holds", () => {
  const game = yell({ mode: "standard-clash", players: 2 });
  const me = game.players[game.activePlayer];
  const sword = equip(game, me, twoHandedWeapon);
  assert.deepEqual(game.equipReplacementOptions(me, instance(game, handSlotArmor)), [[sword.instanceId]]);
  assert.deepEqual(game.equipReplacementOptions(me, instance(game, chestArmor)), [[]], "Chest Armor never competes for Hands");
});

// ---- 4. "When your Defense card Blocks" and the Reversal ---------------------------------------------

/** A duel where `wearer` has the Block-Barrier Armor on and both fighters hold a High Jab and an Any Guard. */
function blockDuel() {
  const game = yell({ mode: "standard-clash", players: 2 });
  const active = game.players[game.activePlayer], other = game.opponentOf(active);
  for (const player of [active, other]) Object.assign(player, { def: 50, reversalUsedThisRound: false });
  return { game, active, other };
}
const barrier = (game, player) => game.statusStacks(player, "Barrier");
/** The defender Blocks with its Guard and reverses with its Jab; the original attacker then Blocks the Reversal. */
function blockAndReverse(game, attacker, defender) {
  const [defenderGuard, counter, attackerGuard] = [instance(game, anyGuard), instance(game, highJab), instance(game, anyGuard)];
  defender.hand.push(defenderGuard, counter);
  attacker.hand.push(attackerGuard);
  attackWith(game, attacker, highJab, defender, (pending) => pending.kind === "defense" ? (pending.playerId === defender.id ? defenderGuard.instanceId : attackerGuard.instanceId) : pending.kind === "reversal" ? counter.instanceId : undefined);
  assert.equal(game.events.filter((event) => event.type === "attack").slice(-2).filter((event) => event.damage === 0).length, 2, "the strike and its Reversal were both Blocked");
}

test("Equipment Block abilities fire when the wearer's Defense card Blocks", () => {
  const { game, active, other } = blockDuel();
  equip(game, other, blockBarrierArmor);
  const guardCard = instance(game, anyGuard);
  other.hand.push(guardCard);
  attackWith(game, active, highJab, other, (pending) => pending.kind === "defense" ? guardCard.instanceId : undefined);
  assert.equal(lastAttack(game).damage, 0);
  assert.equal(barrier(game, other), 1);
});

test("a Blocked Reversal is the wearer's Attack being Blocked, so it does not count", () => {
  const { game, active, other } = blockDuel();
  equip(game, other, blockBarrierArmor);
  blockAndReverse(game, active, other);
  assert.equal(barrier(game, other), 1, "only the wearer's own Block counts, not its Reversal being Blocked");
});

test("Blocking an opponent's Reversal on your own turn is your Defense card Blocking, so it counts", () => {
  const { game, active, other } = blockDuel();
  equip(game, active, blockBarrierArmor);
  blockAndReverse(game, active, other);
  assert.equal(barrier(game, active), 1, "the wearer Blocked the Reversal with its Defense card");
});
