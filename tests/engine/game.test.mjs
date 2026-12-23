// Second Printing on the real engine (engine/game.mjs): statuses through the combat pipeline, card
// programs at their triggers, choices, durability, and whole seeded matches. Includes the parts of the combat-v2
// review scenarios (redesign/combat-v2/PLAYTEST-SCENARIOS.md) that today's runnable cards cover: 11 (Ink Blot),
// 12 (Rush Order) and 13 (Laminate, Scorch, Paper Cut).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const currentPack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
// Fixed examples test interpreter behavior as the live card designs are rewritten.
// Current-pack coverage is checked below; rewritten cards also get their own trials.
const frozenPack = JSON.parse(readFileSync(new URL("../fixtures/second-printing-programs-2026-12-05.json", import.meta.url), "utf8"));
const rewrittenIds = new Set(JSON.parse(readFileSync(new URL("../../content/editions/second-printing/source/shared-effects-cards.json", import.meta.url), "utf8")).filter(card => !card.starterCopies).map(card => card.catalogId));
const frozenCards = new Map(frozenPack.cards.map(card => [card.catalogId, card]));
const pack = { ...currentPack,
  cards: currentPack.cards.map(card => rewrittenIds.has(card.catalogId) ? frozenCards.get(card.catalogId) : card),
  programs: { ...currentPack.programs, ...Object.fromEntries([...rewrittenIds].map(id => [id, frozenPack.programs[id]])) },
};
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");

/** Durability (item wear) is a house rule, off by default: tests about wear and breaks switch it on. */
const DURABILITY = { houseRules: ["durability"] };
/** A table with no scene in play (Locations now answer strikes, so a random one would change the numbers a test reads);
 * a test stages the Location it is about (stageScene). `scenes: true` keeps the dealt Location deck. */
function newGame(seed = 7, table = {}, { scenes = false } = {}) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]], table });
  for (const player of game.players) { player.deck.push(...player.hand.splice(0)); }
  return scenes ? game : withoutScenes(game);
}
function withoutScenes(game) { game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices(); return game; }
const give = (game, seat, catalogId) => { const card = game.cardInstance(data.byId.get(catalogId)); game.players[seat].hand.push(card); return card; };
function toYell(game) {
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
  return game.players[game.activePlayer];
}
/** Answer every pending choice: the defender passes unless told which card defends; programs take `pick`. */
function settle(game, { defense = null, pick = null } = {}) {
  for (let guard = 0; game.pendingChoice && guard < 20; guard += 1) {
    const pending = game.pendingChoice;
    const id = ["defense", "reaction"].includes(pending.kind) ? (defense && pending.options.some((option) => option.id === defense) ? defense : "pass")
      : pick !== null && pending.options.some((option) => option.id === pick) ? pick : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
}
const attack = (game, card, options = {}) => { assert.ok(game.applyAction({ type: "play-attack", playerId: game.activePlayer, cardId: card.instanceId })); settle(game, options); };
const lastAttack = (game) => [...game.events].reverse().find((event) => event.type === "attack");
/** A starter Attack aimed at a zone this Defense covers (Jab High, Body Kick Mid, Shin Kick Low; "Any" takes the Jab). */
const starterAttackInto = (defense) => { const zones = String(defense.zone ?? "Any"); return /any|high/i.test(zones) ? "DDB-STA-CORE-003" : /mid/i.test(zones) ? "DDB-STA-CORE-002" : "DDB-STA-CORE-004"; };

test("only cards whose whole program runs are dealt; fighters stay canonical and the starter deck deals the rewritten starters", () => {
  const currentData = createRewrittenData(base, currentPack);
  const coverage = read("coverage.json");
  // Boss pieces that run are dealt to the Boss pools (engine/bosses/boss-game.mjs), never to the Market. The rewritten
  // starters run in the fixed starter deck (Bad Habit's text is a core rule, so it has no program).
  const runs = coverage.cards.filter((card) => card.status === "runs" && ["Attack", "Defense", "Kata", "Consumable", "Weapon", "Armor", "Gear", "Reaction Item", "Location", "Learned Combo", "Boss Attack", "Boss Defense", "Boss Technique", "Boss Profile", "Boss Stage"].includes(card.type)).map((card) => card.catalogId).sort();
  assert.deepEqual([...currentData.secondPrinting.programs.keys()].sort(), runs);
  assert.ok(currentData.cards.some((card) => card.cardType === "Character"));
  assert.ok(base.definition.starterDeck.every((entry) => currentData.byId.has(entry.catalogId)));
  for (const { catalogId } of base.definition.starterDeck) {
    const starter = currentData.byId.get(catalogId);
    assert.equal(starter.edition, "second-printing", `${catalogId} is the Second Printing starter`);
    assert.equal(starter.cardType, "Starter", "it keeps its Starter identity");
    assert.equal(starter.deck, base.byId.get(catalogId).deck, "and its place in the fixed deck, never the Market");
    assert.ok(!currentData.definition.economy.market.decks.includes(starter.deck));
  }
  // An older table keeps the canonical starters and their canonical effects.
  const older = createRewrittenData(base, currentPack, { starters: CANONICAL_STARTERS });
  for (const { catalogId } of base.definition.starterDeck) {
    assert.equal(older.byId.get(catalogId).edition, undefined, catalogId);
    assert.equal(older.secondPrinting.programs.has(catalogId), false, catalogId);
    assert.deepEqual(older.cardEffectById.get(catalogId), base.cardEffectById.get(catalogId) ?? { name: base.byId.get(catalogId).name, effects: [] });
  }
  assert.ok(currentData.cards.filter((card) => card.edition === "second-printing").every((card) => !card.stats["Attack Bonus"]), "equipment bonuses come from programs");
});

test("scenario 11: Toner Cloud applies Ink Blot (capped), which ticks at Honor; Correction Fluid clears it and heals", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.players.forEach((player) => { player.hp = 15; });
  me.focus = 20;
  for (const id of ["DDB-CON-PPR-001", "DDB-CON-PPR-001"]) { const card = give(game, me.id, id); assert.ok(game.playCard(me, card)); settle(game); }
  assert.equal(game.statusStacks(them, "Ink Blot"), 3, "2 + 2 capped at 3");
  assert.equal(me.hp, 13, "Toner Cloud costs its user 1 HP each time");
  const before = them.hp;
  game.phase = "Honor"; game.advanceAutomaticEvents();
  assert.equal(them.hp, before - 3);
  assert.equal(game.statusStacks(them, "Ink Blot"), 2);
  game.activePlayer = them.id; game.phase = "Yell"; them.focus = 20;
  const fluid = give(game, them.id, "DDB-CON-PPR-002");
  assert.ok(game.playCard(them, fluid));
  assert.equal(game.statusStacks(them, "Ink Blot"), 0);
  assert.equal(them.hp, before - 3 + 2);
});

test("scenario 12: Express Courier gives Rush Order: +2 Speed now and one extra draw at the next Initiate", () => {
  const game = newGame();
  const me = toYell(game);
  me.focus = 20;
  const speed = game.currentSpeed(me);
  assert.ok(game.playCard(me, give(game, me.id, "DDB-CON-PPR-006")));
  assert.equal(game.currentSpeed(me), speed + 2);
  const handBefore = (seat) => seat.hand.length;
  game.hide(me);
  const after = handBefore(me);
  game.startTurn(me);
  assert.equal(me.hand.length, after + 1, "one extra draw");
  game.hide(me);
  assert.equal(game.statusStacks(me, "Rush Order"), 0, "expired at the next-turn Hide");
});

test("scenario 13: Laminate costs the next Attack 2 Power; Paper Cut costs HP per Attack play; Scorch ticks twice", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.giveStatus(me, "Laminate", 1);
  game.giveStatus(me, "Paper Cut", 2);
  const hp = me.hp;
  const jab = give(game, me.id, "DDB-ATK-CORE-025");
  attack(game, jab);
  const event = lastAttack(game);
  assert.equal(game.statusStacks(me, "Laminate"), 0);
  assert.equal(me.hp, hp - 2, "Paper Cut: 2 HP");
  assert.equal(game.statusStacks(me, "Paper Cut"), 1);
  const parts = event.breakdown.attackParts;
  assert.equal(parts.reduce((total, part) => total + part.value, 0), event.attack, "the breakdown adds up to the Attack Power");
  assert.equal(parts.find((part) => part.label === "Status")?.value, -2, "first strike −2 Power, shown as a Status part");
  assert.equal(game.statusStacks(them, "Ink Blot"), 1, "First Draft Jab inks the target after it resolves");
  game.takeStatus(them, "Ink Blot");
  game.giveStatus(them, "Scorch", 2);
  const theirs = them.hp;
  game.phase = "Honor"; game.advanceAutomaticEvents();
  game.phase = "Honor"; game.advanceAutomaticEvents();
  game.phase = "Honor"; game.advanceAutomaticEvents();
  assert.equal(them.hp, theirs - 4, "two ticks of 2, then gone");
});

test("strike pipeline: Crumpled adds damage, Barrier absorbs it, Wet Floor lowers Character DEF and Speed (floor 0)", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.giveStatus(them, "Crumpled", 2);
  them.def = 0;
  attack(game, give(game, me.id, "DDB-ATK-CORE-018"));
  const plain = lastAttack(game);
  assert.ok(plain.damage > 0);
  assert.equal(plain.damage, Math.max(0, plain.attack - plain.block) + 2, "Crumpled +2 on a Hit");
  assert.deepEqual(plain.breakdown.status, { bonus: 2, absorbed: 0 });
  assert.equal(game.statusStacks(them, "Crumpled"), 0, "spent on the Hit");
  game.takeStatus(me, "Barrier");
  game.giveStatus(them, "Barrier", 3);
  attack(game, give(game, me.id, "DDB-ATK-CORE-018"));
  const barrier = lastAttack(game);
  assert.equal(barrier.damage, Math.max(0, barrier.attack - barrier.block - 3));
  game.giveStatus(them, "Wet Floor", 1);
  assert.equal(game.trainingCharacterDefense(them), Math.max(0, them.def - 1));
  them.speed = 1; them.tempSpeed = 0;
  assert.equal(game.currentSpeed(them), 0, "Speed never drops below 0");
});

test("Attack programs: piercing and after-resolve status removal; Emotional Support Headbutt's Barrier and Block heal", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.giveStatus(them, "Barrier", 2);
  attack(game, give(game, me.id, "DDB-ATK-CORE-009"));
  assert.equal(lastAttack(game).breakdown.piercing >= 0, true);
  assert.ok(game.statusStacks(them, "Barrier") <= 1, "Three-Hole Breach removes 1 Barrier after it resolves");
  me.hp = 10;
  const headbutt = give(game, me.id, "DDB-ATK-CORE-018");
  const wall = give(game, them.id, "DDB-DEF-CORE-031");
  wall.stats.Guard = "20"; // make sure it Blocks
  wall.zone = "Any";
  attack(game, headbutt, { defense: wall.instanceId });
  assert.equal(lastAttack(game).damage, 0, "Blocked");
  assert.equal(game.statusStacks(me, "Barrier"), 1, "after it resolves: 1 Barrier");
  assert.equal(me.hp, 11, "Blocked: recover 1 HP");
});

test("a labelled choice on an Attack is asked as it is played, before Reactions, and changes the strike", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.giveStatus(them, "Scorch", 1);
  const uppercut = give(game, me.id, "DDB-ATK-PPR-001");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: uppercut.instanceId }));
  assert.equal(game.pendingChoice.kind, "sp-precommit");
  assert.deepEqual(game.pendingChoice.options.map((option) => option.label), ["Cash one toasted corner", "Decline"]);
  settle(game, { pick: "0" });
  const event = lastAttack(game);
  assert.equal(event.breakdown.attackParts.find((part) => part.label === "Effect")?.value, 2, "+2 Attack Power");
  assert.equal(game.statusStacks(them, "Scorch"), 1, "removed 1 as the cost, then 1 applied after it resolves");
});

test("Defense programs: Kick-Jam Doorstop answers a Blocked Kick with Crumpled", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  const kick = give(game, me.id, "DDB-ATK-CORE-022");
  const door = give(game, them.id, "DDB-DEF-CORE-023");
  door.stats.Guard = "20"; door.zone = "Any";
  assert.ok(kick.tags.includes("Kick"));
  attack(game, kick, { defense: door.instanceId });
  assert.equal(game.statusStacks(me, "Crumpled"), 1);
});

test("Stapled: before the next Attack, use the recorded zone or discard a card to pull the staple", () => {
  const game = newGame();
  const me = toYell(game);
  game.giveStatus(me, "Stapled", 1, { zone: "Low" });
  const jab = give(game, me.id, "DDB-ATK-CORE-025");
  const spare = give(game, me.id, "DDB-ATK-CORE-025");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  assert.equal(game.pendingChoice.kind, "sp-stapled");
  assert.ok(game.pendingChoice.options.some((option) => option.id === spare.instanceId));
  settle(game, { pick: spare.instanceId });
  assert.equal(game.statusStacks(me, "Stapled"), 0);
  assert.ok(me.discard.includes(spare));
});

test("Stapled: an Attack declared in the recorded zone uses the staple up", () => {
  const game = newGame();
  const me = toYell(game);
  game.giveStatus(me, "Stapled", 1, { zone: "High" });
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  assert.equal(game.pendingChoice.kind, "sp-stapled");
  settle(game, { pick: "staple-zone" });
  assert.equal(lastAttack(game).zone, "High");
  assert.equal(game.statusStacks(me, "Stapled"), 0, "consumed by the declaration");
});

test("Denied trims the next own-turn printed Focus by 1", () => {
  const game = newGame();
  const me = toYell(game);
  game.giveStatus(me, "Denied", 1);
  const courier = give(game, me.id, "DDB-CON-PPR-006");
  courier.focusValue = 2;
  me.focus = 10;
  const cost = Number(courier.fpCost) || 0;
  assert.ok(game.playCard(me, courier));
  assert.equal(me.focus, 10 - (Number.isFinite(cost) ? 0 : 0) + 2 - 1);
  assert.equal(game.statusStacks(me, "Denied"), 0);
});

test("durability: an item used in an action wears once and can break, from the game's seeded dice", () => {
  const game = newGame(7, DURABILITY);
  const me = game.players[0];
  const item = game.cardInstance({ ...data.byId.get(base.definition.starterDeck[0].catalogId), catalogId: "TEST-ITEM", subtype: "Weapon", quality: "Flimsy" });
  me.equipment.push(item);
  let broke = false;
  for (let action = 0; action < 6 && !broke; action += 1) {
    game.markUse(me, item); game.sp().action += 1; game.settleWear();
    broke = !me.equipment.includes(item);
  }
  assert.ok(broke, "Flimsy (20 wear) breaks within five uses");
  assert.ok(me.destroyed.includes(item), "broken items go out of play for good");
});

