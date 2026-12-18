// Second Printing Locations, wave 2: the scene hears equips, paid exhaust costs, readies, Market prices and completed
// Learned Combos (engine/game.mjs; LOCATION_EVENTS in engine/effects/effect-program.mjs). Every test plays real
// Location cards from content/editions/second-printing/ through the engine, seeded:
//   equipmentEquip (with the Hands free before and after), equipmentExhaust (a cost, heard after the paying action),
//   equipmentReadied (an actual ready), purchasePrice (a Location's Market discount, read without spending it and spent by
//   the completed paid purchase), comboComplete (after the Combo's whole payoff), and the payments these Locations print
//   ("exhaust 1 Armor", "discard 1 other card to equip 1 Gear", a Consumable bottom-decked for Focus).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { inspectProgram } from "../../engine/effects/effect-program.mjs";
import { fightLog } from "../../app/mat/fight-log.ts";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json"), learnedCombos: read("learned-combos.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");

const JAB = "DDB-STA-CORE-003";
const TEMPO_METER = "DDB-GEA-CORE-005", STOPWATCH = "DDB-GEA-CORE-006", BIKE_HELMET = "DDB-DEQ-CORE-005", CHESTPLATE = "DDB-DEQ-CORE-006";
const THUMBTACKS = "DDB-WPN-CORE-003", RULER = "DDB-WPN-CORE-004", GUILLOTINE = "DDB-WPN-CORE-001", BUCKLER = "DDB-DEQ-CORE-004";
const COFFEE = "DDB-CON-CORE-001", ICE_PACK = "DDB-CON-CORE-016", SPARE_WRAP = "DDB-CON-CORE-050";
const FLEXIBLE_SCHEDULE = "DDB-CMB-CORE-016", BLOCK_STOCK = "DDB-CMB-CORE-005";
const CAGE = "DDB-LOC-CORE-001", PROJECTION = "DDB-LOC-CORE-002", STAMP_ROOM = "DDB-LOC-CORE-004", ARCADE = "DDB-LOC-CORE-016";
const FASTENERS = "DDB-LOC-CORE-021", LOCKERS = "DDB-LOC-CORE-026", NIGHT_EXCHANGE = "DDB-LOC-CORE-032", LOADING_DOCK = "DDB-LOC-CORE-033";
const ASSEMBLY = "DDB-LOC-CORE-049", VENDING = "DDB-LOC-CORE-051", PROCUREMENT = "DDB-LOC-CORE-010", TRAY_RETURN = "DDB-LOC-CORE-027", ZEN_ATRIUM = "DDB-LOC-CORE-028";
const NEXT = "DDB-LOC-CORE-053"; // a quiet Location waiting under the one a test is about
const WAVE = [CAGE, PROJECTION, STAMP_ROOM, ARCADE, FASTENERS, LOCKERS, NIGHT_EXCHANGE, LOADING_DOCK, ASSEMBLY, VENDING, PROCUREMENT, TRAY_RETURN, ZEN_ATRIUM];

/** A seeded table with no scene in play until a test stages one; both fighters with empty hands and no DEF. */
function newGame(seed = 7) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]] });
  for (const player of game.players) { player.deck.push(...player.hand.splice(0)); player.def = 0; player.hp = 99; player.maxHp = 99; }
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  return game;
}
function toPhase(game, phase) {
  for (let guard = 0; game.phase !== phase && guard < 20; guard += 1) {
    if (game.pendingChoice) settle(game);
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, phase);
  return game.players[game.activePlayer];
}
function stageScene(game, catalogId, next = [NEXT]) {
  for (const id of [...next].reverse()) game.locationDeck.push(game.cardInstance(data.byId.get(id)));
  game.locationDeck.push(game.cardInstance(data.byId.get(catalogId)));
  assert.ok(game.revealLocation());
  assert.equal(game.currentLocation.catalogId, catalogId);
  return game.currentLocation;
}
const instance = (game, catalogId) => game.cardInstance(data.byId.get(catalogId));
const give = (game, seat, catalogId) => { const card = instance(game, catalogId); game.players[seat].hand.push(card); return card; };
const equip = (game, seat, catalogId) => { const card = instance(game, catalogId); game.players[seat].equipment.push(card); game.players[seat].played.push(card); return card; };
const offer = (game, catalogId) => { const card = instance(game, catalogId); game.market.push(card); return card; };
/** Answer every pending choice: the defender takes the hit and declines Reversals; programs take `pick` (an option id,
 * or a function choosing one) or their first option. Returns what was asked. */
