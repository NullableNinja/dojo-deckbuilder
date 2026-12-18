// Today's Boss cards on the Second Printing Boss host (docs/second-printing-bosses-plan.md, step 2): one test per Boss
// card that runs, so a later rewrite that breaks a card fails here. Each test plays the real card under test inside the
// fixture Boss (tests/fixtures/second-printing-boss-fixture.mjs), which fills the rest of the ladder, and reads what the
// card prints from the game: Attack Power, DEF, HP, statuses, the Boss Guard and the Arsenal. The engine never looks at
// these IDs; the tests name them only to find the printed card.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, CANONICAL_STARTERS } from "../../engine/game.mjs";
// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { BOSS_EVENTS, stageFits } from "../../engine/bosses/boss-seat.mjs";
import { MARK } from "../../engine/bosses/boss-marks.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { withFixtureBoss } from "../fixtures/second-printing-boss-fixture.mjs";
import { fightLog } from "../../app/mat/mat-view.ts";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json"), learnedCombos: read("learned-combos.json") };
const coverage = read("coverage.json").cards;
const base = await loadGameData();
const LADDER = base.definition.modes.find((mode) => mode.id === "dojo-drama").boss;

const dataFor = new Map();
/** Second Printing data with the fixture Boss and these real Boss cards kept. */
function dataKeeping(ids) {
  const key = ids.join(",");
  if (!dataFor.has(key)) dataFor.set(key, createSecondPrintingData(base, withFixtureBoss(pack, { size: LADDER.arsenal.size, keep: ids }).pack));
  return dataFor.get(key);
}

/**
 * A solo game with these real cards in it, no scene in play, a player who blocks nothing by DEF, and a Boss whose DEF
 * stops nothing. The Boss is a real Profile among the cards, on a stage it fits, or else the fixture's Courier (whose
 * only rule is "on Hit, Ink Blot"), so no other Boss Rule changes the numbers a test reads.
 */
function gameWith(ids, config = {}) {
  const data = dataKeeping(ids);
  const real = ids.map((id) => data.byId.get(id)).find((card) => card?.subtype === "Boss Profile");
  const profile = real ?? data.cards.find((card) => card.name === "Fixture Courier");
  const stagePlan = config.stagePlan ?? [LADDER.stages.find((entry) => stageFits(profile, entry)).id];
  const game = new SecondPrintingBossGame(data, { seed: 5, mode: "dojo-drama", ...config, stagePlan, bossProfiles: stagePlan.map(() => profile.catalogId) });
  // No scene: the opening Location's On Reveal questions (each player in turn) are dropped with it.
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  const [player] = game.humans();
  player.def = 0; game.boss.def = 0;
  return { game, data, boss: game.boss, player };
}
const instance = (game, catalogId) => game.cardInstance(game.data.byId.get(catalogId));

/** The Boss strikes the player with a Boss Attack (in its hand, as the Boss Turn plays it). */
function bossStrikes(game, catalogId, { zone, defenseCard } = {}) {
  const attack = instance(game, catalogId);
  game.boss.hand.push(attack);
  const [player] = game.humans();
  if (defenseCard) player.hand.push(defenseCard);
  return game.resolveAttack(game.boss, player, attack, { zone: zone ?? attack.zone, defenseCard });
}
/** A player Attack card (a plain starter, or a printed card) in the player's hand. */
function playerAttack(game, catalogId = null) {
  const card = catalogId ? instance(game, catalogId) : game.cardInstance(game.data.cards.find((entry) => entry.subtype === "Starter" && Number(entry.stats?.["Attack Power"]) > 0));
  game.humans()[0].hand.push(card);
  return card;
}
/** The player declares an Attack against the Boss (the sources hear it) and it resolves. */
function playerStrikes(game, card, zone) {
  const [player] = game.humans();
  game.attackDeclared(player, game.boss, card, zone, false);
  return game.resolveAttack(player, game.boss, card, { zone });
}
/** A Defense card the player can block with (a starter Defense). */
const starterDefense = (game) => game.cardInstance(game.data.cards.find((card) => card.subtype === "Starter" && Number(card.stats?.Guard) > 0 && !game.data.secondPrinting.programs.get(card.catalogId)));
/** A Boss Attack the fixture keeps with no Power rule of its own (a control strike). */
const plainBossAttack = (game) => game.data.cards.find((card) => card.catalogId.startsWith("FIX-BAT")).catalogId;
/** The Boss's Attack Power on a plain Boss Attack, beyond its own card: what Boss markers and rules add. */
const bossBonus = (game) => { const id = plainBossAttack(game); return bossStrikes(game, id).attack - Number(game.data.byId.get(id).stats["Attack Power"]) - game.boss.atk; };
const reveal = (game, ...cards) => { game.boss.deck = [instance(game, plainBossAttack(game)), ...cards.reverse()]; return game.revealUntilAttack(game.humans()[0]); };
const startBossTurn = (game) => { game.bossTurn = { attacks: 0, firstTargetId: null }; game.beginBossTurn(); };
const nextRound = (game) => { game.round += 1; };
const guard = (game, catalogId) => { game.boss.guardCard = instance(game, catalogId); return game.boss.guardCard; };
const fixtureGuard = (game, zone) => game.data.cards.find((card) => card.catalogId.startsWith("FIX-BDF") && card.zone === zone).catalogId;

const COVERED = [];
const covers = (id, title, body) => { COVERED.push(id); test(`${id}: ${title}`, body); };

// ---- Boss Techniques ----
covers("DDB-BTQ-CORE-001", "the next Boss Attack this Boss Turn gets +1, or +2 when the solo Final Boss is Enraged; not after the turn", () => {
  const bonus = (enraged) => {
    const { game, boss } = gameWith(["DDB-BTQ-CORE-001"], { stagePlan: ["final-boss"] });
    if (enraged) boss.hp = game.stageRules().enrage.hpAtMost;
    startBossTurn(game);
    reveal(game, instance(game, "DDB-BTQ-CORE-001"));
    return [bossBonus(game), bossBonus(game)];
  };
  assert.deepEqual(bonus(false), [1, 0], "+1 once, not stacked onto the turn's other Attacks");
  assert.deepEqual(bonus(true), [2, 0]);
  const { game } = gameWith(["DDB-BTQ-CORE-001"]);
  startBossTurn(game); reveal(game, instance(game, "DDB-BTQ-CORE-001")); game.bossTurn = null;
  assert.equal(bossBonus(game), 0, "the marker ends with the Boss Turn");
});

