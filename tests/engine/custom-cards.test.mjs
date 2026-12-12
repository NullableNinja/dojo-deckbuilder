// Custom cards (engine/custom-cards.mjs): the Card Forge's specs become real cards on a Second Printing table, through
// the same rules as printed cards, and anything outside the menu is refused. (Cut-over M12 retired the First Printing
// tables these tests once dealt; what only those tables did went with them. Every menu entry's program, its trials and
// its effects on the right fighter are tests/forge/forge-cards.test.mjs.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { applyPosition } from "../../engine/positions.mjs";
import { buildCustomCard, customCardCost, customCardProblems, customCardProgramText } from "../../engine/custom-cards.mjs";
import { trialCard } from "../../engine/card-trials.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { createHash } from "node:crypto";

const dir = new URL("../../content/editions/second-printing/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, dir), "utf8"));
const base = await loadGameData();
const data = createSecondPrintingData(base, { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") });
const menu = data.forge;
const FIGHTERS = base.cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const attack = { catalogId: "FORGE-A1", name: "Overtime Uppercut", kind: "Attack", zone: "High", power: 3, effects: [{ id: "draw", amount: 1 }, { id: "focus", amount: 1 }] };
const defense = { catalogId: "FORGE-D1", name: "Stapler Parry", kind: "Defense", zone: "Mid", power: 3, effects: [{ id: "counter", amount: 2 }] };
const kata = { catalogId: "FORGE-K1", name: "Inbox Zero Kata", kind: "Kata", effects: [{ id: "focus", amount: 1 }, { id: "power", amount: 1 }] };
/** A Second Printing table with these forged cards in a deck (the test bench's placement). */
const game = (specs, seed = 5) => new SecondPrintingGame(data, { seed, characters: [FIGHTERS[0], FIGHTERS[1]], table: { customCards: specs } });
const specFor = (effect, kind, catalogId) => ({ catalogId, name: `Trial ${effect.label}`, kind, ...(menu.kinds[kind].zone ? { zone: "Mid", power: 3 } : {}), effects: [{ id: effect.id, amount: effect.max }] });

test("a spec is built from the menu: its cost, stats, own deck, timing and rules text", () => {
  const { card } = buildCustomCard(menu, attack);
  assert.equal(card.subtype, "Attack");
  assert.equal(card.stats["Attack Power"], "3");
  assert.equal(card.deck, "Forge", "never in the Market");
  assert.equal(card.timing, menu.kinds.Attack.secondPrinting.timing);
  assert.equal(customCardCost(menu, attack), 6, "3 power + 1 + draw 1 + focus 0.5, rounded up");
  assert.equal(card.rulesText, "On Hit: draw 1 card; then gain 1 Focus.");
  assert.equal(card.rulesText, customCardProgramText(menu, attack));
});

test("a forged Kata has no zone or power, needs an effect, and prices like a printed one", () => {
  const { card } = buildCustomCard(menu, kata);
  assert.equal(card.subtype, "Kata");
  assert.equal(card.zone, null);
  assert.deepEqual(card.stats, {});
  assert.equal(customCardCost(menu, kata), 3, "Pinan Nidan prints the same pair at 3");
  assert.equal(card.rulesText, "As you play this: gain 1 Focus; then your next Attack this turn gets +1 Power on its first strike.");
  assert.ok(customCardProblems(menu, { ...kata, effects: [] }).includes("effects"));
});

test("anything outside the menu is refused, never guessed", () => {
  assert.deepEqual(customCardProblems(menu, attack), []);
  assert.ok(customCardProblems(menu, { ...attack, power: 9 }).includes("power"));
  assert.ok(customCardProblems(menu, { ...attack, effects: [{ id: "counter", amount: 1 }] }).includes("effect counter"), "counter damage is a Defense effect");
  assert.ok(customCardProblems(menu, { ...attack, effects: [{ id: "draw", amount: 5 }] }).includes("draw amount"));
  assert.ok(customCardProblems(menu, { ...attack, catalogId: "DDB-ATK-CORE-001" }).includes("catalogId"));
  assert.throws(() => game([{ ...attack, zone: "Sideways" }]), /outside the Card Forge menu/);
  assert.doesNotThrow(() => game([{ ...attack, effects: [{ id: "inkblot", amount: 1 }] }]), "statuses are built in: no status layer to turn on");
});

test("the designer's scene rides on the card, bounded, and never reaches the rules", () => {
  const scene = { layers: [{ kind: "cast", id: "alice", pose: "strike-high", x: 0.3, y: 1, scale: 9, flip: true }, { kind: "prop", id: "coffee-mug", x: 2, y: 0.7, scale: 1, flip: false }, { kind: "monster", id: "x" }] };
  const { card } = buildCustomCard(menu, { ...attack, art: { scene } });
  assert.equal(card.art.scene.layers.length, 2);
  assert.equal(card.art.scene.layers[0].scale, 2.5);
  assert.equal(card.art.scene.layers[1].x, 1);
});

test("a deck-placed table deals its custom cards like any other card, and the Market never shows them", () => {
  const g = applyPosition(game([attack, defense]), { seats: [{ deck: ["FORGE-A1", "FORGE-A1", "FORGE-D1"] }] });
  const zones = [...g.players[0].deck, ...g.players[0].hand];
  assert.equal(zones.filter((card) => card.catalogId === "FORGE-A1").length, 2);
  assert.ok(!g.market.some((card) => card.catalogId.startsWith("FORGE-")));
});

test("an Any-zone Attack or Defense costs a little more and plays in seeded full matches (card trials)", () => {
  const draw = menu.effects.find((effect) => effect.id === "draw");
  for (const kind of ["Attack", "Defense"]) {
    const fixed = { ...specFor(draw, kind, "FORGE-FIXED"), effects: [{ id: "draw", amount: 1 }] };
    const any = { ...fixed, catalogId: "FORGE-ANY", zone: "Any" };
    assert.deepEqual(customCardProblems(menu, any), [], kind);
    assert.equal(customCardCost(menu, any), customCardCost(menu, fixed) + 1, `${kind}: Any adds half a Focus, rounded up`);
    const card = game([any]).data.byId.get(any.catalogId);
    assert.equal(card.zone, "Any");
    const result = trialCard((seed) => game([any], seed), card);
    assert.equal(result.verdict, "pass", `${kind} with Any zone: ${result.reason}`);
  }
});

// ---- The Forge Five: custom cards placed in the Market (customCardPlacement "market") ----

const market = menu.market;
/** A Market-placed table: these specs join the Market Deck; nobody's deck changes. */
const marketGame = (specs, seed = 5, table = {}) => new SecondPrintingGame(data, { seed, characters: [FIGHTERS[0], FIGHTERS[1]], table: { balancedMarket: true, customCards: specs, customCardPlacement: "market", ...table } });
const fiveSpecs = (count) => Array.from({ length: count }, (_, index) => ({ ...attack, catalogId: `FORGE-M${index + 1}`, name: `Market Card ${index + 1}` }));
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

test("the Forge's Market numbers are menu data", () => {
  assert.deepEqual(market, { copiesEach: 1, openingRow: 1, maxCards: 5 });
});

test("a Market-placed table offers a forged card in the opening row, for every seed, and keeps it out of the decks", () => {
  for (const seed of [1, 2, 3, 5, 8, 13, 21, 34]) {
    const g = marketGame([attack, defense], seed);
    const offered = g.market.filter((card) => card.custom);
    assert.equal(offered.length >= market.openingRow, true, `seed ${seed}: a forged card is in the opening row`);
    assert.equal(g.market.length, data.definition.economy.market.rowSize, "the row is still full");
    const everywhere = [...g.market, ...g.marketDeck].filter((card) => card.custom);
    assert.equal(everywhere.length, 2 * market.copiesEach, "copiesEach of each forged card, in the row or the Market Deck");
    for (const player of g.players) assert.ok(![...player.deck, ...player.hand].some((card) => card.custom), "no seat starts with one");
  }
});

test("either seat can buy a Market-placed forged card at the Forge's price", () => {
  for (const seat of [0, 1]) {
    const g = marketGame([attack], 9);
    const card = g.market.find((entry) => entry.custom);
    const player = g.players[seat];
    player.focus = 20;
    assert.equal(g.buy(player, card), true, `seat ${seat} buys it`);
    assert.ok(player.discard.includes(card));
    assert.equal(20 - player.focus, customCardCost(menu, attack));
    assert.ok(g.events.some((event) => event.type === "purchase" && event.player === seat && event.card === attack.catalogId));
  }
});

test("the same seed gives the same Market-placed match twice", () => {
  const play = () => { const g = marketGame([attack, defense], 23); const result = g.run({ policy: difficultyPolicy("master") }); return digest({ setup: g.setup, events: result.events, winner: result.winner }); };
  assert.equal(play(), play());
});

test("a deck table records no placement: saying \"deck\" is the same table", () => {
  const plain = game([attack, defense], 17);
  assert.equal("customCardPlacement" in plain.setup.table, false, "the placement is not recorded for a deck table");
  const said = new SecondPrintingGame(data, { seed: 17, characters: [FIGHTERS[0], FIGHTERS[1]], table: { customCards: [attack, defense], customCardPlacement: "deck" } });
  assert.deepEqual(said.setup, plain.setup, "saying \"deck\" records nothing");
});

test("a Market-placed table brings at most the Forge Five: a sixth card is cut", () => {
  const g = marketGame(fiveSpecs(6));
  assert.equal(g.setup.table.customCards.length, market.maxCards);
  assert.equal(g.setup.table.customCardPlacement, "market");
  assert.ok(!g.data.byId.has("FORGE-M6"), "the sixth is not on the table");
  assert.equal(game(fiveSpecs(6)).setup.table.customCards.length, 6, "a deck table keeps them all");
  assert.throws(() => marketGame([attack], 5, { customCardPlacement: "hand" }), /customCardPlacement/);
  assert.equal("customCardPlacement" in new SecondPrintingGame(data, { seed: 5, characters: [FIGHTERS[0], FIGHTERS[1]], table: { customCardPlacement: "market" } }).setup.table, false, "no cards, nothing placed");
});
