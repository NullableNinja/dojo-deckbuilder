// The Care Package house rule in the engine (owner decision 222; engine/economy/opening-pack.mjs): an opt-in assist, off by
// default. With it on, seat 0 (the player at a table against the computer) opens one Common Market card of each of
// Attack, Defense, Armor, Weapon and Consumable from the table's printing, chosen from a seeded stream of the match's
// seed and shuffled into that seat's deck for this game only. On the Second Printing engine (the First Printing cases
// went with the printing, cut-over M12).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { applyPosition } from "../../engine/positions.mjs";
import { choosePack, openingPacks, packRng, rarityOf, slotRarity } from "../../engine/economy/opening-pack.mjs";
import { assistHouseRules, resolveTableOptions } from "../../engine/table-options.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const base = await loadGameData();
const secondPrinting = createSecondPrintingData(base, { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") });
const fighters = secondPrinting.cards.filter((card) => card.cardType === "Character");
const CARE = { houseRules: ["care-package"] };
const RULE = secondPrinting.definition.openingPack;
const SLOTS = { Attack: "Attack", Defense: "Defense", Armor: "Defense Equipment", Weapon: "Weapon", Consumable: "Consumable" };

const characters = (seed) => [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];
const secondGame = (seed, table = {}) => new SecondPrintingGame(secondPrinting, { seed, characters: characters(seed), table });
const PRINTINGS = [["Second Printing", secondPrinting, secondGame]];

const zonesOf = (player) => [...player.deck, ...player.hand];
const loaned = (player) => zonesOf(player).filter((card) => card.openingPack);
const marketCards = (data) => data.cards.filter((card) => data.definition.economy.market.decks.includes(card.deck));

/** Both seats play the Master bot until the match ends. */
function playOut(game) {
  const policy = difficultyPolicy("master");
  for (let step = 0; step < 6000 && game.winner === null; step += 1) {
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

// ---- The house rule and its data ----------------------------------------------------------------

test("the Care Package is a canonical house rule with an engine variant, off by default, and an assist", () => {
  const rules = JSON.parse(readFileSync(new URL("../../content/rules.json", import.meta.url), "utf8")).houseRules;
  const rule = rules.find((entry) => entry.id === "care-package");
  assert.equal(rule.name, "Care Package");
  assert.equal(rule.quickDuel.status, "supported");
  assert.equal(rule.assist, true);
  assert.equal(rule.editions, undefined, "both printings deal it");
  assert.equal(RULE.enabled, false, "off by default");
  assert.deepEqual(RULE.seats, [0], "the player alone");
  assert.deepEqual(RULE.slots.map((slot) => [slot.label, slot.subtype]), Object.entries(SLOTS));
  assert.equal(RULE.rarity, "Common");
  assert.deepEqual(assistHouseRules(secondPrinting.definition), ["care-package"]);
  assert.deepEqual(resolveTableOptions(secondPrinting.definition, {}, secondPrinting.edition).houseRules, []);
});

test("off: no pack, no marked card, and the setup records nothing new", () => {
  for (const [name, , newGame] of PRINTINGS) {
    const game = newGame(3);
    assert.deepEqual(game.openingPacks, [], name);
    assert.equal(game.setup.openingPacks, undefined, `${name}: setups without the rule stay as they were`);
    assert.equal(game.players.flatMap(loaned).length, 0, name);
    assert.equal(game.definition.openingPack.enabled, false, name);
  }
});

// ---- The pack ------------------------------------------------------------------------------------

for (const [name, data, newGame] of PRINTINGS) {
  test(`${name}: on, the player opens exactly one Common Attack, Defense, Armor, Weapon and Consumable of the printing`, () => {
    const game = newGame(11, CARE);
    assert.deepEqual(game.tableOptions.houseRules, ["care-package"]);
    assert.equal(game.definition.openingPack.enabled, true);
    assert.equal(data.definition.openingPack.enabled, false, "the canonical definition is never mutated");
    const [pack] = game.setup.openingPacks;
    assert.equal(pack.seat, 0);
    assert.deepEqual(pack.cards.map((card) => card.slot), Object.keys(SLOTS));
    const printed = new Map(marketCards(data).map((card) => [card.catalogId, card]));
    for (const entry of pack.cards) {
      const card = printed.get(entry.catalogId);
      assert.ok(card, `${entry.catalogId} is a Market card of the ${name}`);
      assert.equal(card.subtype, SLOTS[entry.slot], `${card.name} fills the ${entry.slot} slot`);
      assert.equal(entry.rarity, "Common");
      assert.equal(rarityOf(card, RULE), "Common", `${card.name} is Common`);
    }
    const mine = loaned(game.players[0]);
    assert.deepEqual(mine.map((card) => card.catalogId).sort(), pack.cards.map((card) => card.catalogId).sort(), "shuffled into the player's deck (or opening hand)");
    assert.equal(loaned(game.players[1]).length, 0, "the computer opens nothing");
    assert.equal(zonesOf(game.players[0]).length, zonesOf(newGame(11).players[0]).length + 5);
    assert.equal(zonesOf(game.players[1]).length, zonesOf(newGame(11).players[1]).length);
  });

  test(`${name}: the same seed opens the same five cards; other seeds open others`, () => {
    const packOf = (seed) => newGame(seed, CARE).setup.openingPacks[0].cards.map((card) => card.catalogId);
    assert.deepEqual(packOf(21), packOf(21));
    assert.deepEqual(openingPacks(marketCards(data), { ...RULE, enabled: true }, { seed: 21, players: 2 })[0].cards.map((card) => card.catalogId), packOf(21), "rebuilt from the seed alone");
    const seen = new Set(Array.from({ length: 12 }, (_, seed) => packOf(seed + 1).join("|")));
    assert.ok(seen.size > 6, `${seen.size} different packs over 12 seeds`);
  });

  test(`${name}: every slot has a Common in the printing, so no slot falls back`, () => {
    for (const slot of RULE.slots) assert.equal(slotRarity(marketCards(data).filter((card) => card.subtype === slot.subtype), RULE), "Common", slot.label);
  });

  test(`${name}: a whole Care Package match plays out with the bots`, () => {
    const game = playOut(newGame(5, CARE));
    assert.ok(game.round >= 1);
  });
}

test("the Second Printing prints its own rarities", () => {
  const rarities = new Set(marketCards(secondPrinting).map((card) => card.rarity));
  assert.ok(rarities.has("Common") && rarities.has("Rare"));
  const rare = marketCards(secondPrinting).find((card) => card.rarity === "Rare");
  assert.equal(rarityOf(rare, RULE), "Rare");
});

test("a type with no Common in the printing takes the lowest rarity that has one", () => {
  const card = (catalogId, subtype, rarity) => ({ catalogId, subtype, ...(rarity ? { rarity } : {}) });
  const printing = [
    card("A1", "Attack", "Common"), card("A2", "Attack", "Rare"),
    card("D1", "Defense", "Common"),
    card("R1", "Defense Equipment", "Mythic"), card("R2", "Defense Equipment", "Rare"), card("R3", "Defense Equipment", "Epic"),
    card("W1", "Weapon"),
    card("C1", "Consumable", "Legendary"), card("C2", "Consumable", "Strange"),
  ];
  const pack = choosePack(printing, RULE, packRng(9));
  assert.deepEqual(pack.map((entry) => [entry.slot, entry.catalogId, entry.rarity]), [
    ["Attack", "A1", "Common"], ["Defense", "D1", "Common"],
    ["Armor", "R2", "Rare"], ["Weapon", "W1", "Common"], ["Consumable", "C1", "Legendary"],
  ], "Armor falls back to Rare (below Epic and Mythic), Consumable to Legendary (a declared rarity before an unknown one); an unrated Weapon counts as Common");
  assert.throws(() => choosePack(printing.filter((entry) => entry.subtype !== "Weapon"), RULE, packRng(9)), /no Weapon card/);
});

test("a Care Package match is deterministic: the same seed deals the same decks and Market", () => {
  const a = secondGame(8, CARE), b = secondGame(8, CARE);
  assert.deepEqual(a.players.map((player) => zonesOf(player).map((card) => card.instanceId)), b.players.map((player) => zonesOf(player).map((card) => card.instanceId)));
  assert.deepEqual(a.market.map((card) => card.catalogId), b.market.map((card) => card.catalogId));
  assert.deepEqual(a.setup, b.setup);
});

test("with Durability on, a Second Printing pack's Weapon and Armor cost their Wear price like any other copy", () => {
  const game = secondGame(13, { houseRules: ["durability", "care-package"] });
  for (const card of loaned(game.players[0])) assert.equal(card.fpCost, game.data.byId.get(card.catalogId).fpCost, card.name);
  assert.deepEqual(game.tableOptions.houseRules, ["durability", "care-package"]);
});

test("a run's shredded cards never take a Care Package copy; a run's added cards join the pack in the deck", () => {
  const plain = secondGame(17, CARE);
  const packed = plain.setup.openingPacks[0].cards[0].catalogId;
  const game = applyPosition(secondGame(17, CARE), { seats: [{ remove: [packed], deck: [packed], redeal: true }] });
  assert.equal(loaned(game.players[0]).length, 5, "the pack card stays: remove takes only the run's own copies");
  assert.equal(zonesOf(game.players[0]).filter((card) => card.catalogId === packed).length, 2);
});

test("Boss Blitz: the player's seat opens the pack; the Boss opens none", () => {
  const game = createSecondPrintingModeGame(secondPrinting, { seed: 4, mode: "dojo-drama", players: 2, rosters: [[fighters[0].catalogId, fighters[1].catalogId, fighters[2].catalogId]], strategies: ["balanced", "balanced"], table: CARE });
  assert.equal(loaned(game.players[0]).length, 5);
  assert.equal(game.players.slice(1).flatMap(loaned).length, 0);
});