covers("DDB-BTQ-CORE-002", "the Boss heals 2, and 1 more by discarding its face-up Guard, capped at stage Max HP", () => {
  const { game, boss } = gameWith(["DDB-BTQ-CORE-002"]);
  boss.hp = boss.maxHp - 5;
  const old = guard(game, fixtureGuard(game, "Mid"));
  reveal(game, instance(game, "DDB-BTQ-CORE-002"));
  assert.equal(boss.hp, boss.maxHp - 2);
  assert.equal(boss.guardCard, null); assert.ok(boss.discard.includes(old));
  reveal(game, instance(game, "DDB-BTQ-CORE-002"));
  assert.equal(boss.hp, boss.maxHp, "capped at the stage's Max HP; no Guard, no extra heal");
});

covers("DDB-BTQ-CORE-003", "until Honor each player's next Attack against the Boss gets -1 if its printed Power is 3+; any Attack takes the mark", () => {
  const heavy = (marked, { lightFirst = false } = {}) => {
    const { game } = gameWith(["DDB-BTQ-CORE-003"]);
    if (marked) reveal(game, instance(game, "DDB-BTQ-CORE-003"));
    if (lightFirst) playerStrikes(game, playerAttack(game), "Mid");
    return playerStrikes(game, playerAttack(game, "DDB-ATK-CORE-005"), "Low").attack;
  };
  assert.equal(heavy(true), heavy(false) - 1);
  assert.equal(heavy(true, { lightFirst: true }), heavy(false, { lightFirst: true }), "an earlier light Attack took the mark");
  const light = (marked) => { const { game } = gameWith(["DDB-BTQ-CORE-003"]); if (marked) reveal(game, instance(game, "DDB-BTQ-CORE-003")); return playerStrikes(game, playerAttack(game), "Mid").attack; };
  assert.equal(light(true), light(false), "a light Attack is not changed");
  const { game } = gameWith(["DDB-BTQ-CORE-003"]);
  reveal(game, instance(game, "DDB-BTQ-CORE-003"));
  playerStrikes(game, playerAttack(game), "Mid");
  assert.equal(game.marks().filter((mark) => mark.kind === MARK.playerNextAttack).length, 0, "the light Attack took the mark");
});

covers("DDB-BTQ-CORE-004", "removes 1 Barrier from each active player fighter, if any", () => {
  const { game, player } = gameWith(["DDB-BTQ-CORE-004"], { players: 2 });
  const [, other] = game.humans();
  game.giveStatus(player, "Barrier", 2);
  reveal(game, instance(game, "DDB-BTQ-CORE-004"));
  assert.equal(game.statusStacks(player, "Barrier"), 1);
  assert.equal(game.statusStacks(other, "Barrier"), 0);
});

covers("DDB-BTQ-CORE-005", "until Honor the Boss gets +1 DEF and its Attacks -1 Power; copies do not stack", () => {
  const { game, boss } = gameWith(["DDB-BTQ-CORE-005"]);
  boss.def = 2;
  reveal(game, instance(game, "DDB-BTQ-CORE-005"), instance(game, "DDB-BTQ-CORE-005"));
  assert.equal(game.trainingCharacterDefense(boss), 3);
  assert.equal(bossBonus(game), -1);
  assert.equal(bossBonus(game), -1, "on every Boss Attack until Honor");
  nextRound(game);
  assert.equal(game.trainingCharacterDefense(boss), 2);
  assert.equal(bossBonus(game), 0);
});

covers("DDB-BTQ-CORE-006", "the face-up Guard goes to the bottom of the Arsenal and Boss Attacks get +1 until Honor; no Guard, nothing", () => {
  const { game, boss } = gameWith(["DDB-BTQ-CORE-006"]);
  const old = guard(game, fixtureGuard(game, "High"));
  reveal(game, instance(game, "DDB-BTQ-CORE-006"));
  assert.equal(boss.guardCard, null);
  assert.equal(boss.deck[0], old, "on the bottom (the deck draws from its end)");
  assert.equal(bossBonus(game), 1);
  const bare = gameWith(["DDB-BTQ-CORE-006"]).game;
  reveal(bare, instance(bare, "DDB-BTQ-CORE-006"));
  assert.equal(bossBonus(bare), 0);
});

// ---- Boss Defenses: Boss Guard plus one rider ----
/** The player's Attack in the Guard's zone, Blocked by the Boss's DEF (no actual HP loss). */
function blockedOnGuard(game, zone) { game.boss.def = 30; return playerStrikes(game, playerAttack(game), zone); }

covers("DDB-BDF-CORE-001", "if the Attack it meets is Blocked, the next Boss Attack before Honor gets -1 on its first strike", () => {
  const { game, boss } = gameWith(["DDB-BDF-CORE-001"]);
  guard(game, "DDB-BDF-CORE-001");
  assert.equal(blockedOnGuard(game, "High").damage, 0);
  assert.ok(boss.discard.some((card) => card.catalogId === "DDB-BDF-CORE-001"), "the Guard is spent");
  boss.def = 0;
  assert.equal(bossBonus(game), -1);
  assert.equal(bossBonus(game), 0, "first strike of the next Boss Attack only");
  const other = gameWith(["DDB-BDF-CORE-001"]).game;
  guard(other, "DDB-BDF-CORE-001");
  blockedOnGuard(other, "Mid");
  other.boss.def = 0;
  assert.equal(bossBonus(other), 0, "an Attack in another zone does not meet it");
});