function settle(game, { pick = null } = {}) {
  const asked = [];
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    asked.push(pending);
    const wanted = typeof pick === "function" ? pick(pending) : pick;
    const id = ["defense", "reaction", "reversal"].includes(pending.kind) ? "pass"
      : wanted !== null && wanted !== undefined && pending.options.some((option) => option.id === wanted) ? wanted : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
  return asked;
}
const useScene = (game, player) => {
  const action = game.getLegalActions(player.id).find((entry) => entry.type === "use-location");
  assert.ok(action, "the scene action is offered");
  assert.ok(game.applyAction(action));
};
const sceneIs = (game, catalogId) => game.currentLocation?.catalogId === catalogId;
const nextOwnTurn = (game, player, phase = "Yell") => { game.turns += 2; game.startTurn(player); game.phase = phase; };
const labels = (pending) => pending.options.map((option) => option.label);
const sceneAction = (game, player) => game.getLegalActions(player.id).some((entry) => entry.type === "use-location");
function activateCombo(game, player, catalogId) {
  const combo = game.slotLearnedCombo(player.id, data.byId.get(catalogId));
  game.gainMomentum(player, 100, "test");
  const use = game.getLegalActions(player.id).find((action) => action.type === "activate-combo" && action.cardId === combo.instanceId);
  assert.ok(use, `${combo.name} can be used`);
  assert.ok(game.applyAction(use));
  return combo;
}

test("Locations wave 2: every Location this wave unlocks runs and is dealt", () => {
  for (const id of WAVE) assert.deepEqual(inspectProgram(pack.programs[id]), [], id);
  for (const id of WAVE) assert.ok(data.cards.some((card) => card.catalogId === id), `${id} is in the Location deck`);
});

test("Assembly-Chair Storage Room: exhaust an Armor on reveal to draw; discard to ready an item in the Yell; two readies outside Initiate end the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  const helmet = equip(game, me.id, BIKE_HELMET);
  equip(game, them.id, CHESTPLATE);
  const handBefore = [me.hand.length, them.hand.length];
  stageScene(game, ASSEMBLY);
  const asked = settle(game);
  assert.equal(asked.length, 2, "each player in turn");
  assert.match(asked[0].prompt, /^Assembly-Chair Storage Room: /);
  assert.deepEqual(labels(asked[0]), ["Exhaust 1 Armor: draw 1", "Not now"]);
  assert.deepEqual([me.hand.length, them.hand.length], handBefore.map((count) => count + 1));
  assert.ok(game.equipmentIsExhausted(me, helmet), "the Armor paid for it");
  // The Yell action: discard 1 card, then ready the exhausted Helmet (a choice the player may decline).
  give(game, me.id, JAB);
  useScene(game, me);
  const ready = settle(game, { pick: helmet.instanceId });
  assert.ok(ready.some((pending) => pending.options.some((option) => option.id === helmet.instanceId && option.label === helmet.name)), "the item is offered by name");
  assert.equal(game.equipmentIsExhausted(me, helmet), false, "readied");
  assert.equal(sceneAction(game, me), false, "once per turn");
  assert.ok(sceneIs(game, ASSEMBLY), "one ready so far");
  // A second actual ready outside Initiate (a Learned Combo's) ends the scene, once the Combo is over.
  equip(game, me.id, TEMPO_METER);
  game.setEquipmentReady(me, helmet, false);
  activateCombo(game, me, BLOCK_STOCK);
  settle(game);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the second ready");
});

