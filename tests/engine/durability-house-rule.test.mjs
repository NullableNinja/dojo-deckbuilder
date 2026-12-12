// Durability as a house rule (docs/durability-house-rule-plan.md, step 1): the Second Printing plays without item wear
// unless a table turns the "durability" house rule on. Off, Weapons and Armor never break, roll no dice and cost their
// printed (permanent) price; on, they wear exactly as before and cost their Wear price. The First Printing refuses it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { applyHouseRuleCosts, resolveTableOptions } from "../../engine/table-options.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");
const DURABILITY = { houseRules: ["durability"] };

const newGame = (seed, table = {}) => new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]], table });

/** Counts the game's random draws, and separately the ones taken while item wear settles. */
function countDraws(game) {
  const counts = { all: 0, wear: 0 };
  const next = game.rng.next.bind(game.rng), settleWear = game.settleWear.bind(game);
  let settling = false;
  game.rng.next = () => { counts.all += 1; if (settling) counts.wear += 1; return next(); };
  game.settleWear = () => { settling = true; try { settleWear(); } finally { settling = false; } };
  return counts;
}

/** Both seats play the Master bot, which buys and equips Weapons and Armor, until the match ends. */
function playOut(game) {
  const policy = difficultyPolicy("master");
  for (let step = 0; step < 5000 && game.winner === null; step += 1) {
    game.advanceAutomaticEvents();
    if (game.winner !== null) break;
    const pending = game.pendingChoice;
    if (pending) { const preferred = policy.chooseChoice(game, pending)?.optionId; assert.ok([preferred, ...pending.options.map((option) => option.id)].some((id) => id !== undefined && game.resolveChoice({ optionId: id }))); continue; }
    const legal = game.getLegalActions(game.activePlayer);
    const preferred = policy.chooseAction(game, legal);
    assert.ok([preferred, ...legal].some((action) => action && game.applyAction(action)));
  }
  assert.notEqual(game.winner, null);
  return game;
}

const marketItem = (game, subtype) => {
  const card = data.cards.find((entry) => entry.subtype === subtype && entry.fpCostByHouseRule?.durability !== undefined);
  return game.cardInstance(game.data.byId.get(card.catalogId));
};
const usedEquipment = (seed, table) => {
  const game = newGame(seed, table);
  const counts = countDraws(game);
  const me = game.players[0];
  const weapon = marketItem(game, "Weapon");
  me.equipment.push(weapon);
  for (let action = 0; action < 30 && me.equipment.includes(weapon); action += 1) { game.markUse(me, weapon); game.sp().action += 1; game.settleWear(); }
  return { game, counts, me, weapon };
};

// ---- The table option -------------------------------------------------------------------------

test("Durability is off by default and recorded in the setup only when a table turns it on", () => {
  assert.deepEqual(newGame(1).tableOptions.houseRules, []);
  assert.equal(newGame(1).definition.equipment.durability.enabled, false);
  const on = newGame(1, DURABILITY);
  assert.deepEqual(on.tableOptions.houseRules, ["durability"]);
  assert.deepEqual(on.setup.table.houseRules, ["durability"], "saves and replays rebuild the same rules");
  assert.equal(on.definition.equipment.durability.enabled, true);
  assert.equal(data.definition.equipment.durability.enabled, false, "the canonical definition is never mutated");
});

test("Durability is a Second Printing house rule: a table of another edition refuses it", () => {
  assert.throws(() => resolveTableOptions(base.definition, DURABILITY), /durability is not part of the first-printing/);
  assert.deepEqual(resolveTableOptions(base.definition, DURABILITY, "second-printing").houseRules, ["durability"]);
});

test("Durability sits in canonical order with the other house rules", () => {
  const game = newGame(2, { houseRules: ["durability", "market-scramble", "durability"] });
  assert.deepEqual(game.tableOptions.houseRules, ["market-scramble", "durability"]);
});

// ---- Wear off and on ---------------------------------------------------------------------------

test("wear off: a used item never wears, never breaks and rolls no d100", () => {
  const { game, counts, me, weapon } = usedEquipment(5);
  assert.ok(me.equipment.includes(weapon), "still equipped after 30 uses");
  assert.deepEqual(game.sp().items, {}, "no durability state is created");
  assert.equal(counts.wear, 0, "no dice are rolled for wear");
  assert.equal(game.events.filter((event) => event.type === "equipment-broke").length, 0);
});

test("wear on: each use wears the item and rolls one d100 from the game's seeded RNG until it breaks", () => {
  const { game, counts, me, weapon } = usedEquipment(5, DURABILITY);
  assert.ok(!me.equipment.includes(weapon) && me.destroyed.includes(weapon), "it broke and left play");
  const uses = game.sp().items[weapon.instanceId].receipts.length;
  assert.ok(uses >= 1);
  assert.equal(counts.wear, uses, "exactly one d100 per settled use");
  assert.deepEqual(game.events.filter((event) => event.type === "equipment-broke").map((event) => event.card), [weapon.catalogId]);
});