covers("DDB-BDF-CORE-002", "while it is the face-up Boss Guard, Boss Attacks get -1 Power", () => {
  const { game, boss } = gameWith(["DDB-BDF-CORE-002"]);
  guard(game, "DDB-BDF-CORE-002");
  assert.equal(bossBonus(game), -1);
  boss.guardCard = null;
  assert.equal(bossBonus(game), 0);
});

covers("DDB-BDF-CORE-003", "if the Attack it meets is Blocked, its attacker loses 1 HP directly", () => {
  const { game, player } = gameWith(["DDB-BDF-CORE-003"]);
  guard(game, "DDB-BDF-CORE-003");
  const hp = player.hp;
  blockedOnGuard(game, "Mid");
  assert.equal(player.hp, hp - 1);
});

covers("DDB-BDF-CORE-004", "a Kick it would meet gets -1 Power on its first strike; another Attack does not", () => {
  const strike = (catalogId, withGuard) => { const { game } = gameWith(["DDB-BDF-CORE-004"]); if (withGuard) guard(game, "DDB-BDF-CORE-004"); const card = playerAttack(game, catalogId); game.attackDeclared(game.humans()[0], game.boss, card, "Low", false); return game.heardAttackPower(card); };
  assert.equal(strike("DDB-ATK-CORE-005", true), -1, "a Low Kick");
  assert.equal(strike("DDB-ATK-CORE-005", false), 0);
  assert.equal(strike("DDB-ATK-PPR-001", true), 0, "a Punch, not a Kick");
});

covers("DDB-BDF-CORE-005", "if the Attack it meets is Blocked, remove 1 Barrier from its attacker", () => {
  const { game, player } = gameWith(["DDB-BDF-CORE-005"]);
  guard(game, "DDB-BDF-CORE-005");
  game.giveStatus(player, "Barrier", 2);
  blockedOnGuard(game, "Mid");
  assert.equal(game.statusStacks(player, "Barrier"), 1);
});

covers("DDB-BDF-CORE-006", "if another Boss Defense replaces it while face up, the Boss heals 1, capped at stage Max HP", () => {
  const { game, boss } = gameWith(["DDB-BDF-CORE-006"]);
  boss.hp = boss.maxHp - 3;
  guard(game, "DDB-BDF-CORE-006");
  reveal(game, instance(game, fixtureGuard(game, "Low")));
  assert.equal(boss.hp, boss.maxHp - 2);
  reveal(game, instance(game, fixtureGuard(game, "Mid")));
  assert.equal(boss.hp, boss.maxHp - 2, "only when it is the one replaced");
});

// ---- Boss Profiles ----
covers("DDB-BPR-CORE-002", "each player's second Attack against the Boss each round gets -2 if declared in the zone of their first", () => {
  const second = (firstZone, secondZone) => {
    const { game } = gameWith(["DDB-BPR-CORE-002"]);
    playerStrikes(game, playerAttack(game), firstZone);
    const card = playerAttack(game);
    game.attackDeclared(game.humans()[0], game.boss, card, secondZone, false);
    return game.heardAttackPower(card);
  };
  assert.equal(second("Mid", "Mid"), -2);
  assert.equal(second("Mid", "Low"), 0);
  const { game } = gameWith(["DDB-BPR-CORE-002"]);
  for (let count = 0; count < 2; count += 1) playerStrikes(game, playerAttack(game), "High");
  const third = playerAttack(game); game.attackDeclared(game.humans()[0], game.boss, third, "High", false);
  assert.equal(game.heardAttackPower(third), 0, "the third is not changed");
  nextRound(game);
  const fresh = playerAttack(game); game.attackDeclared(game.humans()[0], game.boss, fresh, "High", false);
  assert.equal(game.heardAttackPower(fresh), 0, "a new round starts the count again");
});

covers("DDB-BPR-CORE-003", "the first Guard replacement each round arms +2 on the next Boss Attack; the first placement does not", () => {
  const { game } = gameWith(["DDB-BPR-CORE-003"]);
  reveal(game, instance(game, fixtureGuard(game, "Low")));
  assert.equal(bossBonus(game), 0, "placing the first Guard does not qualify");
  reveal(game, instance(game, fixtureGuard(game, "Mid")));
  reveal(game, instance(game, fixtureGuard(game, "High")));
  assert.equal(bossBonus(game), 2);
  assert.equal(bossBonus(game), 0, "once per round, taken by one Attack");
});

covers("DDB-BPR-CORE-004", "once per player per round, a Flow Attack that Hits the Boss gives its attacker Wet Floor", () => {
  const { game, player } = gameWith(["DDB-BPR-CORE-004"]);
  const flowHit = (flow) => { player.nextAttackFlow = flow; player.nextAttackPower = 5; return playerStrikes(game, playerAttack(game), "Mid"); };
  assert.ok(flowHit(false).damage > 0);
  assert.equal(game.statusStacks(player, "Wet Floor"), 0, "not a Flow Attack");
  flowHit(true);
  assert.equal(game.statusStacks(player, "Wet Floor"), 1);
  game.takeStatus(player, "Wet Floor");
  flowHit(true);
  assert.equal(game.statusStacks(player, "Wet Floor"), 0, "once per player per round");
});

covers("DDB-BPR-CORE-005", "after the team's third Attack card against the Boss each round resolves, that attacker gets Stapled (Mid)", () => {
  const { game, player } = gameWith(["DDB-BPR-CORE-005"], { players: 2 });
  const [, other] = game.humans();
  const strike = (attacker) => {
    const card = playerAttack(game);
    game.humans()[0].hand.splice(game.humans()[0].hand.indexOf(card), 1); attacker.hand.push(card);
    game.attackDeclared(attacker, game.boss, card, "Mid", false);
    game.resolveAttack(attacker, game.boss, card, { zone: "Mid" });
  };
  strike(player); strike(other);
  assert.equal(game.statusStacks(player, "Stapled") + game.statusStacks(other, "Stapled"), 0);
  strike(player);
  assert.equal(game.statusStacks(player, "Stapled"), 1, "the third, whoever's it is");
  game.takeStatus(player, "Stapled");
  strike(other); strike(other);
  assert.equal(game.statusStacks(other, "Stapled"), 0, "once per round");
});