test("After-Hours Equipment Cage: each player may ready a Gear on reveal; the first paid exhaust on their own turn each round gives 1 Focus; the third ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  const meter = equip(game, me.id, TEMPO_METER);
  game.setEquipmentReady(me, meter, false);
  stageScene(game, CAGE);
  const asked = settle(game, { pick: meter.instanceId });
  assert.equal(asked.length, 1, "only a player with an exhausted Gear is asked");
  assert.deepEqual(labels(asked[0]), [meter.name, "Done"], "the ready is optional");
  assert.equal(game.equipmentIsExhausted(me, meter), false);
  // A Learned Combo that exhausts a Weapon as its cost: the Focus comes once the Combo's action is over.
  const tacks = equip(game, me.id, THUMBTACKS);
  const focus = me.focus;
  activateCombo(game, me, FLEXIBLE_SCHEDULE);
  settle(game);
  assert.ok(game.equipmentIsExhausted(me, tacks), "the Weapon paid the Combo's cost");
  assert.equal(me.focus, focus + 1, "first paid exhaust this round: +1 Focus");
  assert.ok(game.events.some((event) => event.type === "scene-count" && event.key === "checkouts" && event.count === 1));
  // A second paid exhaust the same round: counted, but no more Focus.
  game.setEquipmentReady(me, tacks, true);
  delete game.sp().comboCycleUsed[me.id];
  activateCombo(game, me, FLEXIBLE_SCHEDULE);
  settle(game);
  assert.equal(me.focus, focus + 1, "once per round");
  // The opponent's paid exhaust on my turn counts toward the Scene Change but gives them nothing.
  const theirs = equip(game, them.id, RULER);
  const run = game.runFor(them, theirs, "passive", { attackCard: null });
  assert.ok(game.host().exhaustItem(run, theirs.instanceId, false));
  const theirFocus = them.focus;
  game.settleSceneEvents();
  assert.equal(them.focus, theirFocus, "not their own turn");
  game.settleSceneExit();
  assert.ok(sceneIs(game, NEXT), "the third paid exhaust ends the scene");
});

test("Fastener Supply Counter: discard 1 other card to equip a Gear in the Yell (chosen first, a normal hand equip); the third Gear equip ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, FASTENERS);
  const meter = give(game, me.id, TEMPO_METER);
  assert.equal(sceneAction(game, me), false, "a Gear and no other card to pay with: not offered");
  const jab = give(game, me.id, JAB);
  const focus = me.focus;
  useScene(game, me);
  const asked = settle(game);
  assert.deepEqual(asked, [], "one Gear and one other card: nothing to ask");
  assert.ok(me.equipment.includes(meter), "the Gear is equipped");
  assert.ok(me.discard.includes(jab), "the other card paid for it");
  assert.ok(me.focus >= focus, "a normal hand equip (its printed Focus)");
  assert.ok(game.events.some((event) => event.type === "scene-count" && event.key === "fastenerInstallations" && event.count === 1));
  assert.equal(sceneAction(game, me), false, "once per turn");
  // Two Gears in hand: the player picks which to equip, then pays with the other.
  nextOwnTurn(game, me);
  const watch = give(game, me.id, STOPWATCH); const spare = give(game, me.id, TEMPO_METER);
  useScene(game, me);
  settle(game, { pick: watch.instanceId });
  assert.ok(me.equipment.includes(watch) && me.discard.includes(spare));
  // A Gear equipped at Initiate is a Gear Equip here too: the third ends the scene.
  nextOwnTurn(game, me, "Initiate");
  const third = give(game, me.id, TEMPO_METER);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: third.instanceId }));
  settle(game);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the third Gear Equip");
});

test("Equipment Locker Room: each player may take an Armor back on reveal; the first own-turn Armor equip gives 1 extra Focus; the second ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Initiate"); const them = game.opponentOf(me);
  const helmet = equip(game, me.id, BIKE_HELMET);
  equip(game, them.id, CHESTPLATE);
  stageScene(game, LOCKERS);
  const asked = settle(game, { pick: (pending) => pending.playerId === me.id ? helmet.instanceId : "done" });
  assert.equal(asked.length, 2);
  assert.ok(me.hand.includes(helmet) && !me.equipment.includes(helmet), "back in hand");
  assert.equal(them.equipment.length, 1, "the other player kept theirs");
  assert.ok(fightLog(game, me.id).some((line) => line === `You take ${helmet.name} back to hand.`));
  const focus = me.focus;
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: helmet.instanceId }));
  settle(game);
  const printed = Number(helmet.focusValue ?? 0) || 0;
  assert.equal(me.focus, focus + printed + 1, "printed Focus plus 1 extra for the first Armor equip");
  const chest = give(game, me.id, CHESTPLATE);
  const focus2 = me.focus;
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: chest.instanceId }));
  settle(game);
  assert.equal(me.focus, focus2 + (Number(chest.focusValue ?? 0) || 0), "only the first each turn");
  assert.ok(sceneIs(game, NEXT), "Scene Change after the second own-turn Armor Equip");
});