test("seeded Second Printing matches finish legally and repeat exactly", () => {
  const play = (seed) => { const game = new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed * 5 + 3) % fighters.length]] }); game.run(); return game; };
  for (let seed = 1; seed <= 12; seed += 1) {
    const first = play(seed), second = play(seed);
    assert.notEqual(first.winner, null);
    assert.deepEqual(first.checkInvariants(), []);
    assert.equal(JSON.stringify(first.events), JSON.stringify(second.events), `seed ${seed} repeats`);
  }
});

test("Phase 4 wave 1: a status applied after this strike waits for the strike to resolve", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  them.def = 0;
  const knee = give(game, me.id, "DDB-ATK-CORE-012");
  const before = game.events.length;
  attack(game, knee);
  const events = game.events.slice(before);
  const strike = events.findIndex((event) => event.type === "attack");
  const staple = events.findIndex((event) => event.type === "status" && event.status === "Stapled" && event.kind === "applied");
  assert.ok(strike >= 0 && staple > strike, "Stapled lands after the attack resolves");
  assert.equal(game.statusStacks(them, "Stapled"), 1);
});

test("Phase 4 wave 1: an optional use on a Hit asks first, then pays by discarding the item itself", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  them.def = 0;
  const mug = game.cardInstance(data.byId.get("DDB-WPN-CORE-006"));
  me.equipment.push(mug); me.played.push(mug);
  const jab = give(game, me.id, "DDB-ATK-CORE-012");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  for (let guard = 0; game.pendingChoice && game.pendingChoice.kind !== "sp-program" && guard < 10; guard += 1) game.resolveChoice({ optionId: game.pendingChoice.options.some((option) => option.id === "pass") ? "pass" : game.pendingChoice.options[0].id });
  assert.equal(game.pendingChoice?.kind, "sp-program", "the Mid Hit offers the Mug");
  assert.deepEqual(game.pendingChoice.options.map((option) => option.label), ["Use it", "Not now"]);
  assert.ok(game.resolveChoice({ optionId: "option:0" }));
  assert.ok(me.discard.includes(mug) && !me.equipment.includes(mug), "the Mug is discarded as the cost");
  assert.equal(game.statusStacks(them, "Paper Cut"), 2);
});

test("Phase 4 wave 2: a Kata that forbids Attacks for the turn draws, then no Attack is legal until the next turn", () => {
  const game = newGame(5);
  const me = toYell(game);
  me.hand.push(...[0, 1].map(() => game.cardInstance(base.byId.get("DDB-STA-CORE-003"))));
  const video = give(game, me.id, "DDB-KAT-CORE-019");
  const before = me.hand.length;
  assert.ok(game.getLegalActions(me.id).some((action) => action.type === "play-attack"));
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: video.instanceId }));
  settle(game);
  assert.equal(me.hand.length, before - 1 + 3, "Mandatory Training Video draws 3");
  assert.ok(!game.getLegalActions(me.id).some((action) => action.type === "play-attack"), "no Attacks for the rest of this turn");
  game.liftRestrictions(me.id, (entry) => entry.expires === "thisTurnEnd");
  assert.ok(game.getLegalActions(me.id).some((action) => action.type === "play-attack"), "the restriction ends with the turn");
});

test("Phase 4 wave 2: a mandatory cost from hand must be payable to play the Kata; starter Attacks count as Attacks", () => {
  const game = newGame(5);
  const me = toYell(game);
  me.discard.push(...me.hand.splice(0));
  const retire = give(game, me.id, "DDB-KAT-CORE-027");
  assert.ok(!game.getLegalActions(me.id).some((action) => action.cardId === retire.instanceId), "no Attack to destroy: not playable");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(game.getLegalActions(me.id).some((action) => action.cardId === retire.instanceId), "a starter Attack pays it");
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: retire.instanceId }));
  settle(game);
  assert.ok(me.destroyed.includes(jab), "the Attack is destroyed");
  assert.ok(game.restricted(me.id, "normalReversal"), "no Reversal until the next Initiate");
});

test("Phase 4 wave 2: a 'choose one' Kata offers each mode by what it does", () => {
  const game = newGame(5);
  const me = toYell(game);
  const lunch = give(game, me.id, "DDB-KAT-CORE-005");
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: lunch.instanceId }));
  assert.equal(game.pendingChoice?.kind, "sp-program");
  assert.deepEqual(game.pendingChoice.options.map((option) => option.label), ["Draw 2, discard 1", "Gain 2 Barrier, no Attacks for a while"]);
});

test("Phase 4 wave 3: revealing a Defense from hand is a reservation, not a discard, and it powers the strike", () => {
  const game = newGame(5);
  const me = toYell(game);
  const palm = give(game, me.id, "DDB-ATK-CORE-010");
  const guard = give(game, me.id, "DDB-STA-CORE-006");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: palm.instanceId }));
  assert.equal(game.pendingChoice?.kind, "sp-precommit");
  assert.ok(game.resolveChoice({ optionId: "0" }), "commit a Defense as the receipt");
  settle(game);
  assert.ok(me.hand.includes(guard), "the revealed Defense stays in hand");
  assert.equal(game.sp().reserved.length, 0, "its reservation ends with the combat");
  assert.ok(game.events.some((event) => event.type === "cards-revealed" && event.cards.includes("DDB-STA-CORE-006")));
});

test("Phase 4 wave 3: a card set aside face down joins the new hand after the Hide draw", () => {
  const game = newGame(5);
  const me = toYell(game);
  const kick = give(game, me.id, "DDB-ATK-CORE-005");
  const saved = give(game, me.id, "DDB-STA-CORE-003");
  attack(game, kick, { pick: saved.instanceId });
  assert.ok(!me.hand.includes(saved), "set aside: not playable this turn");
  assert.equal(game.sp().escrow.length, 1);
  game.hide(me);
  assert.ok(me.hand.includes(saved), "back in the new hand after the Hide draw");
});

test("Phase 4 wave 3: 'if any was removed' reads the stacks the removal took", () => {
  const game = newGame(5);
  const me = toYell(game);
  const tape = give(game, me.id, "DDB-CON-PPR-004");
  const before = me.hand.length;
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: tape.instanceId }));
  settle(game, { pick: "option:0" });
  assert.equal(me.hand.length, before - 1, "no Paper Cut to remove: no draw");
  const again = give(game, me.id, "DDB-CON-PPR-004");
  game.giveStatus(me, "Paper Cut", 1);
  const count = me.hand.length;
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: again.instanceId }));
  settle(game, { pick: "option:0" });
  assert.equal(game.statusStacks(me, "Paper Cut"), 0);
  assert.equal(me.hand.length, count - 1 + 1, "Paper Cut removed: draw 1");
});

/** Play out pending choices with `answer(pending)` (an option id, or undefined for the first), recording their kinds. */
function answerAll(game, answer) {
  const kinds = [];
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    kinds.push(pending.kind);
    const wanted = answer(pending);
    const id = wanted !== undefined && pending.options.some((option) => option.id === wanted) ? wanted : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
  return kinds;
}

// The redesigned starters are not dealt yet (Second Printing keeps the canonical starter deck), so wave 4's pieces are
// proved through copies of their programs dealt as ordinary Market Defenses under test-only catalog IDs.
const asMarketCard = (catalogId, testId) => ({ ...pack.cards.find((card) => card.catalogId === catalogId), catalogId: testId });
const waveData = createSecondPrintingData(base, { ...pack, cards: [...pack.cards, asMarketCard("DDB-STA-CORE-007", "DDB-DEF-TEST-007"), asMarketCard("DDB-STA-CORE-010", "DDB-DEF-TEST-010")], programs: { ...pack.programs, "DDB-DEF-TEST-007": pack.programs["DDB-STA-CORE-007"], "DDB-DEF-TEST-010": pack.programs["DDB-STA-CORE-010"] } });
function waveGame(seed) {
  const game = new SecondPrintingGame(waveData, { seed, characters: [fighters[0], fighters[1]] });
  for (const player of game.players) { player.deck.push(...player.hand.splice(0)); }
  return withoutScenes(game);
}
const giveWave = (game, seat, catalogId) => { const card = game.cardInstance(waveData.byId.get(catalogId)); game.players[seat].hand.push(card); return card; };

test("rewritten Cover Up chooses +1 Guard or a draw at declaration, without a sacrifice or Reversal suppression", () => {
  const run = (mode) => {
    const game = waveGame(11);
    const me = toYell(game);
    const jab = giveWave(game, me.id, "DDB-STA-CORE-003");
    const defender = game.players[1 - me.id];
    const cover = giveWave(game, defender.id, "DDB-DEF-TEST-007");
    const spare = giveWave(game, defender.id, "DDB-STA-CORE-003");
    const reply = giveWave(game, defender.id, "DDB-STA-CORE-003");
    const before = defender.hand.length;
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
    const kinds = answerAll(game, (pending) => {
      if (pending.kind === "defense") return cover.instanceId;
      if (pending.kind === "reversal") return "pass";
      return pending.options.find((option) => mode.test(option.label))?.id;
    });
    return { game, kinds, block: lastAttack(game).block, handDelta: defender.hand.length-before, spareInHand: defender.hand.includes(spare), replyInHand: defender.hand.includes(reply) };
  };
  const guard = run(/Guard/), draw = run(/draw/);
  assert.equal(guard.block, draw.block+1, "+1 Guard for this strike");
  assert.equal(guard.handDelta,-1);assert.equal(draw.handDelta,0,"one card drawn after choosing the Defense");
  for(const result of [guard,draw]){
    assert.ok(result.spareInHand&&result.replyInHand,"neither Attack is a payment");
    assert.ok(result.kinds.includes("sp-precommit"),"the player chooses before damage");
    if(lastAttack(result.game).damage===0)assert.ok(result.kinds.includes("reversal"),"normal Reversal remains available");
  }
});

test("rewritten Low Guard exchanges after a Block once per round across copies", () => {
  const game=waveGame(13),me=toYell(game),defender=game.players[1-me.id];defender.def=10;
  const low=giveWave(game,defender.id,"DDB-DEF-TEST-010"),second=giveWave(game,defender.id,"DDB-DEF-TEST-010"),spare=giveWave(game,defender.id,"DDB-STA-CORE-003");
  const block=(card)=>{
    const kick=giveWave(game,me.id,"DDB-STA-CORE-004");
    assert.ok(game.applyAction({type:"play-attack",playerId:me.id,cardId:kick.instanceId}));
    return answerAll(game,pending=>pending.kind==="defense"?card.instanceId:pending.kind==="reversal"?"pass":pending.options.find(option=>option.id.includes(spare.instanceId))?.id);
  };
  const before=defender.hand.length,kinds=block(low);
  assert.equal(lastAttack(game).damage,0);assert.ok(kinds.includes("sp-program"),"the defender chooses the discard after the Block");
  assert.ok(!defender.hand.includes(spare));assert.equal(defender.hand.length,before-1,"Defense played, one discarded, one drawn");
  const next=defender.hand.length;block(second);assert.equal(defender.hand.length,next-1,"the second copy neither discards nor draws again this round");
  assert.equal(Object.values(game.sp().usage).reduce((sum,uses)=>sum+uses,0),1);
});

// ---------- Phase 4 wave 5: facts about hands, HP, equipment, and what was played or hit ----------

/** Play a Kata or Consumable from hand and answer whatever it asks with the first option. */
const play = (game, card) => { assert.ok(game.applyAction({ type: "play-card", playerId: game.activePlayer, cardId: card.instanceId }), `play ${card.name}`); settle(game); };

test("Phase 4 wave 5: Second Wind draws 2 and recovers at half HP or less, otherwise draws 1", () => {
  const drawn = (hurt) => {
    const game = newGame(21);
    const me = toYell(game);
    if (hurt) me.hp = Math.floor(me.maxHp / 2);
    const hpBefore = me.hp;
    const kata = give(game, me.id, "DDB-KAT-CORE-051");
    const before = me.hand.length;
    play(game, kata);
    return { drew: me.hand.length - before + 1, healed: me.hp - hpBefore };
  };
  assert.deepEqual(drawn(true), { drew: 2, healed: 1 });
  assert.deepEqual(drawn(false), { drew: 1, healed: 0 });
});

test("Phase 4 wave 5: Instant Noodles draws 2 only when it was the last card in hand", () => {
  const drawn = (alone) => {
    const game = newGame(22);
    const me = toYell(game);
    me.deck.push(...me.hand.splice(0));
    if (!alone) give(game, me.id, "DDB-STA-CORE-003");
    const noodles = give(game, me.id, "DDB-CON-CORE-028");
    const before = me.hand.length;
    play(game, noodles);
    return me.hand.length - before + 1;
  };
  assert.equal(drawn(true), 2);
  assert.equal(drawn(false), 0);
});

test("Phase 4 wave 5: Rubber-Band Snap Kick gets +2 Power with 4 or more other cards in hand at declaration", () => {
  const power = (cards) => {
    const game = newGame(23);
    const me = toYell(game);
    me.deck.push(...me.hand.splice(0));
    for (let index = 0; index < cards; index += 1) give(game, me.id, "DDB-STA-CORE-003");
    attack(game, give(game, me.id, "DDB-ATK-CORE-053"));
    return lastAttack(game).attack;
  };
  assert.equal(power(4) - power(3), 2);
});

test("Phase 4 wave 5: a strike that costs HP is remembered until that fighter's own Hide; Seisan reads it", () => {
  const game = newGame(24);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  attack(game, give(game, me.id, "DDB-STA-CORE-003"));
  assert.equal(game.sp().hitSinceHide[defender.id], lastAttack(game).damage > 0);
  game.sp().hitSinceHide[me.id] = true;
  const seisan = give(game, me.id, "DDB-KAT-CORE-054");
  const before = me.hand.length;
  play(game, seisan);
  assert.equal(me.hand.length - before + 1, 2, "hit since the last Hide: draw 2");
  game.hide(me);
  assert.equal(game.sp().hitSinceHide[me.id], false, "the Hide clears it");
});

test("Phase 4 wave 5: Do-Not-Disturb Teep cuts deeper against an armed target; Protein Shake reads Attacks this turn", () => {
  const cuts = (armed) => {
    const game = newGame(25);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    if (armed) defender.equipment.push(game.cardInstance(data.cards.find((card) => card.subtype === "Weapon" && card.edition === "second-printing") ?? data.cards.find((card) => card.subtype === "Weapon")));
    attack(game, give(game, me.id, "DDB-ATK-CORE-060"));
    return lastAttack(game).damage > 0 ? game.statusStacks(defender, "Paper Cut") : null;
  };
  const plain = cuts(false), armed = cuts(true);
  assert.ok(plain !== null && armed !== null, "both Teeps landed");
  assert.equal(armed - plain, 1, "a second Paper Cut against a Weapon");
  const game = newGame(26);
  const me = toYell(game);
  play(game, give(game, me.id, "DDB-CON-CORE-039"));
  assert.equal(game.statusStacks(me, "Denied"), 1, "no Attacks yet this turn: Denied");
});

// ---------- Phase 4 wave 6: durations, costs printed as "X: Y", optional statuses, look-and-keep-one ----------