covers("DDB-BPR-CORE-006", "Boss Attacks get +1 against a fighter with at least 3 permanent Equipment cards", () => {
  const { game, player } = gameWith(["DDB-BPR-CORE-006"]);
  assert.equal(bossBonus(game), 0);
  const gear = game.data.cards.filter((card) => card.subtype === "Gear").slice(0, 3).map((card) => game.cardInstance(card));
  player.equipment.push(...gear); player.played.push(...gear);
  assert.equal(bossBonus(game), 1);
});

covers("DDB-BPR-CORE-007", "Boss Attacks get +1 against a player who paid 5+ Focus for one Market purchase this round", () => {
  const { game, player } = gameWith(["DDB-BPR-CORE-007"]);
  const bought = game.data.cards.find((card) => card.subtype === "Kata");
  game.sourcesHearEvent(BOSS_EVENTS.marketPurchase, { player, card: bought, paid: 4 });
  assert.equal(bossBonus(game), 0);
  game.sourcesHearEvent(BOSS_EVENTS.marketPurchase, { player, card: bought, paid: 5 });
  assert.equal(bossBonus(game), 1);
  assert.equal(bossBonus(game), 1, "every Boss Attack until Honor");
  nextRound(game);
  assert.equal(bossBonus(game), 0);
});

covers("DDB-BPR-CORE-008", "once per player per round, a Defense they played that Blocks a Boss Attack costs that fighter 1 Scorch", () => {
  const { game, player } = gameWith(["DDB-BPR-CORE-008"]);
  player.def = 30;
  bossStrikes(game, plainBossAttack(game));
  assert.equal(game.statusStacks(player, "Scorch"), 0, "Blocked without a Defense card");
  bossStrikes(game, plainBossAttack(game), { defenseCard: starterDefense(game) });
  assert.equal(game.statusStacks(player, "Scorch"), 1);
  bossStrikes(game, plainBossAttack(game), { defenseCard: starterDefense(game) });
  assert.equal(game.statusStacks(player, "Scorch"), 1, "once per player per round");
});

covers("DDB-BPR-CORE-009", "once per round, a player strike of 3+ actual HP damage costs the Boss 1 more HP and its face-up Guard", () => {
  const { game, boss, player } = gameWith(["DDB-BPR-CORE-009"]);
  guard(game, fixtureGuard(game, "High"));
  player.nextAttackPower = 6;
  const hp = boss.hp;
  const result = playerStrikes(game, playerAttack(game), "Mid");
  assert.ok(result.damage >= 3);
  assert.equal(boss.hp, hp - result.damage - 1);
  assert.equal(boss.guardCard, null);
  player.nextAttackPower = 6;
  const again = boss.hp;
  const second = playerStrikes(game, playerAttack(game), "Mid");
  assert.equal(boss.hp, again - second.damage, "once per round");
});

covers("DDB-BPR-CORE-010", "the first Boss Attack Blocked each round arms Piercing 2 on the next Boss Attack", () => {
  const { game, player } = gameWith(["DDB-BPR-CORE-010"]);
  player.def = 30;
  const armed = () => game.marks().filter((mark) => mark.kind === MARK.nextBossAttackPiercing).map((mark) => mark.amount);
  bossStrikes(game, plainBossAttack(game));
  assert.deepEqual(armed(), [2]);
  assert.deepEqual(game.bossAttackMarks(), { attackPowerModifier: 0, piercing: 2 }, "the next Boss Attack takes it");
  bossStrikes(game, plainBossAttack(game));
  assert.deepEqual(armed(), [], "the round's second Block arms nothing");
  nextRound(game);
  bossStrikes(game, plainBossAttack(game));
  assert.deepEqual(armed(), [2], "a new round's first Block arms it again");
});

// ---- Boss Attacks ----
const power = (game, catalogId, options) => bossStrikes(game, catalogId, options).attack;

covers("DDB-BAT-CORE-004", "+2 on declaration if the target's controller holds at least 6 cards", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-004"]);
  player.hand = [];
  const low = power(game, "DDB-BAT-CORE-004");
  player.hand = Array.from({ length: 6 }, () => starterDefense(game));
  assert.equal(power(game, "DDB-BAT-CORE-004"), low + 2);
});

covers("DDB-BAT-CORE-005", "+1 if the face-up Guard protects High; afterwards the face-up Guard is discarded", () => {
  const { game, boss } = gameWith(["DDB-BAT-CORE-005"]);
  guard(game, fixtureGuard(game, "Mid"));
  const plain = power(game, "DDB-BAT-CORE-005");
  assert.equal(boss.guardCard, null, "discarded after the strike");
  guard(game, fixtureGuard(game, "High"));
  assert.equal(power(game, "DDB-BAT-CORE-005"), plain + 1);
});

covers("DDB-BAT-CORE-007", "on Hit, the target gets Denied", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-007"]);
  assert.ok(bossStrikes(game, "DDB-BAT-CORE-007").damage > 0);
  assert.equal(game.statusStacks(player, "Denied"), 1);
});

covers("DDB-BAT-CORE-011", "+2 on declaration if the target's controller has spent Tempo this round", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-011"]);
  player.tempo = true;
  const fresh = power(game, "DDB-BAT-CORE-011");
  player.tempo = false;
  assert.equal(power(game, "DDB-BAT-CORE-011"), fresh + 2);
});

covers("DDB-BAT-CORE-013", "+2 on declaration if the target's controller has not begun a turn this round", () => {
  const { game, boss, player } = gameWith(["DDB-BAT-CORE-013"]);
  game.phase = "Yell";
  game.turnOrder = [player.id, boss.id]; game.turnOrderPosition = 1;
  const begun = power(game, "DDB-BAT-CORE-013");
  game.turnOrder = [boss.id, player.id]; game.turnOrderPosition = 0;
  assert.equal(power(game, "DDB-BAT-CORE-013"), begun + 2);
});