test("No-Parking Loading Dock: +2 on the first Attack each turn with exactly 1 Weapon and 1 free Hand; an equip that fills the last free Hand ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, LOADING_DOCK);
  equip(game, me.id, THUMBTACKS);
  const jab = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  settle(game);
  const attack = game.events.findLast((event) => event.type === "attack");
  assert.equal(attack.breakdown.attackParts.find((part) => part.label === "Location")?.value, 2, "1 Weapon, 1 free Hand");
  // An equip that leaves a Hand free does not change the scene; one that fills the last free Hand does.
  nextOwnTurn(game, me, "Initiate");
  const buckler = give(game, me.id, BUCKLER);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: buckler.instanceId }));
  settle(game);
  assert.equal(game.freeHands(me), 0);
  assert.ok(sceneIs(game, NEXT), "Scene Change: the equip filled the last free Hand");
  assert.equal(them.equipment.length, 0);
});

test("Accreditation Stamp Room: a paid Market purchase after promoting this turn costs 2 less (minimum 1), worked out without spending it; the second ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Ascend");
  stageScene(game, STAMP_ROOM);
  const card = offer(game, COFFEE);
  const printed = game.discountedPlan(me, card).price;
  assert.equal(game.purchasePlan(me, card).price, printed, "not promoted this turn: no discount");
  me.xp = 999; me.completedTasks.push(me.beltIndex + 1);
  assert.ok(game.applyAction({ type: "promote", playerId: me.id }));
  settle(game);
  const expected = Math.max(1, printed - 2);
  assert.equal(game.purchasePlan(me, card).price, expected);
  assert.equal(game.purchasePlan(me, card).price, expected, "asking the price spends nothing");
  me.focus = 20;
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: card.instanceId }));
  settle(game);
  assert.equal(20 - me.focus, expected, "paid the discounted price");
  assert.ok(fightLog(game, me.id).some((line) => line.startsWith("Accreditation Stamp Room: your")), "the log names the discount");
  const second = offer(game, COFFEE);
  assert.equal(game.purchasePlan(me, second).price, printed, "only the first paid purchase after promoting");
  // Next turn, promoted again: the second discounted purchase ends the scene.
  nextOwnTurn(game, me, "Ascend");
  me.beltCheckActionUsed = false; me.completedTasks.push(me.beltIndex + 1);
  assert.ok(game.applyAction({ type: "promote", playerId: me.id }));
  settle(game);
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: second.instanceId }));
  settle(game);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the second discounted purchase");
});

test("Under-Desk Night Exchange: each player may replace a face-up Market card on reveal; the first Consumable purchase each turn costs 1 less; the third ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Ascend");
  const old = game.market[0];
  stageScene(game, NIGHT_EXCHANGE);
  const asked = settle(game, { pick: (pending) => pending.playerId === me.id ? old.instanceId : "done" });
  assert.equal(asked.length, 2, "each player in turn");
  assert.ok(asked[0].options.some((option) => option.id === old.instanceId && option.label === old.name), "Market cards are offered by name");
  assert.ok(!game.market.includes(old) && game.marketDiscard.includes(old), "discarded from the Market");
  assert.ok(fightLog(game, me.id).some((line) => line.includes("from the Market; its slot refills")));
  me.focus = 30;
  const buys = [COFFEE, ICE_PACK, SPARE_WRAP].map((id) => offer(game, id));
  const price = (card) => game.discountedPlan(me, card).price;
  const first = buys[0];
  assert.equal(game.purchasePlan(me, first).price, Math.max(1, price(first) - 1));
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: first.instanceId }));
  assert.equal(game.purchasePlan(me, buys[1]).price, price(buys[1]), "only the first each turn");
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: buys[1].instanceId }));
  assert.ok(sceneIs(game, NIGHT_EXCHANGE));
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: buys[2].instanceId }));
  settle(game);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the third Consumable Market purchase");
});