test("whole matches without Durability: items last, no wear dice; with it: items wear and break, every roll a receipt", () => {
  let offItems = 0, onReceipts = 0, onBreaks = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const off = newGame(seed), offCounts = countDraws(off);
    playOut(off);
    offItems += off.players.reduce((sum, player) => sum + player.equipment.filter((card) => card.quality).length, 0);
    assert.equal(offCounts.wear, 0, `seed ${seed}: no wear dice`);
    assert.deepEqual(off.sp().items, {}, `seed ${seed}: no durability state`);
    assert.ok(!off.events.some((event) => event.type === "equipment-broke"), `seed ${seed}: nothing broke`);

    const on = newGame(seed, DURABILITY), onCounts = countDraws(on);
    playOut(on);
    const receipts = Object.values(on.sp().items).reduce((sum, state) => sum + state.receipts.length, 0);
    assert.equal(onCounts.wear, receipts, `seed ${seed}: one d100 per qualifying use`);
    onReceipts += receipts;
    onBreaks += on.events.filter((event) => event.type === "equipment-broke").length;
  }
  assert.ok(offItems > 0, "the bots did equip Weapons or Armor");
  assert.ok(onReceipts > 0 && onBreaks > 0, "with Durability, items wore and some broke");
});

test("a Durability match replays exactly from its recorded setup", () => {
  const first = playOut(newGame(9, DURABILITY));
  const again = playOut(new SecondPrintingGame(data, { seed: first.seed, characters: [fighters[9 % fighters.length], fighters[(9 * 7 + 3) % fighters.length]], table: first.setup.table }));
  assert.equal(JSON.stringify(again.events), JSON.stringify(first.events));
});

// ---- Prices ------------------------------------------------------------------------------------

test("the Market charges the printed price without Durability and the Wear price with it", () => {
  for (const subtype of ["Weapon", "Defense Equipment"]) {
    const printed = data.cards.find((card) => card.subtype === subtype && card.fpCostByHouseRule);
    const off = newGame(4), on = newGame(4, DURABILITY);
    assert.equal(off.purchaseCost(off.players[0], off.data.byId.get(printed.catalogId)), printed.fpCost);
    const worn = on.data.byId.get(printed.catalogId);
    assert.equal(on.purchaseCost(on.players[0], worn), printed.fpCostByHouseRule.durability);
    assert.equal(worn.printedFpCost, printed.fpCost, "the printed price is kept beside the active one");
  }
});

test("discounts stack on the active price, and a printed-cost threshold reads it", () => {
  const printed = data.cards.find((card) => card.fpCostByHouseRule);
  const wear = printed.fpCostByHouseRule.durability;
  const priceWith = (table, discount) => {
    const game = newGame(4, table), me = game.players[0];
    game.addStatus(me, { action: "modifyCost", amount: -1, duration: "nextPurchase", floor: 0, ...discount });
    return game.purchaseCost(me, game.data.byId.get(printed.catalogId));
  };
  assert.equal(priceWith({}, {}), printed.fpCost - 1);
  assert.equal(priceWith(DURABILITY, {}), wear - 1);
  // "A card costing P or more": the Wear price is below P, so under Durability the discount does not apply.
  assert.equal(priceWith({}, { minimumPrintedCost: printed.fpCost }), printed.fpCost - 1);
  assert.equal(priceWith(DURABILITY, { minimumPrintedCost: printed.fpCost }), wear);
});

test("Gear and every non-wearing card keep one price in both modes", () => {
  const on = newGame(4, DURABILITY);
  for (const card of data.cards.filter((entry) => !["Weapon", "Defense Equipment"].includes(entry.subtype))) {
    assert.equal(card.fpCostByHouseRule, undefined, card.catalogId);
    assert.equal(on.data.byId.get(card.catalogId), card, `${card.catalogId} is not copied`);
  }
});

test("applyHouseRuleCosts: no copy without a repricing rule, a cached copy with one, two repricing rules refused", () => {
  assert.equal(applyHouseRuleCosts(data, []), data);
  assert.equal(applyHouseRuleCosts(data, ["market-scramble"]), data);
  const repriced = applyHouseRuleCosts(data, ["durability"]);
  assert.notEqual(repriced, data);
  assert.equal(applyHouseRuleCosts(data, ["durability"]), repriced, "cached per data and rules");
  const printed = data.cards.find((card) => card.fpCostByHouseRule);
  assert.equal(data.byId.get(printed.catalogId).fpCost, printed.fpCost, "the canonical cards keep their printed price");
  const doubled = { ...data, cards: [{ catalogId: "TEST-ITEM", fpCost: 5, fpCostByHouseRule: { durability: 3, "market-scramble": 4 } }] };
  assert.throws(() => applyHouseRuleCosts(doubled, ["durability", "market-scramble"]), /both reprice TEST-ITEM/);
});