covers("DDB-BAT-CORE-015", "+2 if the previous Boss Attack this Boss Turn was declared High, otherwise Piercing 1", () => {
  const strike = (previous) => {
    const { game } = gameWith(["DDB-BAT-CORE-015"]);
    startBossTurn(game); game.bossTurn.zones = previous;
    let declared = null;
    const apply = game.applyCardEffects.bind(game);
    game.applyCardEffects = (player, card, trigger, context) => { const result = apply(player, card, trigger, context); if (trigger === "onAttackDeclared" && card.catalogId === "DDB-BAT-CORE-015") declared = result; return result; };
    return { attack: power(game, "DDB-BAT-CORE-015"), piercing: declared.piercing ?? 0 };
  };
  const high = strike(["High"]); const other = strike(["Mid"]); const first = strike([]);
  assert.equal(high.attack, other.attack + 2);
  assert.equal(high.piercing, 0);
  assert.equal(other.piercing, 1);
  assert.deepEqual(first, other, "the turn's first Attack has no previous one");
});

covers("DDB-BAT-CORE-016", "after it resolves the Boss gets -1 DEF until Honor (minimum 0), not stacked across copies", () => {
  const { game, boss } = gameWith(["DDB-BAT-CORE-016"]);
  boss.def = 1;
  bossStrikes(game, "DDB-BAT-CORE-016"); bossStrikes(game, "DDB-BAT-CORE-016");
  assert.equal(game.trainingCharacterDefense(boss), 0);
  boss.def = 0;
  assert.equal(game.trainingCharacterDefense(boss), 0, "never below 0");
  nextRound(game); boss.def = 1;
  assert.equal(game.trainingCharacterDefense(boss), 1);
});

covers("DDB-BAT-CORE-018", "on Hit, the target gets Paper Cut", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-018"]);
  bossStrikes(game, "DDB-BAT-CORE-018");
  assert.equal(game.statusStacks(player, "Paper Cut"), 1);
});

covers("DDB-BAT-CORE-019", "if it is Blocked, the Boss loses 1 HP directly", () => {
  const { game, boss, player } = gameWith(["DDB-BAT-CORE-019"]);
  const hp = boss.hp;
  bossStrikes(game, "DDB-BAT-CORE-019");
  assert.equal(boss.hp, hp, "a Hit costs the Boss nothing");
  player.def = 30;
  bossStrikes(game, "DDB-BAT-CORE-019", { defenseCard: starterDefense(game) });
  assert.equal(boss.hp, hp - 1);
});

/** A real Second Printing card of this subtype whose printed stat matches, equipped to the fighter. */
function equip(game, player, subtype, stat, value) {
  const card = game.cardInstance(game.data.cards.find((entry) => entry.subtype === subtype && String(entry.stats?.[stat]) === value));
  player.equipment.push(card); player.played.push(card);
  return card;
}
/** What a Boss Attack's own program added to its strike as it was declared (its passive and declaration effects). */
function declaredBy(game, catalogId, options) {
  const added = {};
  const apply = game.applyCardEffects.bind(game);
  game.applyCardEffects = (player, card, trigger, context) => {
    const result = apply(player, card, trigger, context);
    if (card?.catalogId === catalogId && ["passive", "onAttackDeclared"].includes(trigger)) Object.assign(added, { piercing: result.piercing ?? 0 });
    return result;
  };
  const result = bossStrikes(game, catalogId, options);
  game.applyCardEffects = apply;
  return { ...result, piercing: added.piercing };
}
/** The choice the player is now asked (a program choice waits for its player once the strike is over). */
const pendingFor = (game, player) => (game.pendingChoice?.playerId === player.id ? game.pendingChoice : null);
const realOf = (game, test) => game.data.cards.find(test);

covers("DDB-BAT-CORE-001", "Piercing 1 unless the target has Feet Armor equipped; on Hit their Feet Armor is exhausted", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-001"]);
  assert.equal(declaredBy(game, "DDB-BAT-CORE-001").piercing, 1, "no Feet Armor: Piercing 1");
  const boots = equip(game, player, "Defense Equipment", "Slot", "Feet");
  const armored = declaredBy(game, "DDB-BAT-CORE-001");
  assert.equal(armored.piercing, 0, "Feet Armor equipped: no Piercing");
  assert.ok(armored.damage > 0);
  assert.ok(game.equipmentIsExhausted(player, boots), "on Hit, the Feet Armor is exhausted");
  assert.ok(player.equipment.includes(boots), "exhausted, still equipped");
  assert.equal(declaredBy(game, "DDB-BAT-CORE-001").piercing, 0, "an exhausted Feet Armor is still equipped");
});

covers("DDB-BAT-CORE-003", "+1 if both the target's Hands are occupied; on Hit their Accessory is exhausted", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-003"]);
  const free = power(game, "DDB-BAT-CORE-003");
  equip(game, player, "Weapon", "Hands", "2");
  assert.equal(game.handsOccupied(player), 2);
  const accessory = equip(game, player, "Gear", "Slot", "Accessory");
  assert.equal(power(game, "DDB-BAT-CORE-003"), free + 1, "both Hands occupied (the Weapon's ATK aside, it is the target's)");
  assert.ok(game.equipmentIsExhausted(player, accessory), "on Hit, the Accessory is exhausted");
});

covers("DDB-BAT-CORE-006", "deals at most 3 damage before Barrier; on Hit the target's controller discards 1 card of their choice", () => {
  const { game, boss, player } = gameWith(["DDB-BAT-CORE-006"]);
  boss.atk = 10;
  const [keep, toss] = [starterDefense(game), playerAttack(game)];
  player.hand = [keep, toss];
  assert.equal(bossStrikes(game, "DDB-BAT-CORE-006").damage, 3, "capped at 3");
  const choice = pendingFor(game, player);
  assert.ok(choice, "the struck player chooses the card");
  assert.deepEqual(choice.options.map((option) => option.id).sort(), [keep.instanceId, toss.instanceId].sort());
  game.resolveChoice({ optionId: toss.instanceId });
  assert.deepEqual(player.hand, [keep]);
  assert.ok(player.discard.includes(toss));
  player.hand = [];
  game.giveStatus(player, "Barrier", 2);
  assert.equal(bossStrikes(game, "DDB-BAT-CORE-006").damage, 1, "the cap comes before Barrier");
  assert.equal(pendingFor(game, player), null, "an empty hand discards nothing");
});