test("Employee Recreation Cabinet Room and Projection Training Suite: heard once a Learned Combo's whole payoff is over", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, ARCADE);
  equip(game, me.id, THUMBTACKS);
  give(game, me.id, JAB);
  activateCombo(game, me, FLEXIBLE_SCHEDULE);
  // The Combo asks its zone first; only then does the Location offer its trade.
  const first = game.pendingChoice;
  assert.match(first.prompt, /Choose a zone/);
  game.resolveChoice({ optionId: first.options[0].id });
  const trade = game.pendingChoice;
  assert.match(trade.prompt, /^Employee Recreation Cabinet Room: /);
  assert.deepEqual(labels(trade), ["Discard 1 card: draw 2", "Not now"]);
  const hand = me.hand.length;
  settle(game);
  assert.equal(me.hand.length, hand - 1 + 2);
  assert.ok(game.events.some((event) => event.type === "scene-count" && event.key === "arcadeCompletions" && event.count === 1));

  // Projection Training Suite: on reveal each player keeps or bottoms their top card; after the first Combo each round,
  // they may take an Attack back from their discard pile.
  const other = newGame(9);
  const player = toPhase(other, "Yell");
  const top = player.deck.at(-1);
  stageScene(other, PROJECTION);
  const looks = settle(other, { pick: (pending) => pending.playerId === player.id ? "done" : pending.options[0].id });
  assert.equal(looks.length, 2, "each player looks at their own top card");
  assert.match(looks[0].prompt, /Keep on top of your deck/);
  assert.equal(player.deck[0], top, "declined to keep it: it went to the bottom");
  equip(other, player.id, THUMBTACKS);
  const discarded = instance(other, JAB); player.discard.push(discarded);
  activateCombo(other, player, FLEXIBLE_SCHEDULE);
  settle(other, { pick: discarded.instanceId });
  assert.ok(player.hand.includes(discarded), "the Attack came back to hand");
});

test("Vending-Machine Meditation Nook: bottom-deck a Consumable for 2 bonus Focus (it is not used); the third Consumable use ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, VENDING);
  const snack = give(game, me.id, COFFEE);
  const focus = me.focus;
  useScene(game, me);
  settle(game);
  assert.equal(me.focus, focus + 2);
  assert.equal(me.deck[0], snack, "bottom-decked, not used");
  assert.equal(game.events.some((event) => event.type === "scene-count" && event.key === "vendingUses"), false, "not a Consumable use");
  for (let use = 0; use < 3; use += 1) {
    const card = give(game, me.id, SPARE_WRAP);
    assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: card.instanceId }), "a Consumable use");
    settle(game);
  }
  assert.ok(sceneIs(game, NEXT), "Scene Change after the third Consumable use resolves");
});

test("Renovation Procurement Bay: discard a ready Weapon for +3 on the next Attack this Yell; a strike using it that deals 3 or more ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, PROCUREMENT);
  assert.equal(sceneAction(game, me), false, "no ready Weapon: not offered");
  const tacks = equip(game, me.id, THUMBTACKS);
  useScene(game, me);
  const [offer] = settle(game);
  assert.equal(offer, undefined, "the only option is the paid one: nothing to ask");
  assert.ok(me.discard.includes(tacks) && !me.equipment.includes(tacks), "the Weapon was discarded");
  const jab = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  settle(game);
  const attack = game.events.findLast((event) => event.type === "attack");
  assert.equal(attack.breakdown.attackParts.find((part) => part.label === "Next Attack")?.value, 3);
  assert.ok(attack.damage >= 3, "the boosted Jab deals at least 3");
  assert.ok(sceneIs(game, NEXT), "Scene Change after that strike");
});