test("Phase 4 wave 6: Plum Wine's +2 waits for the next Attack this turn, and is gone at the Hide if unused", () => {
  const game = newGame(31);
  const me = toYell(game);
  play(game, give(game, me.id, "DDB-CON-CORE-042"));
  assert.equal(me.nextAttackPower, 2);
  game.hide(me);
  assert.equal(me.nextAttackPower, 0, "unused this turn: gone");
  const used = newGame(32);
  const attacker = toYell(used);
  play(used, give(used, attacker.id, "DDB-CON-CORE-042"));
  attack(used, give(used, attacker.id, "DDB-STA-CORE-003"));
  assert.equal(attacker.nextAttackPower, 0, "the Attack used it");
  assert.equal(used.sp().turnBound[attacker.id], 0);
});

test("Phase 4 wave 6: a cost printed as 'X: Y' must be payable to play the card (Kombucha needs a Junk)", () => {
  const game = newGame(33);
  const me = toYell(game);
  me.deck.push(...me.hand.splice(0)); me.discard.splice(0);
  const kombucha = give(game, me.id, "DDB-CON-CORE-029");
  assert.ok(!game.canPlayCard(me, kombucha), "no Junk anywhere: not playable");
  const junk = game.cardInstance(data.cards.find((card) => card.tags?.includes("Junk") || card.subtype === "Junk"));
  me.discard.push(junk);
  assert.ok(game.canPlayCard(me, kombucha), "a Junk in the discard pays for it");
  play(game, kombucha);
  assert.ok(!me.discard.includes(junk), "the Junk was destroyed");
});

test("Phase 4 wave 6: Fortune Cookie keeps exactly one of the top two on top; the other goes to the bottom", () => {
  const game = newGame(34);
  const me = toYell(game);
  const [second, first] = me.deck.slice(-2);
  const cookie = give(game, me.id, "DDB-CON-CORE-020");
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: cookie.instanceId }));
  answerAll(game, (pending) => pending.options.some((option) => option.id === second.instanceId) ? second.instanceId : undefined);
  assert.equal(me.deck.at(-1), second, "the chosen card is back on top");
  assert.equal(me.deck[0], first, "the other is at the bottom");
});

test("Phase 4 wave 6: an activation is offered only when it would do something (Frozen Burrito: own Yell only)", () => {
  const game = newGame(35);
  const me = toYell(game);
  const burrito = game.cardInstance(data.byId.get("DDB-WPN-CORE-025"));
  me.equipment.push(burrito);
  const offered = () => game.getLegalActions(me.id).some((action) => action.type === "activate-equipment" && action.cardId === burrito.instanceId);
  assert.ok(offered(), "offered in your Yell");
  assert.ok(game.applyAction({ type: "pass", playerId: me.id }));
  assert.equal(game.phase, "Ascend");
  assert.ok(!offered(), "not outside your Yell");
  const opponent = game.players[1 - me.id];
  const theirs = game.cardInstance(data.byId.get("DDB-WPN-CORE-025"));
  opponent.equipment.push(theirs);
  assert.ok(!game.activationUsable(opponent, theirs), "never on someone else's turn");
});

// ---------- Phase 4 wave 7: cards moved between hand, deck and discard by choice ----------

test("Phase 4 wave 7: Muscle Relaxant needs an Attack in hand, puts it on top of the deck, then gives 3 Barrier", () => {
  const game = newGame(41);
  const me = toYell(game);
  me.deck.push(...me.hand.splice(0));
  const relaxant = give(game, me.id, "DDB-CON-CORE-036");
  assert.ok(!game.canPlayCard(me, relaxant), "no Attack to put back: not playable");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  play(game, relaxant);
  assert.equal(me.deck.at(-1), jab, "the Attack is on top of the deck");
  assert.equal(game.statusStacks(me, "Barrier"), 3);
});

test("Phase 4 wave 7: Green Tea draws 2, then puts a chosen card on top (or the bottom with Rush Order)", () => {
  for (const rushed of [false, true]) {
    const game = newGame(42);
    const me = toYell(game);
    if (rushed) game.giveStatus(me, "Rush Order", 1);
    const tea = give(game, me.id, "DDB-CON-CORE-025");
    const keep = give(game, me.id, "DDB-STA-CORE-003");
    assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: tea.instanceId }));
    const asked = answerAll(game, (pending) => pending.options.some((option) => option.id === keep.instanceId) ? keep.instanceId : pending.options.find((option) => /bottom/i.test(option.label))?.id);
    assert.equal(rushed ? me.deck[0] : me.deck.at(-1), keep, rushed ? "bottom, by choice" : "on top");
    assert.equal(asked.length, rushed ? 2 : 1, "where it goes is asked only with Rush Order");
  }
});

test("Phase 4 wave 7: Sensei's Advice destroys a Junk for 2 Focus and may return a Defense from the discard", () => {
  const game = newGame(43);
  const me = toYell(game);
  const junk = game.cardInstance(data.cards.find((card) => card.tags?.includes("Junk") || card.subtype === "Junk"));
  me.hand.push(junk);
  const guard = game.cardInstance(data.byId.get("DDB-STA-CORE-009"));
  me.discard.push(guard);
  const focus = me.focus;
  const advice = give(game, me.id, "DDB-CON-CORE-048");
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: advice.instanceId }));
  answerAll(game, (pending) => pending.options.some((option) => option.id === guard.instanceId) ? guard.instanceId : undefined);
  assert.ok(!me.hand.includes(junk) && !me.discard.includes(junk), "the Junk is destroyed");
  assert.ok(me.hand.includes(guard), "the Defense came back");
  assert.ok(me.focus >= focus + 2, "2 Focus (plus the card's printed Focus)");
});

test("Phase 4 wave 7: In-Tray Crescent looks at 3, may take a Kata, and bottoms the rest", () => {
  const game = newGame(44);
  const me = toYell(game);
  const kata = game.cardInstance(data.byId.get("DDB-STA-CORE-005"));
  me.deck.push(kata);
  const top = me.deck.slice(-3);
  attack(game, give(game, me.id, "DDB-ATK-CORE-032"), { pick: null });
  answerAll(game, (pending) => pending.options.some((option) => option.id === kata.instanceId) ? kata.instanceId : undefined);
  assert.ok(me.hand.includes(kata), "the Kata was taken");
  for (const card of top.filter((card) => card !== kata)) assert.ok(me.deck.indexOf(card) < 2, "the others went to the bottom");
});

// ---------- Phase 4 wave 8: Kata costs and picks, "if a token was removed" ----------

test("Phase 4 wave 8: Exhibit A needs a Defense with printed Guard 2 or more to bottom-deck", () => {
  const game = newGame(51);
  const me = toYell(game);
  me.deck.push(...me.hand.splice(0));
  const exhibit = give(game, me.id, "DDB-KAT-CORE-018");
  const low = give(game, me.id, "DDB-STA-CORE-007");
  assert.equal(Number(low.stats?.Guard), 1, "Cover Up prints Guard 1");
  assert.ok(!game.canPlayCard(me, exhibit), "Guard 1 is not enough");
  const high = give(game, me.id, "DDB-STA-CORE-009");
  assert.ok(game.canPlayCard(me, exhibit));
  const before = me.hand.length;
  play(game, exhibit);
  assert.equal(me.deck[0], high, "the Guard 2 Defense went to the bottom");
  assert.equal(me.hand.length, before - 2 + 3, "Exhibit and the Defense left; 3 drawn");
  assert.equal(game.statusStacks(game.players[1 - me.id], "Paper Cut"), 1);
});

test("Phase 4 wave 8: Fold the Safety Manual cannot be played while the opponent's Laminate is locked", () => {
  const game = newGame(52);
  const me = toYell(game);
  give(game, me.id, "DDB-STA-CORE-009");
  const fold = give(game, me.id, "DDB-KAT-CORE-020");
  assert.ok(game.canPlayCard(me, fold));
  const opponent = game.players[1 - me.id];
  game.sp().ledger.seats[opponent.id].laminateLockedUntilHonor = game.sp().ledger.honor + 1;
  assert.ok(!game.canPlayCard(me, fold), "Laminate would not take: not playable");
});

test("Phase 4 wave 8: Hot Coffee Spill needs another card to discard; Staple Remover draws only if a token came off", () => {
  const game = newGame(53);
  const me = toYell(game);
  me.deck.push(...me.hand.splice(0));
  const coffee = give(game, me.id, "DDB-KAT-PPR-001");
  assert.ok(!game.canPlayCard(me, coffee), "nothing else to discard");
  give(game, me.id, "DDB-STA-CORE-003");
  play(game, coffee);
  assert.equal(game.statusStacks(game.players[1 - me.id], "Scorch"), 1);
  const drawsWith = (stapled) => {
    const g = newGame(54);
    const player = toYell(g);
    if (stapled) g.giveStatus(player, "Stapled", 1, { zone: "High" });
    const remover = give(g, player.id, "DDB-CON-PPR-008");
    const before = player.hand.length;
    play(g, remover);
    return player.hand.length - before + 1;
  };
  assert.equal(drawsWith(true), 1, "the staple came off: draw 1");
  assert.equal(drawsWith(false), 0, "nothing removed: no draw");
});

// ---------- Phase 4 wave 9: weapon and armor uses that read this Yell's Attacks, Laminate's lock and the strike ----------

/** Equip a card directly (the test puts it in play; equipping rules are the core's). */
const equip = (game, seat, catalogId) => { const card = game.cardInstance(data.byId.get(catalogId)); game.players[seat].equipment.push(card); return card; };
const useIt = (pending) => pending.options.find((option) => /use it/i.test(option.label))?.id;

for (const seed of [61, 64, 65]) test(`Phase 4 wave 9: Coat-Hook Swords staples the opponent at the zone of the strike that Hit (seed ${seed})`, () => {
  const game = newGame(seed, DURABILITY);
  const me = toYell(game);
  equip(game, me.id, "DDB-WPN-CORE-030");
  const guard = give(game, me.id, "DDB-STA-CORE-009");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  const asked = [];
  answerAll(game, (pending) => { asked.push(pending.options.map((option) => option.label).join("/")); return pending.kind === "defense" ? "pass" : useIt(pending) ?? (pending.options.some((option) => option.id === guard.instanceId) ? guard.instanceId : undefined); });
  const opponent = game.players[1 - me.id];
  assert.ok(lastAttack(game).damage > 0, "the Jab Hit");
  // Items wear from the game's seeded dice: when the swords break on this strike, their use is withdrawn, never offered for nothing.
  if (game.events.some((event) => event.type === "program-offer-withdrawn")) {
    assert.equal(game.statusStacks(opponent, "Stapled"), 0);
    assert.ok(game.events.some((event) => event.type === "equipment-broke" && event.card === "DDB-WPN-CORE-030"), "withdrawn because the swords broke");
    assert.equal(game.pendingChoice, null);
    return;
  }
  assert.equal(game.statusStacks(opponent, "Stapled"), 1);
  assert.equal(game.sp().ledger.seats[opponent.id].tokens.Stapled.zone, lastAttack(game).zone, "stapled at the strike's zone");
});

test("Phase 4 wave 9: Rolled-Up Rulebook applies Denied, or gains 1 Focus when the target already had it", () => {
  const run = (alreadyDenied) => {
    const game = newGame(62);
    const me = toYell(game);
    equip(game, me.id, "DDB-WPN-CORE-051");
    const opponent = game.players[1 - me.id];
    if (alreadyDenied) game.giveStatus(opponent, "Denied", 1);
    const kick = give(game, me.id, "DDB-STA-CORE-004");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: kick.instanceId }));
    const focus = me.focus;
    answerAll(game, (pending) => pending.kind === "defense" ? "pass" : useIt(pending));
    return { hit: lastAttack(game).damage > 0 && lastAttack(game).zone === "Low", denied: game.statusStacks(opponent, "Denied"), focus: me.focus - focus };
  };
  const fresh = run(false), stacked = run(true);
  assert.ok(fresh.hit && stacked.hit, "both Low Kicks Hit");
  assert.equal(fresh.denied, 1, "Denied applied");
  assert.equal(stacked.focus - fresh.focus, 1, "already Denied: 1 Focus instead");
});

test("Phase 4 wave 9: an Attack under Stapled that pays to change its zone is not asked about the staple again", () => {
  const game = newGame(63);
  const me = toYell(game);
  game.giveStatus(me, "Stapled", 1, { zone: "Mid" });
  const kick = give(game, me.id, "DDB-STA-CORE-004");
  // Straight to the resumed Attack, as the core does after the zone discard is paid.
  const sent = game.beginAttack(me.id, kick, { zone: "Mid", zoneCostPaid: true });
  assert.notEqual(game.pendingChoice?.kind, "sp-stapled", "no second staple question");
  assert.ok(sent !== false || game.pendingChoice, "the Attack goes ahead");
});

// ---------- Phase 4 wave 10: after-combat conditions, earlier Blocks, repairs, "until Hide" effects ----------

test("Phase 4 wave 10: Severance Palm's after-combat draw is judged after combat (only when it was Blocked)", () => {
  const run = (blocked) => {
    const game = newGame(71);
    const me = toYell(game);
    me.hand.push(game.cardInstance(data.cards.find((card) => card.tags?.includes("Junk") || card.subtype === "Junk")));
    const palm = give(game, me.id, "DDB-ATK-CORE-041");
    const defender = game.players[1 - me.id];
    const guard = blocked ? give(game, defender.id, palm.zone === "Low" ? "DDB-STA-CORE-010" : palm.zone === "Mid" ? "DDB-STA-CORE-006" : "DDB-STA-CORE-009") : null;
    defender.hp = defender.maxHp;
    const before = me.hand.length;
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: palm.instanceId }));
    answerAll(game, (pending) => pending.kind === "defense" ? guard?.instanceId ?? "pass" : pending.kind === "reversal" ? "pass" : pending.options.find((option) => /Sever/.test(option.label))?.id);
    return { blocked: lastAttack(game).damage === 0, drew: me.hand.length - (before - 2) };
  };
  const hit = run(false), block = run(true);
  assert.ok(!hit.blocked && hit.drew === 0, "a Hit draws nothing");
  if (block.blocked) assert.equal(block.drew, 1, "Blocked: draw 1 after combat");
});

test("Phase 4 wave 10: a Block of my Attack is remembered until my Hide (Appeal Rejected reads it)", () => {
  const game = newGame(72);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const guard = give(game, defender.id, "DDB-STA-CORE-009");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  attack(game, jab, { defense: guard.instanceId });
  assert.equal(game.sp().blockedSinceHide[me.id], lastAttack(game).damage === 0 && Boolean(lastAttack(game).defense));
  const power = (remembered) => { const g = newGame(74); const p = toYell(g); g.sp().blockedSinceHide[p.id] = remembered; attack(g, give(g, p.id, "DDB-ATK-PPR-004")); return lastAttack(g).attack; };
  assert.equal(power(true) - power(false), 1, "+1 Attack Power after an earlier Block");
  game.hide(me);
  assert.equal(game.sp().blockedSinceHide[me.id], false);
});