covers("DDB-BAT-CORE-008", "on Hit, the target's next paid Market purchase this round costs +1 (one surcharge from this card; paying or Honor ends it)", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-008"]);
  const card = game.market.find((entry) => game.purchaseCost(player, entry) > 0);
  const price = game.purchaseCost(player, card);
  bossStrikes(game, "DDB-BAT-CORE-008"); bossStrikes(game, "DDB-BAT-CORE-008");
  assert.equal(game.purchaseCost(player, card), price + 1, "+1, not stacked with itself");
  player.focus = 20; game.phase = "Ascend"; game.activePlayer = player.id;
  assert.ok(game.buy(player, card));
  assert.equal(player.focus, 20 - price - 1, "the purchase paid it");
  const next = game.market.find((entry) => game.purchaseCost(player, entry) > 0);
  const nextPrice = game.purchaseCost(player, next);
  bossStrikes(game, "DDB-BAT-CORE-008");
  assert.equal(game.purchaseCost(player, next), nextPrice + 1);
  nextRound(game);
  assert.equal(game.purchaseCost(player, next), nextPrice, "the next Honor ends it");
});

covers("DDB-BAT-CORE-009", "ignores Guard a Location's Ongoing rule grants; the played Defense's own Guard, DEF and Armor still apply", () => {
  // "Each player's first Defense here each round gets +2 Guard if no Armor covers the incoming zone" (an Ongoing rule).
  const scene = "DDB-LOC-CORE-019";
  const block = (attack, { withScene }) => {
    const { game, player } = gameWith(["DDB-BAT-CORE-009"]);
    if (withScene) game.currentLocation = game.cardInstance(game.data.byId.get(scene));
    player.def = 1;
    return bossStrikes(game, attack(game), { zone: "Low", defenseCard: starterDefense(game) }).block;
  };
  const control = block(plainBossAttack, { withScene: false });
  assert.equal(block(plainBossAttack, { withScene: true }), control + 2, "the Location gives a plain Attack's Defense +2 Guard");
  assert.equal(block(() => "DDB-BAT-CORE-009", { withScene: true }), control, "this strike ignores it; DEF and the Defense's own Guard remain");
});

covers("DDB-BAT-CORE-010", "on Hit, the target's controller may discard 1 card; if they do not, that fighter cannot make a Reversal before the next Honor", () => {
  const keepHand = gameWith(["DDB-BAT-CORE-010"]);
  keepHand.player.hand = [starterDefense(keepHand.game)];
  bossStrikes(keepHand.game, "DDB-BAT-CORE-010");
  const choice = pendingFor(keepHand.game, keepHand.player);
  assert.deepEqual(choice.options.map((option) => option.label), ["Discard one card", "Keep your hand"]);
  keepHand.game.resolveChoice({ optionId: choice.options[1].id });
  assert.equal(keepHand.player.hand.length, 1);
  assert.ok(keepHand.game.restricted(keepHand.player.id, "normalReversal"), "no Reversal before the next Honor");

  const pays = gameWith(["DDB-BAT-CORE-010"]);
  const card = starterDefense(pays.game);
  pays.player.hand = [card];
  bossStrikes(pays.game, "DDB-BAT-CORE-010");
  pays.game.resolveChoice({ optionId: pendingFor(pays.game, pays.player).options[0].id });
  const pick = pendingFor(pays.game, pays.player);
  if (pick) pays.game.resolveChoice({ optionId: card.instanceId });
  assert.deepEqual(pays.player.hand, [], "the discard was paid");
  assert.ok(pays.player.discard.includes(card));
  assert.equal(pays.game.restricted(pays.player.id, "normalReversal"), false, "paid: Reversals stay open");

  const empty = gameWith(["DDB-BAT-CORE-010"]);
  empty.player.hand = [];
  bossStrikes(empty.game, "DDB-BAT-CORE-010");
  assert.equal(pendingFor(empty.game, empty.player), null, "no card: they keep their hand, unasked");
  assert.ok(empty.game.restricted(empty.player.id, "normalReversal"));
  empty.game.round += 1;
  empty.game.startTurn(empty.player);
  assert.equal(empty.game.restricted(empty.player.id, "normalReversal"), false, "gone after the next Honor");
});

covers("DDB-BAT-CORE-012", "on Hit, the target's controller reveals their hand and discards 1 Defense of their choice, if able", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-012"]);
  const attack = playerAttack(game);
  const [first, second] = [starterDefense(game), starterDefense(game)];
  player.hand = [attack, first, second];
  bossStrikes(game, "DDB-BAT-CORE-012");
  assert.deepEqual(game.events.findLast((event) => event.type === "cards-revealed").cards.length, 3, "the whole hand is revealed");
  const choice = pendingFor(game, player);
  assert.deepEqual(choice.options.map((option) => option.id).filter((id) => id !== "done").sort(), [first.instanceId, second.instanceId].sort(), "only Defenses");
  game.resolveChoice({ optionId: second.instanceId });
  assert.deepEqual(player.hand, [attack, first]);
  bossStrikes(game, "DDB-BAT-CORE-012");
  assert.deepEqual(player.hand, [attack], "one Defense left: it is discarded without asking");
  bossStrikes(game, "DDB-BAT-CORE-012");
  assert.deepEqual(player.hand, [attack], "no Defense: nothing");
});

covers("DDB-BAT-CORE-014", "on Hit, the target cannot voluntarily tag at its controller's next Initiate; the restriction ends after that turn", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-014"], { rosters: [["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"]] });
  assert.ok(game.tagActions(player).length > 0, "a benched fighter could tag in");
  bossStrikes(game, "DDB-BAT-CORE-014");
  assert.deepEqual(game.tagActions(player), [], "the struck fighter cannot tag out");
  game.startTurn(player);
  assert.deepEqual(game.tagActions(player), [], "during that Initiate");
  game.hide(player);
  assert.ok(game.tagActions(player).length > 0, "removed after that Initiate's turn");
});