test("Canteen Tray-Return Conveyor: after a Consumable you used returns to the Supply, you may bottom-deck an Attack from your discard pile to draw 1; the second ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, TRAY_RETURN);
  const wrap = give(game, me.id, SPARE_WRAP);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: wrap.instanceId }));
  assert.equal(game.pendingChoice, null, "no Attack in the discard pile: nothing to offer");
  const old = instance(game, JAB); me.discard.push(old);
  const hand = me.hand.length;
  const second = give(game, me.id, SPARE_WRAP);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: second.instanceId }));
  assert.deepEqual(labels(game.pendingChoice), ["Bottom-deck 1 Attack from your discard pile: draw 1", "Not now"], "nothing was spent by the first return");
  settle(game);
  assert.equal(me.deck[0], old, "the Attack went to the bottom of the deck");
  assert.equal(me.hand.length, hand + 1, "and its player drew 1");
  me.discard.push(instance(game, JAB));
  const third = give(game, me.id, SPARE_WRAP);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: third.instanceId }));
  assert.equal(game.pendingChoice, null, "once per turn");
  nextOwnTurn(game, me);
  me.discard.push(instance(game, JAB));
  const fourth = give(game, me.id, SPARE_WRAP);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: fourth.instanceId }));
  settle(game);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the second Attack moved this way");
});

test("Interior Zen Atrium: before any Attack this turn, bottom-deck an Attack to draw 2; the first Attack then has -1, even after the scene leaves; it ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, ZEN_ATRIUM);
  give(game, me.id, JAB);
  const hand = me.hand.length;
  useScene(game, me);
  settle(game);
  assert.equal(me.hand.length, hand - 1 + 2);
  const jab = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  settle(game);
  const attack = game.events.findLast((event) => event.type === "attack");
  assert.equal(attack.breakdown.attackParts.find((part) => part.label === "Next Attack")?.value, -1);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the Attack using the penalty resolves");
  // A player who has already attacked this turn cannot use it.
  const other = newGame(5);
  const player = toPhase(other, "Yell");
  stageScene(other, ZEN_ATRIUM);
  const first = give(other, player.id, JAB);
  assert.ok(other.applyAction({ type: "play-attack", playerId: player.id, cardId: first.instanceId }));
  settle(other);
  give(other, player.id, JAB);
  assert.equal(sceneAction(other, player), false, "an Attack was already played this turn");
});

test("A scene event waits for its action and is dropped once its Location has left play", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, CAGE);
  const meter = equip(game, me.id, TEMPO_METER);
  game.queueSceneEvent("equipmentExhaust", me, { eventCard: meter, paidCost: true });
  game.offerChoice({ kind: "sp-program-test", playerId: me.id, options: [{ id: "ok", label: "OK" }] });
  const focus = me.focus;
  game.settleSceneEvents();
  assert.equal(me.focus, focus, "a question is waiting: not yet");
  game.clearChoices();
  game.revealLocation();
  game.settleSceneEvents();
  assert.equal(me.focus, focus, "the Cage left play: its event is dropped");
});

test("Review: a bonus's name stays with the Attack that took it; the same card played again later did not use it", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, PROCUREMENT);
  equip(game, me.id, THUMBTACKS);
  useScene(game, me);
  settle(game);
  them.def = 50; // the boosted strike is soaked: no Scene Change yet
  const jab = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  settle(game);
  assert.ok(sceneIs(game, PROCUREMENT));
  // A later turn: that same Jab, no bonus paid, now lands hard.
  me.discard = me.discard.filter((card) => card !== jab); me.played = me.played.filter((card) => card !== jab);
  game.hide(me);
  nextOwnTurn(game, me);
  them.def = 0; me.atk = 5;
  me.hand.push(jab);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  settle(game);
  assert.ok(game.events.findLast((event) => event.type === "attack").damage >= 3);
  assert.ok(sceneIs(game, PROCUREMENT), "a strike that did not use the bonus does not end the scene");
});

test("Review: the log names what a Location's discount actually took off (its minimum can leave less)", () => {
  const game = newGame();
  const me = toPhase(game, "Ascend");
  stageScene(game, STAMP_ROOM);
  const card = offer(game, COFFEE);
  me.xp = 999; me.completedTasks.push(me.beltIndex + 1);
  assert.ok(game.applyAction({ type: "promote", playerId: me.id }));
  settle(game);
  const printed = game.discountedPlan(me, card).price;
  const paid = game.purchasePlan(me, card).price;
  assert.ok(printed > paid, "the discount applies");
  me.focus = 20;
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: card.instanceId }));
  settle(game);
  const line = game.events.findLast((event) => event.type === "scene-discount");
  assert.equal(line.amount, printed - paid, "the Focus it actually took off");
});