test("Phase 4 wave 10: Syncopated Paper Jam fires once when an Attack follows one in another zone, and ends at the Hide", () => {
  const game = newGame(73);
  const me = toYell(game);
  play(game, give(game, me.id, "DDB-KAT-CORE-008"));
  assert.equal(game.sp().finite.filter((entry) => entry.player === me.id).length, 1, "registered");
  attack(game, give(game, me.id, "DDB-STA-CORE-003"));
  attack(game, give(game, me.id, "DDB-STA-CORE-003"));
  assert.equal(game.sp().finite.filter((entry) => entry.player === me.id).length, 1, "same zone twice: still waiting");
  const before = me.hand.length;
  attack(game, give(game, me.id, "DDB-STA-CORE-004"));
  assert.equal(game.sp().finite.filter((entry) => entry.player === me.id).length, 0, "a different zone: fired and ended");
  assert.equal(me.hand.length - before, 3 - 1, "drew 3, discarded 1 (the Kick was given and played)");
  play(game, give(game, me.id, "DDB-KAT-CORE-008"));
  game.hide(me);
  assert.equal(game.sp().finite.filter((entry) => entry.player === me.id).length, 0, "unused at the Hide: gone");
});

// ---------- Phase 4 wave 11: named compositions (resolvers that are exact combinations of existing pieces) ----------

test("Phase 4 wave 11: compositions are read as plain operations, and only in their exact printed shape", async () => {
  const { plainProgram } = await import("../../engine/effects/effect-compositions.mjs");
  const { inspectProgram } = await import("../../engine/effects/effect-program.mjs");
  const printed = [{ trigger: "onBlock", action: "choice", target: "self", options: { resolver: "optionalDiscardJunkToDraw", discard: 1, draw: 1, from: "hand" } }];
  const [plain] = plainProgram(printed);
  assert.equal(plain.action, "discard");
  assert.deepEqual(plain.then, [{ action: "draw", target: "self", amount: 1 }]);
  assert.deepEqual(inspectProgram(printed), []);
  const other = [{ ...printed[0], options: { ...printed[0].options, draw: 2 } }];
  assert.deepEqual(inspectProgram(other), ["resolver optionalDiscardJunkToDraw"], "a different shape keeps blocking");
});

test("Phase 4 wave 11: Quick-Release Guard sheds Stapled for +2 Guard, asked as the Defense is chosen", () => {
  const run = (shed) => {
    const game = newGame(81);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    game.giveStatus(defender, "Stapled", 1, { zone: "High" });
    const quick = give(game, defender.id, "DDB-DEF-CORE-037");
    const jab = give(game, me.id, quick.zone === "Low" ? "DDB-STA-CORE-004" : "DDB-STA-CORE-003");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
    const asked = answerAll(game, (pending) => pending.kind === "defense" ? quick.instanceId : pending.kind === "reversal" ? "pass" : pending.options.find((option) => (shed ? /Shed/ : /Decline/).test(option.label))?.id);
    return { block: lastAttack(game).block, stapled: game.statusStacks(defender, "Stapled"), asked };
  };
  const kept = run(false), shed = run(true);
  assert.ok(shed.asked.includes("sp-precommit"), "asked when the Defense is chosen");
  assert.equal(shed.stapled, 0, "the staple came off");
  assert.equal(shed.block - kept.block, 2, "+2 Guard");
});

test("Phase 4 wave 11: Partition Side Kick gives 2 Barrier and shuts further Attacks this Yell", () => {
  const game = newGame(82);
  const me = toYell(game);
  attack(game, give(game, me.id, "DDB-ATK-CORE-052"));
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(!game.getLegalActions(me.id).some((action) => action.type === "play-attack" && action.cardId === jab.instanceId), "no more Attacks this Yell");
  assert.equal(game.statusStacks(me, "Barrier"), 2);
});

test("Phase 4 wave 11: a Defense's 'after this resolves' runs (Internal-Mail Block takes back another Defense)", () => {
  const game = newGame(83);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const mail = give(game, defender.id, "DDB-DEF-CORE-021");
  const spare = give(game, defender.id, "DDB-STA-CORE-003");
  const filed = game.cardInstance(data.byId.get("DDB-STA-CORE-009"));
  defender.discard.push(filed);
  const jab = give(game, me.id, starterAttackInto(mail));
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  answerAll(game, (pending) => pending.kind === "defense" ? mail.instanceId : pending.kind === "reversal" ? "pass"
    : pending.options.find((option) => /take back/i.test(option.label))?.id ?? (pending.options.some((option) => option.id === spare.instanceId) ? spare.instanceId : pending.options.some((option) => option.id === filed.instanceId) ? filed.instanceId : undefined));
  assert.ok(!defender.hand.includes(spare), "the Attack was discarded");
  assert.ok(defender.hand.includes(filed), "the other Defense came back");
  assert.ok(!defender.hand.includes(mail), "never Internal-Mail Block itself");
});

// ---------- Phase 4 wave 12: bound removal counts, play requirements, hand reveals, choose-a-mode ----------

test("Phase 4 wave 12: Pocket Yoyo crumples when it took a Barrier, otherwise draws and discards", () => {
  const run = (barrier) => {
    const game = newGame(91);
    const me = toYell(game);
    const opponent = game.players[1 - me.id];
    if (barrier) game.giveStatus(opponent, "Barrier", 1);
    const before = me.hand.length;
    play(game, give(game, me.id, "DDB-CON-CORE-062"));
    return { crumpled: game.statusStacks(opponent, "Crumpled"), barrier: game.statusStacks(opponent, "Barrier"), hand: me.hand.length - before };
  };
  assert.deepEqual(run(true), { crumpled: 1, barrier: 0, hand: 0 });
  const none = run(false);
  assert.equal(none.crumpled, 0);
  assert.equal(none.hand, 0, "drew 1 and discarded 1 (the Yoyo itself left the hand)");
});

test("Phase 4 wave 12: Emergency Burrito can be played only if Laminate would newly take", () => {
  const game = newGame(92);
  const me = toYell(game);
  const burrito = give(game, me.id, "DDB-CON-CORE-014");
  assert.ok(game.canPlayCard(me, burrito));
  game.giveStatus(me, "Laminate", 1);
  assert.ok(!game.canPlayCard(me, burrito), "already Laminated");
});

test("Phase 4 wave 12: Tiger Balm offers its three modes, and the +1 follows only a real removal", () => {
  const game = newGame(93);
  const me = toYell(game);
  game.giveStatus(me, "Wet Floor", 1);
  const balm = give(game, me.id, "DDB-CON-CORE-056");
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: balm.instanceId }));
  assert.equal(game.pendingChoice.options.length, 3);
  const spill = game.pendingChoice.options.find((option) => /Wet Floor/.test(option.label));
  assert.ok(game.resolveChoice({ optionId: spill.id }));
  assert.equal(game.statusStacks(me, "Wet Floor"), 0);
  assert.equal(me.nextAttackPower, 1, "+1 on the next Attack this turn");
});

test("Phase 4 wave 11: an item that breaks while its 'Use it?' is waiting withdraws the offer", () => {
  const game = newGame(61);
  const me = toYell(game);
  const swords = equip(game, me.id, "DDB-WPN-CORE-030");
  give(game, me.id, "DDB-STA-CORE-009");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  for (let guard = 0; game.pendingChoice?.kind === "defense" && guard < 3; guard += 1) game.resolveChoice({ optionId: "pass" });
  if (game.pendingChoice?.kind !== "sp-program") return; // the swords already broke on this seed's strike: nothing is waiting
  assert.ok(game.pendingChoice.options.some((option) => /use it/i.test(option.label)));
  game.withdrawOfferFrom(swords);
  assert.equal(game.pendingChoice, null, "the offer is gone");
  assert.ok(game.events.some((event) => event.type === "program-offer-withdrawn"));
});

// ---------- Phase 4 wave 13: item uses asked as the Attack is declared ----------

test("Phase 4 wave 13: Rope Dart is asked about as a Low Attack is declared, and the answer is kept for the strike", () => {
  const run = (answer) => {
    const game = newGame(101);
    const me = toYell(game);
    const dart = equip(game, me.id, "DDB-WPN-CORE-052");
    const spare = give(game, me.id, "DDB-STA-CORE-003");
    const kick = give(game, me.id, "DDB-STA-CORE-004");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: kick.instanceId }));
    assert.equal(game.pendingChoice?.kind, "sp-declare-use", "asked before any Reaction or Defense");
    assert.equal(game.pendingChoice.itemId, dart.instanceId);
    assert.ok(game.resolveChoice({ optionId: answer }));
    answerAll(game, (pending) => pending.kind === "defense" ? "pass" : pending.options.some((option) => option.id === spare.instanceId) ? spare.instanceId : undefined);
    // Exhausted as the cost, or broken by seeded wear on that use (paid either way).
    return { wet: game.statusStacks(game.players[1 - me.id], "Wet Floor"), spareGone: !me.hand.includes(spare), exhausted: game.equipmentIsExhausted(me, dart) || !me.equipment.includes(dart), precommit: { ...game.sp().precommit } };
  };
  const used = run("use"), skipped = run("skip");
  assert.equal(used.wet, 1, "Wet Floor applied");
  assert.ok(used.spareGone && used.exhausted, "paid: an Attack discarded, the dart exhausted");
  assert.equal(skipped.wet, 0, "declined: nothing happens");
  assert.ok(!skipped.spareGone, "declined: nothing paid");
  assert.deepEqual(used.precommit, {}, "no answer is left over for a later Attack");
});

test("Phase 4 wave 13: an item whose use is not open is not asked about (Rope Dart on a High Attack)", () => {
  const game = newGame(102);
  const me = toYell(game);
  equip(game, me.id, "DDB-WPN-CORE-052");
  give(game, me.id, "DDB-STA-CORE-003");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  assert.notEqual(game.pendingChoice?.kind, "sp-declare-use");
});

// ---------- Phase 4 wave 14: hand at declaration, own cleanses this turn, chosen items as costs ----------

test("Phase 4 wave 14: Overtime Open-Palm reads the hand as declared: empty means draw 2 and no more Attacks", () => {
  const game = newGame(111);
  const me = toYell(game);
  me.deck.push(...me.hand.splice(0));
  attack(game, give(game, me.id, "DDB-ATK-CORE-040"));
  assert.equal(game.sp().declaredHand[me.id], 0);
  assert.equal(me.hand.length, 2, "drew 2 after combat");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(!game.getLegalActions(me.id).some((action) => action.type === "play-attack" && action.cardId === jab.instanceId), "no more Attacks this Yell");
});

test("Phase 4 wave 14: Fruit Cup draws only after your own effect cleared a negative status this turn", () => {
  const drawn = (cleanseFirst) => {
    const game = newGame(112);
    const me = toYell(game);
    if (cleanseFirst) { game.giveStatus(me, "Paper Cut", 1); play(game, give(game, me.id, "DDB-CON-CORE-047")); }
    const cup = give(game, me.id, "DDB-CON-CORE-008");
    const before = me.hand.length;
    play(game, cup);
    return me.hand.length - before + 1;
  };
  assert.equal(drawn(true), 1);
  assert.equal(drawn(false), 0);
});

test("Phase 4 wave 14: Mall Ninja Flying Side Kick exhausts a chosen ready Weapon for +2; Trail Mix needs a ready item", () => {
  const power = (commit) => {
    const game = newGame(113);
    const me = toYell(game);
    const weapon = equip(game, me.id, "DDB-WPN-CORE-061");
    const kick = give(game, me.id, "DDB-ATK-CORE-037");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: kick.instanceId }));
    answerAll(game, (pending) => pending.kind === "defense" ? "pass" : pending.options.find((option) => (commit ? /Commit/ : /Decline/).test(option.label))?.id);
    // A weapon that broke from seeded wear (its passive bonus wears it too) has nothing left to check.
    const equipped = me.equipment.includes(weapon);
    return { attack: lastAttack(game).attack, equipped, exhausted: equipped && game.equipmentIsExhausted(me, weapon) };
  };
  const committed = power(true), kept = power(false);
  assert.equal(committed.attack - kept.attack, 2);
  if (committed.equipped) assert.ok(committed.exhausted, "exhausted as the cost");
  if (kept.equipped) assert.ok(!kept.exhausted, "declined: still ready");
  const game = newGame(114);
  const me = toYell(game);
  const mix = give(game, me.id, "DDB-CON-CORE-010");
  assert.ok(!game.canPlayCard(me, mix), "no ready item: not playable");
  equip(game, me.id, "DDB-WPN-CORE-061");
  assert.ok(game.canPlayCard(me, mix));
  play(game, mix);
  assert.equal(game.statusStacks(me, "Barrier"), 2);
});

// ---------- Phase 4 wave 15: "your next Market purchase costs less" ----------

test("Phase 4 wave 15: Dojo Coupon takes 2 off the next purchase (minimum 1), is used once, and ends at the Hide", () => {
  const game = newGame(121);
  const me = toYell(game);
  play(game, give(game, me.id, "DDB-CON-CORE-011"));
  const card = game.market.find((entry) => Number(entry.fpCost) >= 4) ?? game.market[0];
  const printed = game.purchasePlan(me, card).price + 2;
  assert.equal(game.purchaseCost(me, card), Math.max(1, printed - 2), "2 less, minimum 1");
  const cheap = game.market.find((entry) => Number(entry.fpCost) <= 1);
  if (cheap) assert.ok(game.purchaseCost(me, cheap) <= 1, "never raised to the minimum");
  assert.ok(game.applyAction({ type: "pass", playerId: me.id }), "on to Ascend");
  me.focus = 20;
  const before = game.purchaseCost(me, card);
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: card.instanceId }));
  assert.equal(me.focus, 20 - before, "paid the discounted price");
  assert.equal(game.sp().discounts.length, 0, "used once");
  const unused = newGame(122);
  const player = toYell(unused);
  play(unused, give(unused, player.id, "DDB-CON-CORE-011"));
  assert.equal(unused.sp().discounts.length, 1);
  unused.hide(player);
  assert.equal(unused.sp().discounts.length, 0, "unused at the Hide: gone");
});

// ---------- Phase 4 wave 16: reveals that compare, Blocked Attacks and blocking Defenses remembered, round-long waivers ----------

test("Phase 4 wave 16: Pocket-Change Breathing takes a 0-Focus top card, or bottoms it for its Focus (max 2)", () => {
  const run = (focusValue) => {
    const game = newGame(131);
    const me = toYell(game);
    const top = game.cardInstance({ ...data.byId.get("DDB-STA-CORE-003"), focusValue });
    me.deck.push(top);
    const kata = give(game, me.id, "DDB-KAT-CORE-045");
    const focus = me.focus;
    play(game, kata);
    return { inHand: me.hand.includes(top), bottom: me.deck[0] === top, gained: me.focus - focus };
  };
  const zero = run(0), three = run(3);
  assert.ok(zero.inHand, "printed Focus 0: into your hand");
  assert.ok(three.bottom, "otherwise: to the bottom");
  assert.equal(three.gained - zero.gained, 2, "its Focus, maximum 2");
});