covers("DDB-BAT-CORE-017", "on Hit, every other active player fighter loses 1 HP directly; nobody else in solo", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-017"], { players: 2 });
  const [, other] = game.humans();
  const [hp, otherHp] = [player.hp, other.hp];
  const result = bossStrikes(game, "DDB-BAT-CORE-017");
  assert.equal(player.hp, hp - result.damage, "the target takes only the strike");
  assert.equal(other.hp, otherHp - 1);
  const solo = gameWith(["DDB-BAT-CORE-017"]);
  const before = solo.boss.hp;
  bossStrikes(solo.game, "DDB-BAT-CORE-017");
  assert.equal(solo.boss.hp, before, "the Boss is not a player fighter");
});

test("a choice a Boss card hands the struck player names that card; the reveal, surcharge and restriction reach the fight log", () => {
  const asked = (catalogId) => {
    const { game, player } = gameWith([catalogId]);
    player.hand = [starterDefense(game), playerAttack(game)];
    bossStrikes(game, catalogId);
    return { game, player, prompt: pendingFor(game, player)?.prompt };
  };
  const meeting = asked("DDB-BAT-CORE-010");
  assert.equal(meeting.prompt, "Eight-Hour Mandatory Meeting: Choose one", "the Boss Attack that asks is named");
  meeting.game.resolveChoice({ optionId: pendingFor(meeting.game, meeting.player).options[1].id });
  const human = meeting.player.id;
  assert.ok(fightLog(meeting.game, human).includes("Eight-Hour Mandatory Meeting: You cannot make a Reversal before the next Honor."));
  assert.equal(asked("DDB-BAT-CORE-006").prompt, "Loading-Dock Landslide: Discard 1");
  const notice = gameWith(["DDB-BAT-CORE-012"]);
  notice.player.hand = [playerAttack(notice.game)];
  bossStrikes(notice.game, "DDB-BAT-CORE-012");
  assert.ok(fightLog(notice.game, notice.player.id).some((line) => /^Triplicate Impact Notice: You reveal Basic /.test(line)));
  const punt = gameWith(["DDB-BAT-CORE-008"]);
  bossStrikes(punt.game, "DDB-BAT-CORE-008");
  assert.ok(fightLog(punt.game, punt.player.id).includes("Parking-Meter Punt: your next paid Market purchase this round costs 1 more Focus."));
  // A player's own card asks without a name, as before.
  const own = gameWith([]);
  assert.equal(own.game.choiceAsker(own.player, { sourceId: (own.player.hand[0] ?? own.player.deck[0]).instanceId, catalogId: "x" }), null);
});

covers("DDB-BAT-CORE-020", "+2 on declaration if the target's controller holds 3 or fewer cards; on Hit that player draws 1", () => {
  const { game, player } = gameWith(["DDB-BAT-CORE-020"]);
  player.hand = Array.from({ length: 4 }, () => starterDefense(game));
  const full = power(game, "DDB-BAT-CORE-020");
  assert.equal(player.hand.length, 5, "on Hit, they drew 1");
  player.hand = Array.from({ length: 3 }, () => starterDefense(game));
  assert.equal(power(game, "DDB-BAT-CORE-020"), full + 2);
});

covers("DDB-BPR-CORE-001", "after each player's first Kata play each round resolves, the Boss gains 1 Barrier (cap 3), which expires at the end of its next Boss Turn", () => {
  const { game, boss, player } = gameWith(["DDB-BPR-CORE-001"], { players: 2 });
  const [, other] = game.humans();
  const kata = realOf(game, (card) => card.subtype === "Kata");
  const attack = realOf(game, (card) => card.subtype === "Attack");
  const plays = (who, card) => game.sourcesHearEvent(BOSS_EVENTS.cardPlayed, { player: who, card, subtype: card.subtype, phase: "Yell" });
  plays(player, attack);
  assert.equal(game.statusStacks(boss, "Barrier"), 0, "an Attack is not a Kata");
  plays(player, kata);
  assert.equal(game.statusStacks(boss, "Barrier"), 1);
  plays(player, kata);
  assert.equal(game.statusStacks(boss, "Barrier"), 1, "only that player's first Kata play this round");
  plays(other, kata);
  assert.equal(game.statusStacks(boss, "Barrier"), 2, "each player's first");
  nextRound(game);
  plays(player, kata); plays(other, kata);
  assert.equal(game.statusStacks(boss, "Barrier"), 3, "capped at 3");
  startBossTurn(game);
  game.endBossTurn();
  assert.equal(game.statusStacks(boss, "Barrier"), 0, "it expires at the end of the Boss's next Boss Turn");
});

test("seeded games with every running real Boss card (fixture Attacks fill the Arsenal) play to a finish, invariants clean", () => {
  const running = coverage.filter((card) => card.type.startsWith("Boss") && card.type !== "Boss Stage" && card.status === "runs").map((card) => card.catalogId);
  const data = createSecondPrintingData(base, withFixtureBoss(pack, { size: LADDER.arsenal.size, keep: running, attacksOnly: true }).pack);
  for (const players of [1, 2]) {
    const result = new SecondPrintingBossGame(data, { seed: 9, mode: "dojo-drama", players }).run({ policy: baselinePolicy, maxSteps: 100000 });
    assert.notEqual(result.winner, null);
    assert.deepEqual(result.invariantFailures ?? [], []);
  }
});

test("every Boss card this test file covers runs; the ones it does not still say why", () => {
  const boss = coverage.filter((card) => card.type.startsWith("Boss"));
  for (const id of COVERED) assert.equal(boss.find((card) => card.catalogId === id)?.status, "runs", id);
  for (const card of boss.filter((entry) => entry.status !== "runs")) assert.ok(card.blockers.length > 0, card.catalogId);
});