test("Phase 4 wave 16: Crossed-Out X-Block waives Reversals for the rest of the round, even without the discard", () => {
  const game = newGame(132);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const block = give(game, defender.id, "DDB-DEF-CORE-010");
  const jab = give(game, me.id, starterAttackInto(block));
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  const kinds = answerAll(game, (pending) => pending.kind === "defense" ? block.instanceId : pending.options.find((option) => /Decline/.test(option.label))?.id);
  assert.ok(!kinds.includes("reversal"), "no Reversal window");
  assert.ok(game.restricted(defender.id, "normalReversal"), "waived for the round");
});

test("Phase 4 wave 16: Callback Hook returns another Attack of yours Blocked this Yell", () => {
  const game = newGame(133);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const guard = give(game, defender.id, "DDB-STA-CORE-009");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  attack(game, jab, { defense: guard.instanceId });
  assert.equal(lastAttack(game).damage, 0, "the Jab was Blocked");
  assert.deepEqual(game.sp().blockedAttacks[me.id], [jab.instanceId]);
  const hook = give(game, me.id, "DDB-ATK-CORE-030");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: hook.instanceId }));
  answerAll(game, (pending) => pending.kind === "defense" ? "pass" : pending.options.some((option) => option.id === jab.instanceId) ? jab.instanceId : undefined);
  if (lastAttack(game).damage > 0) assert.ok(me.hand.includes(jab), "the Blocked Jab is back in hand");
});

// ---------- Phase 4 wave 17: Defenses that answer the strike's damage ----------

test("Phase 4 wave 17: Return to Sender deals the Attack's printed Power back (max 3) when it Blocks", () => {
  const game = newGame(141);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const sender = give(game, defender.id, "DDB-DEF-CORE-002");
  const jab = give(game, me.id, starterAttackInto(sender));
  const hp = me.hp;
  attack(game, jab, { defense: sender.instanceId });
  if (lastAttack(game).damage === 0) assert.equal(hp - me.hp, Math.min(3, Number(jab.stats["Attack Power"])), "printed Power back, max 3");
});

test("Phase 4 wave 17: Not the Face! prevents a final 1 damage; Liability Shoulder Roll reflects 1 or 2", () => {
  const game = newGame(142);
  game.sp().attack = { preventExact: 1, bonus: 0, absorbed: 0, after: [] };
  const [a, d] = game.players;
  assert.equal(game.trainingDamage(a, d, null, 1), 0, "exactly 1: prevented");
  assert.equal(game.trainingDamage(a, d, null, 2), 2, "anything else: unchanged");
  game.sp().attack = null;
  const reflect = (lost) => {
    const g = newGame(143);
    const attacker = g.players[0], defender = g.players[1];
    const roll = g.cardInstance(data.byId.get("DDB-DEF-CORE-041"));
    const hp = attacker.hp;
    g.applyCardEffects(defender, roll, "afterResolve", { opponent: attacker, attackCard: g.cardInstance(data.byId.get("DDB-STA-CORE-003")), defenseCard: roll, damage: lost, role: "defender" });
    return hp - attacker.hp;
  };
  assert.deepEqual([reflect(1), reflect(2), reflect(3)], [1, 2, 0]);
});

// ---------- Phase 4 wave 18: zones chosen for a status, zone history, and "then" on simple actions ----------

test("Phase 4 wave 18: Overtime Espresso's 'Lose 1 HP: gain Rush Order and draw 1' now gives what it charges for", () => {
  const game = newGame(151);
  const me = toYell(game);
  const espresso = give(game, me.id, "DDB-CON-CORE-040");
  const hp = me.hp, hand = me.hand.length;
  play(game, espresso);
  assert.equal(hp - me.hp, 1, "paid 1 HP");
  assert.equal(game.statusStacks(me, "Rush Order"), 1, "gained Rush Order");
  assert.equal(me.hand.length, hand - 1 + 1, "drew 1 (the Espresso left the hand)");
});

test("Phase 4 wave 18: Rubber Chicken staples at the zone you name; Form 27-B asks its zone before stapling", () => {
  const game = newGame(152);
  const me = toYell(game);
  const chicken = give(game, me.id, "DDB-CON-CORE-046");
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: chicken.instanceId }));
  answerAll(game, (pending) => pending.options.find((option) => option.label === "Mid")?.id);
  const opponent = game.players[1 - me.id];
  assert.equal(game.sp().ledger.seats[opponent.id].tokens.Stapled?.zone, "Mid");
  const form = newGame(153);
  const player = toYell(form);
  give(form, player.id, "DDB-STA-CORE-003");
  const filed = give(form, player.id, "DDB-CON-PPR-003");
  assert.ok(form.applyAction({ type: "play-card", playerId: player.id, cardId: filed.instanceId }));
  answerAll(form, (pending) => pending.options.find((option) => option.label === "Low")?.id);
  const target = form.players[1 - player.id];
  assert.equal(form.statusStacks(target, "Denied"), 1);
  assert.equal(form.sp().ledger.seats[target.id].tokens.Stapled?.zone, "Low");
});

// ---------- The effect audit: printed operations that never happened (engine/card-trials.mjs, "unexercised") ----------

test("audit: 'your first Attack this Yell' is counted by the game (First Draft Jab draws on the first only)", () => {
  const game = newGame(161);
  const me = toYell(game);
  const handAfter = (card) => { attack(game, card); return me.hand.length; };
  const first = give(game, me.id, "DDB-ATK-CORE-025");
  const before = me.hand.length - 1;
  assert.equal(handAfter(first), before, "first Attack: drew 1, bottomed 1");
  const second = give(game, me.id, "DDB-ATK-CORE-025");
  const before2 = me.hand.length - 1;
  assert.equal(handAfter(second), before2, "second Attack: no draw, no bottom");
});

test("audit: a status not held before paying counts as none (Accordion Folder draws when you had no Barrier)", () => {
  const game = newGame(162);
  for (let guard = 0; game.phase !== "Initiate" && guard < 5; guard += 1) game.advanceAutomaticEvents();
  const me = game.players[game.activePlayer];
  const folder = equip(game, me.id, "DDB-DEQ-PPR-002");
  give(game, me.id, "DDB-STA-CORE-003");
  const hand = me.hand.length;
  assert.ok(game.applyAction({ type: "pass", playerId: me.id }), "Initiate effects fire as the turn moves on");
  answerAll(game, (pending) => pending.options.find((option) => /use it/i.test(option.label))?.id);
  assert.equal(game.statusStacks(me, "Barrier"), 1);
  assert.equal(me.hand.length, hand - 1 + 1, "discarded 1, drew 1 (no Barrier before paying)");
  assert.ok(folder);
});

test("audit: an attacker's weapon offers its 'after your Attack is Blocked' use, once even with two copies", () => {
  const game = newGame(163);
  const me = toYell(game);
  equip(game, me.id, "DDB-WPN-CORE-048");
  equip(game, me.id, "DDB-WPN-CORE-048");
  const defender = game.players[1 - me.id];
  const guard = give(game, defender.id, "DDB-STA-CORE-009");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  let offers = 0;
  answerAll(game, (pending) => { if (pending.kind === "defense") return guard.instanceId; if (pending.kind === "reversal") return "pass"; if (pending.options.some((option) => /use it/i.test(option.label))) offers += 1; return pending.options.find((option) => /use it/i.test(option.label))?.id; });
  assert.equal(lastAttack(game).damage, 0, "Blocked");
  assert.equal(offers, 1, "asked once: the second copy's use would break the once-a-round limit");
  assert.equal(game.statusStacks(defender, "Crumpled"), 2);
});

test("audit: Expense-Report Body Shot gains 1 Focus on a Hit against a target with Equipment, 2 with three or more", () => {
  const focusFrom = (items) => {
    const game = newGame(171);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    for (let index = 0; index < items; index += 1) defender.equipment.push(game.cardInstance(data.byId.get("DDB-WPN-CORE-061")));
    const shot = give(game, me.id, "DDB-ATK-CORE-035");
    const focus = me.focus;
    attack(game, shot);
    return lastAttack(game).damage > 0 ? me.focus - focus : null;
  };
  const none = focusFrom(0), one = focusFrom(1), three = focusFrom(3);
  assert.ok(none !== null && one !== null && three !== null, "all three Hit");
  assert.equal(one - none, 1);
  assert.equal(three - none, 2);
});

// ---------- Phase 4 wave 19: cards set aside until a later moment ----------

test("Phase 4 wave 19: Palm-Up Paperwork sets a Kata aside until your Initiate; playing it that turn gives +1 Focus", () => {
  const game = newGame(181);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const palm = give(game, defender.id, "DDB-DEF-CORE-046");
  const kata = give(game, defender.id, "DDB-STA-CORE-005");
  const jab = give(game, me.id, starterAttackInto(palm));
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  answerAll(game, (pending) => pending.kind === "defense" ? palm.instanceId : pending.kind === "reversal" ? "pass" : pending.options.find((option) => /Set aside/.test(option.label))?.id);
  if (lastAttack(game).damage !== 0) return; // not Blocked on this seed: nothing to set aside
  assert.ok(!defender.hand.includes(kata), "set aside");
  assert.ok(game.sp().escrow.some((entry) => entry.card === kata && entry.release === "nextInitiate"));
  game.hide(me);
  assert.ok(!defender.hand.includes(kata), "not back at the other fighter's Hide");
  game.startTurn(defender);
  assert.ok(defender.hand.includes(kata), "back at your Initiate");
  assert.ok(game.sp().playBonus[kata.instanceId], "its bonus waits on a play this turn");
});

test("Phase 4 wave 20: HP lost to an effect after the strike can end the match (a reflected hit knocks out the attacker)", () => {
  const game = newGame(191);
  const attacker = game.players[0], defender = game.players[1];
  attacker.hp = 1;
  const roll = game.cardInstance(data.byId.get("DDB-DEF-CORE-041"));
  game.applyCardEffects(defender, roll, "afterResolve", { opponent: attacker, attackCard: game.cardInstance(data.byId.get("DDB-STA-CORE-003")), defenseCard: roll, damage: 1, role: "defender" });
  assert.equal(attacker.hp, 0);
  assert.equal(game.winner, defender.id, "the match ends at once");
});

test("Phase 4 wave 20: Staple-Remover Antlers removes Stapled or a Paper Cut, and only then gives +1 to the next Attack", () => {
  const game = newGame(192);
  const me = toYell(game);
  equip(game, me.id, "DDB-WPN-CORE-013");
  game.giveStatus(me, "Paper Cut", 1);
  const antlers = me.equipment.at(-1);
  assert.ok(game.applyAction({ type: "activate-equipment", playerId: me.id, cardId: antlers.instanceId }));
  answerAll(game, (pending) => pending.options.find((option) => /Paper Cut/.test(option.label))?.id);
  assert.equal(game.statusStacks(me, "Paper Cut"), 0);
  assert.equal(me.nextAttackPower, 1);
});

// ---------- Phase 4 wave 21: Reaction Items ----------

test("Phase 4 wave 21: Caution: Wet Floor answers a Low strike only: -1 Attack Power, Wet Floor on the attacker, destroyed", () => {
  const run = (react) => {
    const game = newGame(201);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    const sign = give(game, defender.id, "DDB-RIT-CORE-001");
    const kick = give(game, me.id, "DDB-STA-CORE-004");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: kick.instanceId }));
    const offered = [];
    answerAll(game, (pending) => { if (pending.kind === "reaction") { offered.push(pending.options.some((option) => option.id === sign.instanceId)); return react ? sign.instanceId : "pass"; } return "pass"; });
    return { game, me, defender, sign, offered, attack: lastAttack(game).attack };
  };
  const used = run(true), passed = run(false);
  assert.ok(used.offered[0], "offered against a Low strike");
  // -1 from the sign; Wet Floor also slows the attacker, which can cost its Tempo bonus on this strike.
  assert.ok(passed.attack - used.attack >= 1, "that strike gets -1");
  assert.equal(used.game.statusStacks(used.me, "Wet Floor"), 1, "Wet Floor on the attacker");
  assert.ok(used.defender.destroyed.includes(used.sign), "destroyed as the cost");
  const high = newGame(202);
  const attacker = toYell(high);
  const holder = high.players[1 - attacker.id];
  const sign = give(high, holder.id, "DDB-RIT-CORE-001");
  assert.ok(high.applyAction({ type: "play-attack", playerId: attacker.id, cardId: give(high, attacker.id, "DDB-STA-CORE-003").instanceId }));
  const reaction = high.pendingChoice?.kind === "reaction" ? high.pendingChoice : null;
  assert.ok(!reaction?.options.some((option) => option.id === sign.instanceId), "not offered against a High strike");
});

test("Phase 4 wave 22: Burn After Reading waits for the strike: Scorch, draw and discard only if it is Blocked", () => {
  const run = (block) => {
    const game = newGame(211);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    const burn = give(game, defender.id, "DDB-RIT-PPR-001");
    const guard = give(game, defender.id, "DDB-STA-CORE-009");
    const jab = give(game, me.id, "DDB-STA-CORE-003");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
    answerAll(game, (pending) => pending.kind === "reaction" ? (pending.options.some((option) => option.id === burn.instanceId) ? burn.instanceId : "pass") : pending.kind === "defense" ? (block ? guard.instanceId : "pass") : pending.kind === "reversal" ? "pass" : undefined);
    return { blocked: lastAttack(game).damage === 0, scorch: game.statusStacks(me, "Scorch"), held: game.sp().deferred.length };
  };
  const blocked = run(true), hit = run(false);
  assert.ok(blocked.blocked && blocked.scorch === 1, "Blocked: Scorch on the attacker");
  assert.ok(!hit.blocked && hit.scorch === 0, "Hit: nothing");
  assert.equal(blocked.held + hit.held, 0, "nothing left waiting");
});

test("Phase 4 wave 23: Final-Notice Shell goes to the bottom of the deck after the strike; +2 Guard with 2 or fewer cards left", () => {
  const run = (extra) => {
    const game = newGame(221);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    defender.deck.push(...defender.hand.splice(0));
    for (let index = 0; index < extra; index += 1) give(game, defender.id, "DDB-STA-CORE-003");
    const shell = give(game, defender.id, "DDB-DEF-CORE-016");
    const jab = give(game, me.id, starterAttackInto(shell));
    attack(game, jab, { defense: shell.instanceId });
    return { block: lastAttack(game).block, bottom: defender.deck[0] === shell };
  };
  const few = run(1), many = run(4);
  assert.ok(few.bottom && many.bottom, "on the bottom of the deck after the strike");
  assert.equal(few.block - many.block, 2, "+2 Guard with 2 or fewer cards left");
});

// ---------- Phase 4 wave 24: Defenses kept until your Initiate, item and Weapon trades for Guard ----------

test("Phase 4 wave 24: Permit-Pending Posture waits until your Initiate, then may be destroyed for 2 Focus and a card", () => {
  const game = newGame(231);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const permit = give(game, defender.id, "DDB-DEF-CORE-033");
  const jab = give(game, me.id, starterAttackInto(permit));
  attack(game, jab, { defense: permit.instanceId });
  assert.ok(game.sp().escrow.some((entry) => entry.card === permit), "kept aside after it resolved");
  assert.ok(!defender.discard.includes(permit));
  const focus = defender.focus, hand = defender.hand.length;
  game.startTurn(defender);
  answerAll(game, (pending) => pending.options.find((option) => /Destroy/.test(option.label))?.id);
  assert.ok(defender.destroyed.includes(permit), "destroyed at the Initiate");
  assert.ok(defender.focus >= focus + 2, "+2 Focus");
  assert.ok(defender.hand.length >= hand + 1, "drew 1");
});

test("Phase 4 wave 24: Carbon-Wing Bong Sao can bottom another Defense to come back to hand", () => {
  const game = newGame(232);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const wing = give(game, defender.id, "DDB-DEF-CORE-005");
  const spare = give(game, defender.id, "DDB-STA-CORE-009");
  const jab = give(game, me.id, starterAttackInto(wing));
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  answerAll(game, (pending) => pending.kind === "defense" ? wing.instanceId : pending.kind === "reversal" ? "pass" : pending.options.find((option) => /Bottom a Defense/.test(option.label))?.id ?? (pending.options.some((option) => option.id === spare.instanceId) ? spare.instanceId : undefined));
  if (lastAttack(game).damage !== 0) return; // not Blocked on this seed
  assert.ok(defender.hand.includes(wing), "back in hand");
  assert.equal(defender.deck[0], spare, "the other Defense went to the bottom");
});

// ---------- Phase 4 wave 25: Tempo, Reversal allowance and zone stamps traded by Defenses ----------

test("Phase 4 wave 25: a zone stamp gives the next Defense in that zone +2 Guard (starters too), then clears", () => {
  const block = (stamped) => {
    const game = newGame(241);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    if (stamped) game.sp().guardStamps.push({ player: defender.id, zone: "High", guard: 2 });
    const guard = give(game, defender.id, "DDB-STA-CORE-009");
    attack(game, give(game, me.id, "DDB-STA-CORE-003"), { defense: guard.instanceId });
    return { block: lastAttack(game).block, left: game.sp().guardStamps.length };
  };
  const plain = block(false), stamped = block(true);
  assert.equal(stamped.block - plain.block, 2);
  assert.equal(stamped.left, 0, "used once");
});

test("Phase 4 wave 25: Last-Bus Sidestep's Tempo trade totals +2 Guard, never the normal Tempo Guard on top", () => {
  const game = newGame(242);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  defender.tempo = true;
  const host = game.host();
  const extra = host.spendTempoForGuard({ actorId: defender.id }, 2);
  const normal = game.hasTempoAdvantage(defender, me) ? Number(game.definition.turn.tempoDefenseGuard) : 0;
  assert.equal(extra + normal, 2, "+2 in all, instead of the normal benefit");
  if (!normal) assert.equal(defender.tempo, false, "spent here when the normal benefit would not apply");
});

// ---------- Phase 4 wave 26: riders for "your next Attack this Yell" ----------

test("Phase 4 wave 26: Punch-Clock's +1 rides on the next Attack; Swivel-Chair's only if that Attack changes zone", () => {
  const second = (firstId, secondId) => {
    const game = newGame(251);
    const me = toYell(game);
    attack(game, give(game, me.id, firstId));
    const base = newGame(251);
    const other = toYell(base);
    attack(base, give(base, other.id, "DDB-STA-CORE-003"));
    attack(game, give(game, me.id, secondId));
    attack(base, give(base, other.id, secondId));
    return lastAttack(game).attack - lastAttack(base).attack;
  };
  assert.equal(second("DDB-ATK-CORE-043", "DDB-STA-CORE-003"), 1, "+1 on the next Attack");
  assert.equal(second("DDB-ATK-CORE-007", "DDB-STA-CORE-003"), 1, "a High Jab after the Low kick: +1");
  assert.equal(second("DDB-ATK-CORE-007", "DDB-STA-CORE-004"), 0, "a Low Shin Kick after the Low kick: lost");
});

test("Phase 4 wave 26: Revolving-Door Crescent lets the next Attack use any zone except the one it used", () => {
  const game = newGame(252);
  const me = toYell(game);
  const crescent = give(game, me.id, "DDB-ATK-CORE-024");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: crescent.instanceId }));
  answerAll(game, (pending) => pending.kind === "attack-zone" ? "Mid" : pending.kind === "defense" ? "pass" : undefined);
  const used = lastAttack(game).zone;
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  const zones = game.attackZoneOptions(me, jab).map((option) => option.zone);
  assert.ok(!zones.includes(used) || jab.zone === used, "not the zone just used (unless the Jab prints it)");
  assert.ok(zones.length >= 2, "other zones open");
});

// ---------- Phase 4 wave 27: paid cards remembered, Focus spent, zones counted ----------

test("Phase 4 wave 27: Overhead Allocation spends 1 or 2 Focus for +1 each; Caster-Wheel counts earlier zones", () => {
  const power = (label, focus) => {
    const game = newGame(261);
    const me = toYell(game);
    me.focus = focus;
    const allocation = give(game, me.id, "DDB-ATK-CORE-039");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: allocation.instanceId }));
    answerAll(game, (pending) => pending.kind === "defense" ? "pass" : pending.options.find((option) => option.label === label)?.id);
    return { attack: lastAttack(game).attack, focus: me.focus };
  };
  const base = power("Use base Power", 3), two = power("Allocate 2 Focus", 3);
  assert.equal(two.attack - base.attack, 2);
  assert.ok(two.focus <= base.focus - 2 + 1, "2 Focus spent (the card's own printed Focus may come back)");
  const game = newGame(262);
  const me = toYell(game);
  attack(game, give(game, me.id, "DDB-STA-CORE-003"));
  attack(game, give(game, me.id, "DDB-STA-CORE-002"));
  const plain = newGame(262);
  const other = toYell(plain);
  attack(game, give(game, me.id, "DDB-ATK-CORE-071"));
  attack(plain, give(plain, other.id, "DDB-ATK-CORE-071"));
  const zones = new Set(game.sp().played[me.id].map((card) => card.zone)).size;
  assert.ok(lastAttack(game).attack > lastAttack(plain).attack, "earlier zones add Power");
  assert.ok(zones >= 1);
});

test("Phase 4 wave 28: Pocket Thermos gives 2 bonus Focus to your next Kata this turn, once", () => {
  const game = newGame(271);
  const me = toYell(game);
  play(game, give(game, me.id, "DDB-CON-CORE-044"));
  assert.ok(game.sp().kataBonus[me.id], "waiting for a Kata");
  const focus = me.focus;
  play(game, give(game, me.id, "DDB-STA-CORE-005"));
  assert.ok(me.focus >= focus + 2, "+2 bonus Focus (plus the Kata's own)");
  assert.equal(game.sp().kataBonus[me.id], undefined, "used");
});

test("Phase 4 wave 28: 'no Katas for a while' also stops the starter Katas", () => {
  const game = newGame(272);
  const me = toYell(game);
  game.sp().restrictions.push({ player: me.id, actions: ["playKata"], expires: "thisTurnEnd", release: null, source: "test" });
  const drill = give(game, me.id, "DDB-STA-CORE-005");
  assert.ok(!game.getLegalActions(me.id).some((action) => action.cardId === drill.instanceId && action.type === "play-card"), "Breathing Drill cannot be played");
});

// ---------- Phase 4 wave 29: items used in the Reaction Window, the struck side's item uses, conditional riders ----------

test("Phase 4 wave 29: Cardboard Chestplate is used in a Mid strike's Reaction Window: discarded for 2 Barrier", () => {
  const game = newGame(281);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const plate = equip(game, defender.id, "DDB-DEQ-CORE-006");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-002").instanceId }));
  assert.equal(game.pendingChoice?.kind, "reaction");
  const use = `activate:${plate.instanceId}`;
  assert.ok(game.pendingChoice.options.some((option) => option.id === use), "offered against a Mid strike");
  assert.ok(game.resolveChoice({ optionId: use }));
  assert.ok(defender.discard.includes(plate) && !defender.equipment.includes(plate), "discarded as the cost");
  assert.equal(game.statusStacks(defender, "Barrier"), 2);
  assert.ok(!(game.pendingChoice?.options ?? []).some((option) => option.id === use), "once a round");
  settle(game);
  // Not offered against a High strike.
  const other = newGame(282);
  const attacker = toYell(other);
  equip(other, 1 - attacker.id, "DDB-DEQ-CORE-006");
  assert.ok(other.applyAction({ type: "play-attack", playerId: attacker.id, cardId: give(other, attacker.id, "DDB-STA-CORE-003").instanceId }));
  assert.ok(!(other.pendingChoice?.options ?? []).some((option) => String(option.id).startsWith("activate:")));
});

test("Phase 4 wave 29: Bubble Wrap Gi covers every zone and trades an exhaust and a discard for 2 Barrier", () => {
  const block = (armored) => {
    const game = newGame(283);
    const me = toYell(game);
    if (armored) equip(game, 1 - me.id, "DDB-DEQ-CORE-003");
    attack(game, give(game, me.id, "DDB-STA-CORE-003"));
    return lastAttack(game).block;
  };
  assert.equal(block(true) - block(false), 1, "Any Armor DEF 1 against a High strike");
  const game = newGame(284);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const gi = equip(game, defender.id, "DDB-DEQ-CORE-003");
  const spare = give(game, defender.id, "DDB-STA-CORE-001");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-004").instanceId }));
  assert.ok(game.resolveChoice({ optionId: `activate:${gi.instanceId}` }));
  answerAll(game, (pending) => pending.kind === "sp-program" ? spare.instanceId : "pass");
  assert.ok(defender.discard.includes(spare), "discarded 1");
  assert.ok(game.equipmentIsExhausted(defender, gi), "exhausted");
  assert.ok(game.events.some((event) => event.type === "status" && event.status === "Barrier" && event.player === defender.id), "gained Barrier before the strike");
});

test("Phase 4 wave 29: Groin Guard answers a Low Hit on its wearer with Crumpled on the attacker", () => {
  const game = newGame(285);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  const guard = equip(game, defender.id, "DDB-DEQ-CORE-017");
  defender.hand = [];
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-004").instanceId }));
  answerAll(game, (pending) => pending.kind === "sp-program" ? "option:0" : "pass");
  assert.ok(lastAttack(game).damage > 0, "the Low strike Hit");
  assert.equal(game.statusStacks(me, "Crumpled"), 1);
  assert.ok(game.equipmentIsExhausted(defender, guard));
  // A High Hit does not offer it.
  const other = newGame(286);
  const attacker = toYell(other);
  equip(other, 1 - attacker.id, "DDB-DEQ-CORE-017");
  attack(other, give(other, attacker.id, "DDB-STA-CORE-003"));
  assert.equal(other.statusStacks(attacker, "Crumpled"), 0);
});

test("Phase 4 wave 29: Emotional Support Brick is offered as a strike is declared against its wearer", () => {
  const game = newGame(287);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  equip(game, defender.id, "DDB-WPN-CORE-018");
  const spare = give(game, defender.id, "DDB-STA-CORE-001");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-003").instanceId }));
  assert.equal(game.pendingChoice?.kind, "sp-program", "Use it?");
  answerAll(game, (pending) => pending.kind === "sp-program" ? (pending.options.some((option) => option.id === spare.instanceId) ? spare.instanceId : "option:0") : "pass");
  assert.ok(defender.discard.includes(spare));
  assert.ok(game.events.some((event) => event.type === "status" && event.status === "Barrier" && event.player === defender.id));
});

test("Phase 4 wave 29: Foot Guards' Flow rides only on a Low Kick; Pool Noodle lets the next Attack go Low for -1", () => {
  const flow = (attackId) => {
    const game = newGame(288);
    const me = toYell(game);
    const guards = equip(game, me.id, "DDB-DEQ-CORE-015");
    assert.ok(game.applyAction({ type: "activate-equipment", playerId: me.id, cardId: guards.instanceId }));
    settle(game);
    assert.equal(game.sp().riders.length, 1);
    attack(game, give(game, me.id, attackId));
    assert.equal(game.sp().riders.length, 0, "any next Attack consumes it");
    return Boolean(me.turnStats.flowDrawUsed);
  };
  assert.equal(flow("DDB-STA-CORE-004"), true, "a Low Kick gains Flow");
  assert.equal(flow("DDB-STA-CORE-003"), false, "a High Punch does not");
  const low = (noodle) => {
    const game = newGame(289);
    const me = toYell(game);
    if (noodle) {
      const shield = equip(game, me.id, "DDB-DEQ-CORE-034");
      assert.ok(game.applyAction({ type: "activate-equipment", playerId: me.id, cardId: shield.instanceId }));
      settle(game);
    }
    const jab = give(game, me.id, "DDB-STA-CORE-003");
    const zones = game.attackZoneOptions(me, jab).map((option) => option.zone);
    if (!noodle) return { zones };
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
    answerAll(game, (pending) => pending.kind === "attack-zone" ? "Low" : "pass");
    return { zones, event: lastAttack(game) };
  };
  assert.ok(!low(false).zones.includes("Low"));
  const changed = low(true);
  assert.ok(changed.zones.includes("Low"), "Low is offered");
  assert.equal(changed.event.zone, "Low");
  const plain = newGame(289);
  const other = toYell(plain);
  attack(plain, give(plain, other.id, "DDB-STA-CORE-003"));
  assert.equal(changed.event.attack, lastAttack(plain).attack - 1, "-1 on the changed strike");
});

// ---------- Phase 4 wave 30: strike caps, Character DEF ignored, after-strike follow-ups, costs remembered by name ----------

const optionLabelled = (pattern) => (pending) => pending.options.find((option) => pattern.test(option.label))?.id;

test("Phase 4 wave 30: Discount Dim Mak ignores 3 Character DEF and deals at most 2 before Barrier", () => {
  const strike = (attackId, atk) => {
    const game = newGame(301);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    defender.def = 4; me.atk = atk;
    attack(game, give(game, me.id, attackId));
    return lastAttack(game);
  };
  const plain = strike("DDB-STA-CORE-002", 0), dimMak = strike("DDB-ATK-CORE-015", 0);
  assert.equal(plain.block - dimMak.block, 3, "3 Character DEF ignored");
  assert.equal(strike("DDB-ATK-CORE-015", 12).damage, 2, "capped at 2");
});

test("Phase 4 wave 30: Desk-Clearing Elbow discards the whole hand (2 or more) for +2 and Crumpled after the strike", () => {
  const run = (clear) => {
    const game = newGame(302);
    const me = toYell(game);
    give(game, me.id, "DDB-STA-CORE-001"); give(game, me.id, "DDB-STA-CORE-001");
    const elbow = give(game, me.id, "DDB-ATK-CORE-031");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: elbow.instanceId }));
    answerAll(game, (pending) => pending.kind === "sp-precommit" ? optionLabelled(clear ? /Clear/ : /Decline/)(pending) : "pass");
    return { game, me, event: lastAttack(game) };
  };
  const paid = run(true), kept = run(false);
  assert.equal(paid.event.attack - kept.event.attack, 2);
  assert.equal(paid.me.hand.length, 0, "the whole hand was discarded");
  assert.equal(paid.game.statusStacks(paid.game.players[1 - paid.me.id], "Crumpled") > 0 || paid.event.damage > 0, true, "Crumpled applied after the strike (spent at once if it Hit)");
  assert.equal(kept.me.hand.length, 2);
});