/**
 * The same Boss cards under new IDs and names (programs unchanged) play the same seeded games: no Boss rule anywhere
 * reads a card's ID or name. Card order is kept, so the seeded shuffles and Profile draws are the same; the log of the
 * renamed game, mapped back, must equal the original's.
 */
test("renamed copies of every running Boss card (new IDs and names, same programs) play the same seeded games", () => {
  // The shared Arsenal's cards (the CORE set; revision 3's BBZ signature cards are never dealt by this game).
  const running = new Set(coverage.filter((card) => card.type.startsWith("Boss") && card.type !== "Boss Stage" && card.status === "runs" && card.catalogId.includes("-CORE-")).map((card) => card.catalogId));
  const renames = [];
  const rename = (card) => {
    if (!running.has(card.catalogId)) return card;
    const copy = { ...card, catalogId: card.catalogId.replace("-CORE-", "-COPY-"), id: `${card.id}-copy`, name: `${card.name} (Copy)` };
    renames.push([copy.catalogId, card.catalogId], [copy.id, card.id], [copy.name, card.name]);
    return copy;
  };
  const renamedPack = {
    ...pack,
    cards: pack.cards.map(rename),
    programs: Object.fromEntries(Object.entries(pack.programs).map(([id, program]) => [running.has(id) ? id.replace("-CORE-", "-COPY-") : id, program])),
  };
  const keepRenamed = [...running].map((id) => id.replace("-CORE-", "-COPY-"));
  const original = createSecondPrintingData(base, withFixtureBoss(pack, { size: LADDER.arsenal.size, keep: [...running], attacksOnly: true }).pack);
  const renamed = createSecondPrintingData(base, withFixtureBoss(renamedPack, { size: LADDER.arsenal.size, keep: keepRenamed, attacksOnly: true }).pack);
  assert.equal(renamed.cards.filter((card) => card.catalogId.includes("-COPY-")).length, running.size, "every renamed copy is dealt");
  const mapBack = (text) => renames.reduce((out, [now, was]) => out.split(now).join(was), text);
  for (const players of [1, 2]) for (const seed of [9, 31]) {
    const play = (data) => new SecondPrintingBossGame(data, { seed, mode: "dojo-drama", players }).run({ policy: baselinePolicy, maxSteps: 100000 });
    const was = play(original);
    const now = play(renamed);
    assert.ok(JSON.stringify(now.events).includes("-COPY-"), "the renamed cards are played");
    assert.equal(mapBack(JSON.stringify(now.events)), JSON.stringify(was.events), `${players} player(s), seed ${seed}`);
    assert.equal(now.winner, was.winner);
  }
});

test("a Boss Rule aimed at the recorded attacker reaches the player who struck the Boss, never the player the Boss struck", () => {
  const fixture = withFixtureBoss(pack, { size: LADDER.arsenal.size });
  const courier = fixture.profiles[2];
  const rule = [{ trigger: "afterResolve", action: "conditional", target: "self", conditions: [{ kind: "recordedAttackerConscious", operator: "==", value: true }],
    then: [{ action: "applyStatus", target: "opponent", status: "Ink Blot", amount: 1, options: { targetFighter: "recordedAttacker" } }] }];
  const data = createSecondPrintingData(base, { ...fixture.pack, programs: { ...fixture.pack.programs, [courier]: rule } });
  assert.ok(data.byId.get(courier), "the rule is dealt");
  const game = new SecondPrintingBossGame(data, { seed: 5, mode: "dojo-drama", stagePlan: ["rival"], bossProfiles: [courier] });
  // No scene: the opening Location's On Reveal questions (each player in turn) are dropped with it.
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  const [player] = game.humans();
  player.def = 0; game.boss.def = 0;
  bossStrikes(game, plainBossAttack(game));
  assert.equal(game.statusStacks(player, "Ink Blot"), 0, "the Boss was the attacker: the rule reaches no one");
  playerStrikes(game, playerAttack(game), "Mid");
  assert.equal(game.statusStacks(player, "Ink Blot"), 1, "the player was the attacker");
});

test("a Boss Rule may leave and read any named player flag (the large-payment flag is one instance of it)", () => {
  const fixture = withFixtureBoss(pack, { size: LADDER.arsenal.size });
  const courier = fixture.profiles[2];
  const flagging = (readFlag) => [
    { trigger: "afterResolve", action: "conditional", target: "self", conditions: [{ kind: "eventIsCompletedPlayerMarketPurchase", operator: "==", value: true }],
      then: [{ action: "conditional", target: "self", options: { procedure: "flagEventPlayerUntilHonor", automatic: true, descriptiveOnly: true, stacking: "replaceSameCatalogMarker", flag: "boughtSomething", expires: "nextHonor", scope: "player" } }] },
    { trigger: "passive", action: "conditional", target: "self", conditions: [{ kind: "targetControllerHasFlag", flag: readFlag, operator: "==", value: true }],
      then: [{ action: "modifyAttackPower", target: "source", amount: 1, options: { strike: "each", nativeEffect: "combat.modifyAttackPower" } }] },
  ];
  const bonusAfterPurchase = (readFlag) => {
    const data = createSecondPrintingData(base, { ...fixture.pack, programs: { ...fixture.pack.programs, [courier]: flagging(readFlag) } });
    if (!data.byId.get(courier)) return null;
    const game = new SecondPrintingBossGame(data, { seed: 5, mode: "dojo-drama", stagePlan: ["rival"], bossProfiles: [courier] });
    game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null;
    const [player] = game.humans();
    player.def = 0; game.boss.def = 0;
    const before = bossBonus(game);
    game.sourcesHearEvent(BOSS_EVENTS.marketPurchase, { player, card: game.data.cards.find((card) => card.subtype === "Kata"), paid: 1 });
    return [before, bossBonus(game)];
  };
  assert.deepEqual(bonusAfterPurchase("boughtSomething"), [0, 1]);
  assert.deepEqual(bonusAfterPurchase("somethingElse"), [0, 0], "another flag is not set");
  assert.equal(bonusAfterPurchase(""), null, "a flag condition without a flag name is not dealt");
});