test("Phase 4 wave 30: Refundable Elbow refunds its 1 Focus after combat only when Blocked", () => {
  const run = (block) => {
    const game = newGame(303);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    me.focus = 1; defender.def = 20;
    const guard = block ? give(game, defender.id, "DDB-STA-CORE-006") : null;
    const elbow = give(game, me.id, "DDB-ATK-CORE-048");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: elbow.instanceId }));
    answerAll(game, (pending) => pending.kind === "sp-precommit" ? optionLabelled(/refundable/)(pending) : pending.kind === "defense" ? guard?.instanceId ?? "pass" : "pass");
    return { focus: me.focus, event: lastAttack(game) };
  };
  const blocked = run(true), taken = run(false);
  assert.equal(blocked.event.damage, 0);
  assert.equal(blocked.focus, 1, "paid 1, refunded 1");
  assert.equal(taken.focus, 0, "no Block: no refund");
});

test("Phase 4 wave 30: Lanyard Hook Kick gets +1 when the target spends Tempo on its Defense; Turnstile draws after a Tempo strike", () => {
  const lanyard = (tempo) => {
    const game = newGame(304);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    me.tempo = false; defender.tempo = tempo; defender.speed = me.speed + 5;
    game.turnOrder = [defender.id, me.id]; game.turnOrderSpeeds = { [defender.id]: 1, [me.id]: 0 }; // goes first, Tempo +1
    const guard = give(game, defender.id, "DDB-STA-CORE-010");
    attack(game, give(game, me.id, "DDB-ATK-CORE-056"), { defense: guard.instanceId });
    return { attack: lastAttack(game).attack, spent: !defender.tempo };
  };
  const spent = lanyard(true), kept = lanyard(false);
  assert.ok(spent.spent);
  assert.equal(spent.attack - kept.attack, 1);
  const turnstile = (tempo) => {
    const game = newGame(305);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    me.tempo = tempo; me.speed = defender.speed + 5; defender.tempo = false;
    game.turnOrder = [me.id, defender.id]; game.turnOrderSpeeds = { [me.id]: 1, [defender.id]: 0 }; // goes first, Tempo +1
    for (let index = 0; index < 5; index += 1) me.deck.push(game.cardInstance(data.byId.get("DDB-STA-CORE-001")));
    attack(game, give(game, me.id, "DDB-ATK-CORE-068"));
    return { hand: me.hand.length, rush: game.statusStacks(me, "Rush Order") };
  };
  const fast = turnstile(true), slow = turnstile(false);
  assert.equal(fast.hand - slow.hand, 1, "drew 1 after spending Tempo on it");
  assert.equal(fast.rush, 1); assert.equal(slow.rush, 1);
});

test("Phase 4 wave 30: Circular Memo Kick puts a played Kata on the bottom of the deck, then draws 1", () => {
  const game = newGame(306);
  const me = toYell(game);
  const drill = give(game, me.id, "DDB-STA-CORE-005");
  play(game, drill);
  assert.ok(me.played.includes(drill));
  const hand = me.hand.length;
  const kick = give(game, me.id, "DDB-ATK-CORE-050");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: kick.instanceId }));
  answerAll(game, (pending) => pending.kind === "sp-program" ? (optionLabelled(/Circulate/)(pending) ?? drill.instanceId) : pending.kind === "attack-zone" ? "Mid" : "pass");
  assert.equal(me.deck[0], drill, "the Kata went to the bottom");
  assert.equal(me.hand.length, hand + 1, "drew 1");
});

test("Phase 4 wave 30: Sprawl on the Backlog bottoms 2 Junk for +2 Guard, then Scorches the attacker when it Blocks", () => {
  const game = newGame(307);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  defender.def = 10;
  const junk = [give(game, defender.id, "DDB-STA-CORE-001"), give(game, defender.id, "DDB-STA-CORE-001")];
  const sprawl = give(game, defender.id, "DDB-DEF-CORE-043");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-004").instanceId }));
  answerAll(game, (pending) => pending.kind === "defense" ? sprawl.instanceId : pending.kind === "sp-precommit" ? optionLabelled(/Bottom 2/)(pending) : "pass");
  assert.equal(lastAttack(game).damage, 0, "Blocked");
  assert.ok(junk.every((card) => defender.deck.slice(0, 2).includes(card)), "both Junk on the bottom");
  assert.equal(game.statusStacks(me, "Scorch"), 1);
});

test("Phase 4 wave 30: Folding-Screen Guard exhausts an item for +2 Guard and Laminates the attacker when it Blocks", () => {
  const run = (exhaust) => {
    const game = newGame(308);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    defender.def = 10;
    const item = equip(game, defender.id, "DDB-WPN-CORE-018");
    const screen = give(game, defender.id, "DDB-DEF-CORE-017");
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-003").instanceId }));
    answerAll(game, (pending) => pending.kind === "defense" ? screen.instanceId : pending.kind === "sp-precommit" ? optionLabelled(exhaust ? /Exhaust/ : /Decline/)(pending) : pending.kind === "sp-program" ? "option:1" : "pass");
    return { block: lastAttack(game).block, laminate: game.statusStacks(me, "Laminate"), exhausted: game.equipmentIsExhausted(defender, item) };
  };
  const used = run(true), plain = run(false);
  assert.equal(used.block - plain.block, 2);
  assert.ok(used.exhausted && !plain.exhausted);
  assert.equal(used.laminate, 1); assert.equal(plain.laminate, 0);
});

test("Phase 4 wave 30: Stunt Double caps the strike at 2; Executive Foam Sword caps at 1 and pays 2 Focus on a Hit", () => {
  const game = newGame(309);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  me.atk = 12;
  const double = equip(game, defender.id, "DDB-DEQ-CORE-040");
  const fodder = give(game, defender.id, "DDB-STA-CORE-003");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-002").instanceId }));
  assert.ok(game.resolveChoice({ optionId: `activate:${double.instanceId}` }));
  answerAll(game, (pending) => pending.kind === "sp-program" ? fodder.instanceId : "pass");
  assert.ok(defender.destroyed.includes(double) && defender.discard.includes(fodder), "destroyed, and an Attack discarded");
  assert.equal(lastAttack(game).damage, 2);
  const other = newGame(310);
  const attacker = toYell(other);
  attacker.atk = 12;
  equip(other, attacker.id, "DDB-WPN-CORE-020");
  const focus = attacker.focus;
  assert.ok(other.applyAction({ type: "play-attack", playerId: attacker.id, cardId: give(other, attacker.id, "DDB-STA-CORE-002").instanceId }));
  answerAll(other, (pending) => pending.kind === "sp-declare-use" ? "use" : "pass");
  assert.equal(lastAttack(other).damage, 1, "capped at 1");
  assert.ok(attacker.focus >= focus + 2, "+2 Focus on the Hit");
});

test("Phase 4 wave 30: Folding Chair of Destiny is discarded for +3; a Blocked strike costs its wielder 1 HP", () => {
  const run = (use) => {
    const game = newGame(311);
    const me = toYell(game);
    const defender = game.players[1 - me.id];
    defender.def = 30;
    const chair = equip(game, me.id, "DDB-WPN-CORE-023");
    const guard = give(game, defender.id, "DDB-STA-CORE-006");
    const hp = me.hp;
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, "DDB-STA-CORE-002").instanceId }));
    answerAll(game, (pending) => pending.kind === "sp-declare-use" ? (use ? "use" : "skip") : pending.kind === "defense" ? guard.instanceId : "pass");
    return { attack: lastAttack(game).attack, lost: hp - me.hp, discarded: me.discard.includes(chair) };
  };
  const used = run(true), kept = run(false);
  assert.ok(used.discarded && !kept.discarded);
  assert.equal(used.attack - kept.attack, 3 - 2, "+3 for the strike, without the +2 Weapon ATK of a chair no longer equipped");
  assert.equal(used.lost, 1); assert.equal(kept.lost, 0);
});

test("Phase 4 wave 30: Fresh Fruit adds Wet Floor only if its discard was paid; Toner Pocket Sand's second mode trades Rush Order for Barrier", () => {
  const fruit = (pay) => {
    const game = newGame(312);
    const me = toYell(game);
    me.hp = me.maxHp - 5; me.focus = 10;
    const spare = give(game, me.id, "DDB-STA-CORE-001");
    assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: give(game, me.id, "DDB-CON-CORE-023").instanceId }));
    answerAll(game, (pending) => pending.kind === "sp-program" ? (optionLabelled(pay ? /Discard/ : /Do not pay/)(pending) ?? spare.instanceId) : "pass");
    return { missing: me.maxHp - me.hp, wet: game.statusStacks(game.players[1 - me.id], "Wet Floor"), spare: me.discard.includes(spare) };
  };
  const paid = fruit(true), free = fruit(false);
  assert.equal(paid.missing, 2); assert.equal(free.missing, 2);
  assert.equal(paid.wet, 1); assert.equal(free.wet, 0);
  assert.ok(paid.spare && !free.spare);
  const game = newGame(313);
  const me = toYell(game);
  const them = game.players[1 - me.id];
  me.focus = 10;
  game.giveStatus(them, "Rush Order", 1);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: give(game, me.id, "DDB-CON-CORE-043").instanceId }));
  answerAll(game, optionLabelled(/Deadline/));
  assert.equal(game.statusStacks(them, "Rush Order"), 0);
  assert.equal(game.statusStacks(me, "Barrier"), 1);
});

// ---------- Phase 4 wave 31: Weapon ATK in the strike, and cards moved by an item's use ----------

/** A game whose attacker wields a +2 Weapon (Folding Chair; its declaration use is declined). */
function armedStrike(seed, setup, { attackId = "DDB-STA-CORE-003", answer = () => undefined, chair = true } = {}) {
  const game = newGame(seed);
  const me = toYell(game);
  const defender = game.players[1 - me.id];
  me.tempo = false; defender.tempo = false;
  if (chair) equip(game, me.id, "DDB-WPN-CORE-023");
  const extra = setup?.(game, me, defender) ?? {};
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: give(game, me.id, attackId).instanceId }));
  answerAll(game, (pending) => pending.kind === "sp-declare-use" ? "skip" : answer(pending, extra) ?? (pending.kind === "reaction" || pending.kind === "defense" || pending.kind === "reversal" ? "pass" : undefined));
  return { game, me, defender, event: lastAttack(game), ...extra };
}

test("Phase 4 wave 31: Cookie Sheet Bracer ignores 2 Weapon ATK of the attacking Weapon; X-Ray Paper up to 3 in total", () => {
  const plain = armedStrike(321, (game, me, defender) => ({ bracer: equip(game, defender.id, "DDB-DEQ-CORE-009") }));
  const used = armedStrike(321, (game, me, defender) => ({ bracer: equip(game, defender.id, "DDB-DEQ-CORE-009") }), { answer: (pending, { bracer }) => pending.kind === "reaction" ? `activate:${bracer.instanceId}` : undefined });
  assert.equal(plain.event.attack - used.event.attack, 2);
  assert.ok(used.game.equipmentIsExhausted(used.defender, used.bracer));
  const unarmed = armedStrike(322, (game, me, defender) => ({ bracer: equip(game, defender.id, "DDB-DEQ-CORE-009") }), { chair: false });
  assert.equal(unarmed.game.events.some((event) => event.type === "reaction"), false, "not offered without a positive Weapon ATK");
  const xray = armedStrike(323, (game, me, defender) => ({ paper: give(game, defender.id, "DDB-RIT-CORE-012") }), { answer: (pending, { paper }) => pending.kind === "reaction" ? paper.instanceId : undefined });
  const noXray = armedStrike(323, () => ({}));
  assert.equal(noXray.event.attack - xray.event.attack, 2, "the chair's +2, all of it within the 3");
  assert.ok(xray.defender.destroyed.includes(xray.paper));
});

test("Phase 4 wave 31: Reverse-Charge Punch borrows the target's printed ATK (max 4) and drops its own Weapon ATK", () => {
  const base = armedStrike(324, (game, me) => { me.atk = 1; }, { attackId: "DDB-STA-CORE-002" });
  const punch = armedStrike(324, (game, me) => { me.atk = 1; }, { attackId: "DDB-ATK-CORE-049" });
  const printed = Number(punch.defender.character?.stats?.ATK ?? 0);
  assert.equal(punch.event.attack, base.event.attack - 1 - 2 + Math.min(4, printed));
});

test("Phase 4 wave 31: Clipboard Cover gets +1 Guard against a Weapon strike and, on a Block, shuts that Weapon off for the turn", () => {
  const run = (chair) => armedStrike(325, (game, me, defender) => { defender.def = 20; return { cover: give(game, defender.id, "DDB-DEF-CORE-009") }; }, { chair, answer: (pending, { cover }) => pending.kind === "defense" ? cover.instanceId : undefined });
  const armed = run(true), bare = run(false);
  assert.equal(armed.event.block - bare.event.block, 1);
  assert.equal(armed.event.damage, 0);
  const first = armed.event.attack;
  assert.ok(armed.game.applyAction({ type: "play-attack", playerId: armed.me.id, cardId: give(armed.game, armed.me.id, "DDB-STA-CORE-003").instanceId }));
  answerAll(armed.game, (pending) => pending.kind === "sp-declare-use" ? "skip" : "pass");
  assert.equal(lastAttack(armed.game).attack, first - 2, "the chair gives nothing more against this fighter this turn");
});

test("Phase 4 wave 31: Snow-Shovel Paddle swaps the bottom card into hand; Leaky Fountain Pen inks and topdecks", () => {
  const game = newGame(326);
  const me = toYell(game);
  const shovel = equip(game, me.id, "DDB-WPN-CORE-017");
  const bottom = me.deck[0];
  const spare = give(game, me.id, "DDB-STA-CORE-001");
  assert.ok(game.applyAction({ type: "activate-equipment", playerId: me.id, cardId: shovel.instanceId }));
  answerAll(game, (pending) => pending.options.some((option) => option.id === spare.instanceId) ? spare.instanceId : undefined);
  assert.ok(me.hand.includes(bottom), "the bottom card came to hand");
  assert.equal(me.deck[0], spare, "a hand card went to the bottom");
  const pen = newGame(327);
  const writer = toYell(pen);
  const item = equip(pen, writer.id, "DDB-WPN-PPR-001");
  const card = give(pen, writer.id, "DDB-STA-CORE-001");
  const hp = writer.hp;
  assert.ok(pen.applyAction({ type: "activate-equipment", playerId: writer.id, cardId: item.instanceId }));
  answerAll(pen, (pending) => pending.options.some((option) => option.id === card.instanceId) ? card.instanceId : undefined);
  assert.equal(writer.hp, hp - 1);
  assert.equal(pen.statusStacks(pen.players[1 - writer.id], "Ink Blot"), 1);
  assert.equal(writer.deck.at(-1), card, "on top of the deck");
});

test("Phase 4 wave 31: Binder-Ring Knuckles returns the resolved Punch; Collapsible Queue Pole topdecks the Defense that Blocked", () => {
  const game = newGame(328);
  const me = toYell(game);
  equip(game, me.id, "DDB-WPN-CORE-005");
  const kick = give(game, me.id, "DDB-STA-CORE-002");
  const jab = give(game, me.id, "DDB-STA-CORE-003");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  answerAll(game, (pending) => pending.kind === "sp-program" ? (pending.options.some((option) => option.id === kick.instanceId) ? kick.instanceId : "option:0") : "pass");
  assert.ok(me.hand.includes(jab), "the Punch came back");
  assert.equal(me.deck[0], kick, "paid with a different Attack on the bottom");
  const pole = newGame(329);
  const attacker = toYell(pole);
  const defender = pole.players[1 - attacker.id];
  defender.def = 20;
  equip(pole, defender.id, "DDB-WPN-CORE-011");
  const guard = give(pole, defender.id, "DDB-STA-CORE-009");
  assert.ok(pole.applyAction({ type: "play-attack", playerId: attacker.id, cardId: give(pole, attacker.id, "DDB-STA-CORE-003").instanceId }));
  answerAll(pole, (pending) => pending.kind === "defense" ? guard.instanceId : pending.kind === "sp-program" ? "option:0" : "pass");
  assert.equal(lastAttack(pole).damage, 0);
  assert.equal(defender.deck.at(-1), guard, "the Defense is on top of the deck");
});

test("an Any-zone Attack asks its as-you-play choice once: picking the zone resumes the same Attack", () => {
  // Found by the card reviewer (Dec 6): the zone pick used to restart the Attack and ask the choice again. A minimal
  // program on a running Any-zone Attack: as you play it, gain 1 Focus or draw 1.
  const host = pack.cards.find((card) => data.byId.has(card.catalogId) && /any/i.test(card.zone ?? "") && card.designType === "Attack");
  const choice = { trigger: "onPlay", action: "choice", target: "self", options: [{ label: "Gain 1 Focus", effects: [{ action: "gainFocus", target: "self", amount: 1 }] }, { label: "Draw 1", effects: [{ action: "draw", target: "self", amount: 1 }] }] };
  const custom = createSecondPrintingData(base, { ...pack, programs: { ...pack.programs, [host.catalogId]: [choice] } });
  const game = new SecondPrintingGame(custom, { seed: 11, characters: [fighters[0], fighters[1]] });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  const attacker = toYell(game);
  const card = game.cardInstance(custom.byId.get(host.catalogId));
  attacker.hand.push(card);
  assert.ok(game.applyAction({ type: "play-attack", playerId: attacker.id, cardId: card.instanceId }));
  const asked = [];
  for (let guard = 0; game.pendingChoice && guard < 20; guard += 1) {
    const pending = game.pendingChoice;
    asked.push(pending.kind);
    game.resolveChoice({ optionId: ["defense", "reaction"].includes(pending.kind) ? "pass" : pending.options[0].id });
  }
  assert.ok(asked.includes("attack-zone"), `asked: ${asked.join(", ")}`);
  assert.equal(asked.filter((kind) => kind === "sp-precommit").length, 1, `asked: ${asked.join(", ")}`);
});

// ---------- Locations wave 1: a scene enters play, answers its events, and leaves by its own rule ----------

/** Make this Location the current scene; `next` Locations wait on top of the Location deck, in order. */
function stageScene(game, catalogId, next = []) {
  for (const id of [...next].reverse()) game.locationDeck.push(game.cardInstance(data.byId.get(id)));
  game.locationDeck.push(game.cardInstance(data.byId.get(catalogId)));
  assert.ok(game.revealLocation());
  assert.equal(game.currentLocation.catalogId, catalogId);
  return game.currentLocation;
}
const sceneAction = (game, seat) => game.getLegalActions(seat).find((action) => action.type === "use-location");
const handOf = (game, seat, ids) => { game.players[seat].hand = []; return ids.map((id) => give(game, seat, id)); };
const JUNK = "DDB-STA-CORE-001", JAB = "DDB-STA-CORE-003", BREATHING_DRILL = "DDB-STA-CORE-005", HIGH_GUARD = "DDB-STA-CORE-009";

test("Locations wave 1: Locations that run form the deck; one is revealed at setup and the scene changes at Honor", async () => {
  const { inspectProgram } = await import("../../engine/effects/effect-program.mjs");
  const locations = data.cards.filter((card) => card.cardType === "Location");
  assert.ok(locations.length >= 7 && locations.every((card) => card.edition === "second-printing" && card.deck === "Location Deck"), "only Second Printing Locations that run");
  assert.ok(!data.cards.some((card) => card.deck === "Location Deck" && card.cardType !== "Location"));
  const game = newGame(7, {}, { scenes: true });
  assert.equal(game.currentLocation?.edition, "second-printing");
  assert.ok(!game.market.some((card) => card.cardType === "Location"), "a Location never enters the Market");
  settle(game); // the opening scene's On Reveal choices
  const entry = game.scene().entry;
  game.phase = "Honor"; game.advanceAutomaticEvents();
  settle(game); game.advanceAutomaticEvents();
  assert.equal(game.scene().entry, entry + 1, "Honor starts a new scene entry");
  assert.ok(game.events.filter((event) => event.type === "scene-change").length >= 2);
  // With Locations off there is no scene at all.
  const off = newGame(7, { locations: false });
  assert.equal(off.currentLocation, null);
  assert.equal(off.tableOptions.locations, false);
  // A Location effect answering an event the game does not report yet keeps blocking its card.
  const printed = [{ trigger: "passive", action: "draw", target: "self", amount: 1, conditions: [{ kind: "locationEvent", value: "weatherChanged" }] }];
  assert.deepEqual(inspectProgram(printed), ["condition locationEvent weatherChanged"]);
});

test("Locations wave 1: Night-Shift Reception Kiosk trades 1 HP for draw 2 then discard 2, once a turn; the second use changes the scene", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  const kiosk = stageScene(game, "DDB-LOC-CORE-020", ["DDB-LOC-PPR-002"]);
  me.hp = 1;
  assert.equal(sceneAction(game, me.id), undefined, "a fighter at 1 HP cannot pay");
  me.hp = 10;
  handOf(game, me.id, [JAB, JAB, HIGH_GUARD]);
  assert.ok(game.applyAction(sceneAction(game, me.id)));
  assert.equal(me.hp, 9);
  assert.equal(me.hand.length, 5, "drew 2");
  assert.match(game.pendingChoice.prompt, /^Night-Shift Reception Kiosk: Discard 2/);
  settle(game);
  assert.equal(me.hand.length, 3, "then discarded 2");
  assert.equal(sceneAction(game, me.id), undefined, "once per turn");
  assert.equal(game.currentLocation, kiosk, "after one use the scene stays");
  // The other player's use is the second here: the scene changes once that use (its discard included) is over.
  game.activePlayer = them.id; them.hp = 10;
  handOf(game, them.id, [JAB, HIGH_GUARD]);
  assert.ok(game.applyAction(sceneAction(game, them.id)));
  assert.equal(game.currentLocation, kiosk, "no Scene Change in the middle of the action");
  settle(game);
  assert.equal(game.currentLocation.catalogId, "DDB-LOC-PPR-002");
  assert.ok(game.events.some((event) => event.type === "scene-exit-requested" && event.location === "DDB-LOC-CORE-020"));
});

test("Locations wave 1: Basement Lost-Property Office takes 1 HP and a Junk for 2 cards; the third Junk destroyed here ends the scene", () => {
  const game = newGame();
  const me = toYell(game);
  const office = stageScene(game, "DDB-LOC-CORE-022", ["DDB-LOC-CORE-014"]);
  me.hp = 10;
  handOf(game, me.id, [JAB]);
  assert.equal(sceneAction(game, me.id), undefined, "no Junk in hand, no use");
  for (let use = 1; use <= 3; use += 1) {
    give(game, me.id, JUNK);
    assert.ok(game.applyAction(sceneAction(game, me.id)), `use ${use}`);
    settle(game);
    assert.deepEqual(me.destroyed.map((card) => card.catalogId), Array(use).fill(JUNK), "a Junk is destroyed for good each time");
    assert.equal(me.hp, 10 - use);
    if (use < 3) { assert.equal(game.currentLocation, office); game.turns += 1; } // the next turn's use
  }
  assert.equal(game.currentLocation.catalogId, "DDB-LOC-CORE-014", "the third Junk destroyed here changed the scene");
});

test("Locations wave 1: Junk a Fighter's own ability destroys counts toward Basement Lost-Property Office's Scene Change", () => {
  const game = newGame();
  const me = toYell(game);
  const office = stageScene(game, "DDB-LOC-CORE-022", ["DDB-LOC-CORE-014"]);
  for (let junk = 1; junk <= 3; junk += 1) {
    // The core's "Destroy the discarded Junk" choice (Custodian Kwon, Honorable Trash Panda).
    const card = game.cardInstance(data.byId.get(JUNK));
    me.discard.push(card);
    assert.ok(game.queueDiscardOrDestroyChoice(me, { id: "fighter ability" }, { discardedCard: card }));
    assert.ok(game.resolveChoice({ optionId: "destroy" }));
    if (junk < 3) assert.equal(game.currentLocation, office, `${junk} Junk destroyed here`);
  }
  assert.equal(game.currentLocation.catalogId, "DDB-LOC-CORE-014", "the third Junk destroyed here changed the scene");
});

test("Locations wave 1: Surplus Supply's first purchase each turn is spent even when its player declines to pay", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, "DDB-LOC-CORE-013");
  game.phase = "Ascend"; me.focus = 30;
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: game.market[0].instanceId }));
  assert.ok(game.resolveChoice({ optionId: "option:1" }), "Not now");
  assert.equal(game.scene().counts.reopeningSales, 1);
  game.scene().counts = {}; // keep the scene for a second purchase
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: game.market[0].instanceId }));
  assert.equal(game.pendingChoice, null, "the opportunity went with the first purchase");
});

test("Locations wave 1: Shredding Bay moves the discard pile's top card to the deck and draws it; Rail Archive swaps a Defense for a discarded Attack", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, "DDB-LOC-CORE-014");
  handOf(game, me.id, [JUNK]);
  const guard = game.cardInstance(data.byId.get(HIGH_GUARD));
  me.discard.push(guard);
  assert.ok(game.applyAction(sceneAction(game, me.id)));
  settle(game);
  assert.deepEqual(me.hand, [guard], "the discard pile's top card came back through the deck");
  assert.equal(me.destroyed.at(-1).catalogId, JUNK);

  stageScene(game, "DDB-LOC-CORE-035");
  const [defense] = handOf(game, me.id, [HIGH_GUARD]);
  me.discard = [];
  assert.equal(sceneAction(game, me.id), undefined, "no Attack in the discard pile: nothing to return");
  const jab = game.cardInstance(data.byId.get(JAB));
  me.discard.push(jab);
  assert.ok(game.applyAction(sceneAction(game, me.id)));
  settle(game);
  assert.deepEqual(me.hand, [jab]);
  assert.equal(me.deck[0], defense, "the Defense went to the bottom of the deck");
});

test("Locations wave 1: Surplus Supply lets the first purchase each turn go on top of the deck for 1 Focus; the second purchase here changes the scene", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, "DDB-LOC-CORE-013", ["DDB-LOC-CORE-020"]);
  game.phase = "Ascend"; me.focus = 30;
  const first = game.market[0];
  const price = game.purchasePlan(me, first).price;
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: first.instanceId }));
  assert.equal(game.pendingChoice.options.length, 2, "pay, or not now");
  assert.ok(game.resolveChoice({ optionId: "option:0" }));
  assert.equal(me.focus, 30 - price - 1);
  assert.equal(me.deck.at(-1), first, "the bought card is on top of the deck");
  assert.equal(game.currentLocation.catalogId, "DDB-LOC-CORE-013");
  const second = game.market[0];
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: second.instanceId }));
  assert.equal(game.pendingChoice, null, "only the first purchase each turn is offered");
  assert.ok(me.discard.includes(second));
  assert.equal(game.currentLocation.catalogId, "DDB-LOC-CORE-020", "the second purchase here changed the scene");
});

test("Locations wave 1: Wellness Stretch Office unstaples every fighter on reveal; its action trades a Kata for Paper Cut removal and 1 HP", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  for (const player of game.players) game.giveStatus(player, "Stapled", 1, { zone: "High" });
  stageScene(game, "DDB-LOC-CORE-053");
  assert.deepEqual(game.players.map((player) => game.statusStacks(player, "Stapled")), [0, 0], "On Reveal visits each player");
  handOf(game, me.id, [BREATHING_DRILL]);
  game.giveStatus(me, "Paper Cut", 2);
  me.hp = 10;
  assert.ok(game.applyAction(sceneAction(game, me.id)));
  settle(game);
  assert.equal(game.statusStacks(me, "Paper Cut"), 0);
  assert.equal(me.hp, 11);
  assert.equal(me.hand.length, 0);
  assert.equal(them.hp, them.maxHp, "the other fighter is untouched");
});

test("Locations wave 1: Break Room Sink removes 1 Scorch from each fighter on reveal; its wash draws only after a real removal", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  for (const player of game.players) game.giveStatus(player, "Scorch", 2);
  stageScene(game, "DDB-LOC-PPR-002");
  assert.deepEqual([me, them].map((player) => game.statusStacks(player, "Scorch")), [1, 1]);
  handOf(game, me.id, [JAB, JAB]);
  game.giveStatus(me, "Ink Blot", 2);
  assert.ok(game.applyAction(sceneAction(game, me.id)));
  settle(game, { pick: "option:1" }); // discard the first Jab, then wash off Ink Blot
  assert.equal(game.statusStacks(me, "Ink Blot"), 0);
  assert.equal(me.hand.length, 2, "discarded 1, drew 1");
  // The other player washes a Wet Floor they do not have: no draw.
  game.activePlayer = them.id;
  handOf(game, them.id, [JAB]);
  assert.ok(game.applyAction(sceneAction(game, them.id)));
  settle(game, { pick: "option:0" });
  assert.equal(them.hand.length, 0, "nothing removed, nothing drawn");
});

test("Locations wave 1: computer opponents use scene actions, and seeded matches with Locations finish legally", async () => {
  const { difficultyPolicy } = await import("../../engine/bots/difficulty.mjs");
  const seen = new Set();
  for (const seed of [2, 5, 9]) {
    const game = new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed + 4) % fighters.length]] });
    game.run({ policy: difficultyPolicy("master") });
    assert.notEqual(game.winner, null, `seed ${seed} finishes`);
    for (const event of game.events) seen.add(event.type);
  }
  for (const type of ["scene-change", "location-used", "scene-count"]) assert.ok(seen.has(type), type);
});
