// What Gold Stars buy (docs/card-forge-v5-plan.md part B): the engine plays the upgrades as table data
// (engine/seat-upgrades.mjs) and refuses anything content/fighter-upgrades.json does not offer; a table without them
// deals exactly as before; seeded simulations keep each shipped upgrade within the size limit; and the Workshop's
// wallet and the fairness rule (app/forge/workshop.ts, app/forge/workshop-table.ts) behave in every activity.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { Rng } from "../../engine/rng.mjs";
import { carryFirst, chooseCommendation, cleanWorkshop, commendationOptions, emptyWorkshop, forStorage, grantStamps, hasBeltAbility, levelStamps, openCommendation, paidUpgrades, refinableCards, refineCard, returnSpend, stampLevels, stampWallet, UPGRADE_RULES } from "../../app/forge/workshop.ts";
import { carriedUpgrades, commendationLoadout, playerSeatUpgrades, refinementRoom, upgradesSitOut, withUpgrades, withUpgradesOnMat } from "../../app/forge/workshop-table.ts";
import { FORGE_FIVE_POLICY } from "../../app/forge/forge-five.ts";
import { MATCH_EVENTS } from "../../app/result/match-events.ts";
import { economy } from "../../app/career/career.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const base = await loadGameData();
const second = createSecondPrintingData(base, { cards: read("../../content/editions/second-printing/cards.json").cards, programs: read("../../content/editions/second-printing/effects.json").programs, statuses: read("../../content/editions/second-printing/statuses.json") });
// The engine plays the Second Printing (the First Printing is retired, cut-over M12).
const data = second;
const rules = data.upgrades;
const FIGHTERS = data.cards.filter((card) => card.cardType === "Character");
const effectOf = (id) => rules.fighterCommendation.options.find((option) => option.id === id).effect;
const POWER = "Attack Power";
const marketCard = (printing, subtype, stat) => printing.cards.find((card) => printing.definition.economy.market.decks.includes(card.deck) && card.subtype === subtype && card.stats?.[stat] !== undefined && (card.rarity ?? "Common") === "Common");
const ATTACK = marketCard(data, "Attack", POWER);
const DEFENSE = marketCard(data, "Defense", "Guard");
// The Workshop refines Second Printing cards (docs/gold-stars-sp.md); a Second Printing table is `printing: SP_PACK`.
const SP_ATTACK = marketCard(second, "Attack", POWER);
const SP_DEFENSE = marketCard(second, "Defense", "Guard");
const SP_PACK = "combat-v3";
const spGame = (table, seed = 7) => { const fighters = second.cards.filter((card) => card.cardType === "Character"); return new SecondPrintingGame(second, { seed, characters: [fighters[0], fighters[1]], table }); };
const beltFighter = FIGHTERS.find((fighter) => hasBeltAbility(fighter.catalogId));
const plainFighter = FIGHTERS.find((fighter) => !hasBeltAbility(fighter.catalogId));
const upgraded = (commendations = [], refinements = [], seat = 0) => ({ seatUpgrades: [{ seat, commendations, refinements }] });
const game = (table, characters = [FIGHTERS[0], FIGHTERS[1]], seed = 7) => new SecondPrintingGame(data, { seed, characters, table });
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

// ---------- The engine ----------

test("a table without seat upgrades deals exactly as before (golden digests recorded before seat upgrades existed)", () => {
  // Recorded from the engine without seat upgrades. The two Second Printing digests were re-recorded at the merge of
  // Card Forge v5 into main, from origin/main's own behaviour (origin/main alone gives these digests; Forge v5 alone
  // still gives the old ones, second-11 c2f6ff8178c3abdb and second-29 743d6b558abd465a). They moved with main's card
  // round 5 (decision 245): wave 5 (dbd9d2db) and wave 6 (c960aaff) made more Second Printing Locations run, which
  // changes how these seeded tables play. They moved again with the rewritten starter deck (table revision 6, cut-over
  // milestone 1: the Second Printing deals its own starters; before, b06a576792f063ed and bfcc20729c82a792), and again
  // when the bots learned to read Second Printing programs (milestone 8; before, f8061304d3f3e26c and 8b48275c800aeca5). The First
  // Printing digests never moved until the Tempo rule (Speed & Tempo Option C, engine/tempo.mjs: whoever goes first holds
  // Tempo, +2 at a Speed lead of 2) moved all four; before: first-11 9ad93862a036acaf, second-11 444e9b2770eab8cc,
  // first-29 74588fa4912846c8, second-29 66c20f8a97291616. The First Printing digests (first-11 c4adc5d4e74ea76d,
  // first-29 b27ae8bf90bec930) went with the printing (cut-over M12).
  const golden = { "second-11": "ef57cd620fd223c8", "second-29": "ccf37affd8027baf" };
  for (const seed of [11, 29]) {
    const fighters = second.cards.filter((card) => card.cardType === "Character");
    const sp = new SecondPrintingGame(second, { seed, characters: [fighters[seed % 41], fighters[(seed * 7 + 3) % 41]], table: { balancedMarket: true } });
    const spRun = sp.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
    assert.equal(digest({ setup: sp.setup, events: spRun.events, winner: spRun.winner }), golden[`second-${seed}`]);
    assert.equal(sp.setup.table.seatUpgrades, undefined, "nothing recorded when no seat carries an upgrade");
  }
});

test("Conditioning adds 1 max HP to the commended fighter on its seat only, in both printings", () => {
  const table = upgraded([{ character: FIGHTERS[0].catalogId, effect: effectOf("conditioning") }]);
  const g = game(table);
  assert.deepEqual([g.players[0].hp, g.players[0].maxHp, g.players[1].hp], [26, 26, 25]);
  assert.equal(game(table, [FIGHTERS[2], FIGHTERS[0]]).players[1].maxHp, 25, "the computer's seat never carries the player's commendation, even playing the same fighter");
  assert.equal(game(table, [FIGHTERS[2], FIGHTERS[1]]).players[0].maxHp, 25, "another fighter on the seat plays printed");
  const fighters = second.cards.filter((card) => card.cardType === "Character");
  const sp = new SecondPrintingGame(second, { seed: 3, characters: [fighters[0], fighters[1]], table: upgraded([{ character: fighters[0].catalogId, effect: effectOf("conditioning") }]) });
  assert.equal(sp.players[0].maxHp, 26);
});

test("Fast-tracked registers the Belt-gated ability from the first turn, read from printed data", () => {
  const namespace = data.definition.progression.greenAbility.resolverNamespace;
  const resolver = data.cardEffectById.get(beltFighter.catalogId).effects.map((effect) => String(effect.resolver)).find((id) => id.startsWith(namespace));
  const plain = game({}, [beltFighter, FIGHTERS[1]]);
  const fast = game(upgraded([{ character: beltFighter.catalogId, effect: effectOf("fast-tracked") }]), [beltFighter, FIGHTERS[1]]);
  assert.equal(plain.characterAbilityUnlocked(plain.players[0], resolver), false, "White Belt: locked as printed");
  assert.equal(fast.characterAbilityUnlocked(fast.players[0], resolver), true);
  assert.equal(fast.characterAbilityUnlocked(fast.players[1], resolver), false, "the other seat is unchanged");
});

test("Second Wind heals 1 once per match at the start of a turn with half HP or less, as data", () => {
  const g = game(upgraded([{ character: plainFighter.catalogId, effect: effectOf("second-wind") }]), [plainFighter, FIGHTERS[1]]);
  const player = g.players[0];
  player.hp = 13;
  g.startTurn(player);
  assert.equal(player.hp, 13, "13 of 25 is more than half");
  player.hp = 12;
  g.startTurn(player);
  assert.equal(player.hp, 13);
  assert.ok(g.events.some((event) => event.type === "commendation" && event.player === 0 && event.action === "heal" && event.amount === 1));
  player.hp = 5;
  g.startTurn(player);
  assert.equal(player.hp, 5, "once per match");
});

test("a refined Market card is placed once in the opening row and refined only on the copy its seat buys", () => {
  const table = upgraded([], [{ catalogId: ATTACK.catalogId, stat: POWER, amount: 1 }]);
  const printed = Number(ATTACK.stats[POWER]);
  for (const seat of [0, 1]) {
    const g = game(table, [FIGHTERS[0], FIGHTERS[1]], 21);
    const card = g.market.find((candidate) => candidate.catalogId === ATTACK.catalogId);
    assert.ok(card, "placed in the opening row");
    const buyer = g.players[seat];
    buyer.focus = 99;
    assert.equal(g.buy(buyer, card), true);
    assert.equal(Number(card.stats[POWER]), seat === 0 ? printed + 1 : printed, seat === 0 ? "the owner's copy" : "the opponent buys the printed card");
    assert.equal(Boolean(card.refined), seat === 0);
  }
  assert.equal(Number(data.byId.get(ATTACK.catalogId).stats[POWER]), printed, "the catalog is never changed");
});

test("anything the upgrade rules do not offer is refused, never guessed", () => {
  const starter = data.byId.get(data.definition.starterDeck[0].catalogId);
  const bad = [
    upgraded([{ character: FIGHTERS[0].catalogId, effect: { kind: "maxHp", amount: 2 } }]),
    upgraded([{ character: FIGHTERS[0].catalogId, effect: { kind: "maxAtk", amount: 1 } }]),
    upgraded([{ character: FIGHTERS[0].catalogId, effect: { ...effectOf("second-wind"), amount: 2 } }]),
    upgraded([], [{ catalogId: ATTACK.catalogId, stat: POWER, amount: 2 }]),
    upgraded([], [{ catalogId: starter.catalogId, stat: POWER, amount: 1 }]),
    upgraded([], [{ catalogId: DEFENSE.catalogId, stat: POWER, amount: 1 }]),
    upgraded([], Array.from({ length: rules.cardRefinement.maxPerMatch + 1 }, (_, index) => ({ catalogId: `DDB-ATK-CORE-${String(index + 1).padStart(3, "0")}`, stat: POWER, amount: 1 }))),
    { seatUpgrades: [{ seat: 0, commendations: [] }, { seat: 0, commendations: [] }] },
  ];
  for (const table of bad) assert.throws(() => game(table), /seatUpgrades/, JSON.stringify(table));
});

test("the setup records the upgrades, so a replay rebuilds the same match", () => {
  const table = upgraded([{ character: FIGHTERS[3].catalogId, effect: effectOf("conditioning") }], [{ catalogId: DEFENSE.catalogId, stat: "Guard", amount: 1 }]);
  const first = game(table, [FIGHTERS[3], FIGHTERS[4]], 41);
  const result = first.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
  const again = new SecondPrintingGame(data, { seed: 41, characters: [FIGHTERS[3], FIGHTERS[4]], table: first.setup.table });
  const replay = again.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
  assert.equal(digest(replay.events), digest(result.events));
  assert.deepEqual(first.setup.table.seatUpgrades, table.seatUpgrades);
});

// ---------- Size: within the measured limit ----------

test("every shipped option is measured, and each measurement is within the size limit on both printings", () => {
  const limit = rules.sizeLimit.winRatePoints;
  const shipped = [...rules.fighterCommendation.options.map((option) => option.id), ...rules.cardRefinement.options.map((option) => option.id)];
  for (const id of shipped) {
    for (const printing of ["first", "second"]) {
      const measured = rules.measured.options[id]?.[printing];
      assert.ok(measured, `${id} is measured on the ${printing} printing`);
      assert.ok(measured.seeds >= 2000, `${id} on the ${printing} printing is measured on at least 2,000 seeds`);
      assert.ok(measured.change <= limit, `${id} on the ${printing} printing: +${measured.change} is over +${limit}`);
    }
  }
});

test("the most one match carries (the largest commendation and every refined card it allows) adds at most the limit over the commendation alone", () => {
  const limit = rules.sizeLimit.winRatePoints;
  const stack = rules.measured.stack;
  assert.equal(stack.refinements, rules.cardRefinement.maxPerMatch, "the stack is measured at the shipped cap");
  for (const printing of ["first", "second"]) {
    const alone = stack[printing].commendation;
    assert.ok(stack[printing].change - alone <= limit, `${printing} printing: the stack adds ${(stack[printing].change - alone).toFixed(1)} over the commendation alone`);
  }
});

test("the Loadout dialog says where a commendation's HP comes from", () => {
  const table = upgraded([{ character: FIGHTERS[0].catalogId, effect: effectOf("conditioning") }]).seatUpgrades;
  const loadout = commendationLoadout({ seatUpgrades: table }, 0, FIGHTERS[0].catalogId, 26);
  assert.deepEqual(loadout.hp.parts.map((part) => [part.label, part.value]), [["Fighter", 25], ["Field Commendation", 1]]);
  assert.equal(commendationLoadout({ seatUpgrades: table }, 1, FIGHTERS[0].catalogId, 25), null, "the other seat carries none");
  const wind = upgraded([{ character: plainFighter.catalogId, effect: effectOf("second-wind") }]).seatUpgrades;
  const second = commendationLoadout({ seatUpgrades: wind }, 0, plainFighter.catalogId, 25);
  assert.deepEqual([second.option.id, second.hp], ["second-wind", null], "an ability adds no HP line");
});

/** A small seeded paired probe (the scripts/probes/forge-upgrade-probe.mjs method), through the same table option the game deals. */
function pairedChange(printing, GameClass, makeUpgrade, seeds) {
  const fighters = printing.cards.filter((card) => card.cardType === "Character");
  const pool = printing.cards.filter((card) => printing.definition.economy.market.decks.includes(card.deck) && card.subtype === "Attack" && card.stats?.[POWER] !== undefined && [3, 4].includes(Number(card.fpCost)) && (card.rarity ?? "Common") === "Common");
  const play = (config) => { try { return new GameClass(printing, config).run({ policy: difficultyPolicy("certified"), maxSteps: 60000 }).winner; } catch { return null; } };
  let total = 0, count = 0;
  for (let seed = 1; seed <= seeds; seed += 1) {
    const characters = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];
    const seat = seed % 2;
    const upgrade = makeUpgrade(characters[seat], new Rng((seed ^ 0x7e51ab) >>> 0 || 1).shuffle([...pool])[0]);
    if (!upgrade) continue;
    const base = play({ seed, mode: "quick-duel", characters });
    const variant = play({ seed, mode: "quick-duel", characters, table: { seatUpgrades: [{ seat, ...upgrade }] } });
    if (base === null || variant === null) continue;
    total += (variant === seat ? 1 : 0) - (base === seat ? 1 : 0);
    count += 1;
  }
  return { change: (total / count) * 100, count };
}

test("seeded simulations: each shipped upgrade stays within the limit when the game deals it (40 seeds a printing)", () => {
  const limit = rules.sizeLimit.winRatePoints;
  // 40 seeds cannot measure a few points finely (the probe runs 2,000 to 6,000); they catch an upgrade dealt far
  // bigger than it was measured, e.g. a wrong amount or an ability that fires every turn.
  const allowance = 10;
  const upgrades = {
    conditioning: (fighter) => ({ commendations: [{ character: fighter.catalogId, effect: effectOf("conditioning") }] }),
    "second-wind": (fighter) => (hasBeltAbility(fighter.catalogId) ? null : { commendations: [{ character: fighter.catalogId, effect: effectOf("second-wind") }] }),
    power: (_fighter, card) => ({ refinements: [{ catalogId: card.catalogId, stat: POWER, amount: 1 }] }),
  };
  for (const [printingName, printing, GameClass] of [["second", second, SecondPrintingGame]]) {
    for (const [id, make] of Object.entries(upgrades)) {
      const { change, count } = pairedChange(printing, GameClass, make, 40);
      assert.ok(count >= 15, `${id}: enough seeds played`);
      assert.ok(change <= limit + allowance, `${id} on the ${printingName} printing measured ${change.toFixed(1)} points over 40 seeds`);
    }
  }
});

// ---------- The Workshop's wallet ----------

const careerAt = (merit) => ({ ...economy.newCareer({ profileId: "test", createdAt: "2026-12-11T00:00:00.000Z", rngSeed: 1 }), merit });
const meritFor = (level) => economy.levels.find((entry) => entry.level === level).meritTotal;

test("Stamps come from the Clearance Level track (level-ups and quarter milestones), derived from Merit", () => {
  const track = economy.levels;
  const atLevels = track.filter((entry) => entry.rewards.some((reward) => reward.kind === "gold-star")).map((entry) => entry.level);
  assert.deepEqual(stampLevels(), atLevels);
  assert.deepEqual(atLevels, [7, 12, 17, 22, 27, 30], "with the Forge at Level 7 and its slots (owner, Dec 11)");
  assert.equal(levelStamps(careerAt(0)).length, 0);
  const upTo = (level) => track.flatMap((entry) => [...entry.rewards.filter(() => entry.level <= level), ...Object.values(entry.quarters ?? {}).flat().filter(() => entry.level < level)]).filter((reward) => reward.kind === "gold-star").reduce((sum, reward) => sum + (reward.count ?? 1), 0);
  assert.equal(levelStamps(careerAt(meritFor(12))).reduce((sum, entry) => sum + entry.count, 0), upTo(12), "a player already past a level or a quarter has its Stamp");
  assert.equal(stampWallet(emptyWorkshop(), careerAt(meritFor(30))).balance, upTo(30));
});

test("a grant from a source pays once, and Story Mode's grants add to the level track's", () => {
  let workshop = grantStamps(emptyWorkshop(), "story:chapter-dan-3", 1, "2026-12-11T10:00:00.000Z").workshop;
  assert.equal(grantStamps(workshop, "story:chapter-dan-3", 1, null).error, "Already filed.");
  workshop = grantStamps(workshop, "story:arc-1", 2, null).workshop;
  const wallet = stampWallet(workshop, careerAt(meritFor(7)));
  assert.deepEqual([wallet.earned, wallet.balance], [4, 4]);
  assert.ok(wallet.receipts.some((receipt) => receipt.label === "Clearance Level 7" && receipt.change === 1));
});

test("each fighter can take Conditioning and exactly one of Fast-tracked or Second Wind, from its printed data", () => {
  const counts = { belt: 0, plain: 0 };
  for (const fighter of FIGHTERS) {
    const ids = commendationOptions(fighter.catalogId).map((option) => option.id);
    assert.equal(ids.length, 2, fighter.name);
    assert.equal(ids[0], "conditioning");
    assert.equal(ids[1], hasBeltAbility(fighter.catalogId) ? "fast-tracked" : "second-wind");
    counts[hasBeltAbility(fighter.catalogId) ? "belt" : "plain"] += 1;
  }
  // The 41 base fighters split 21 / 20; a fighter dropped in content/additions/fighters/ adds to one side.
  assert.ok(counts.belt >= 21 && counts.plain >= 20 && counts.belt + counts.plain === FIGHTERS.length, JSON.stringify(counts));
});

test("a commendation costs one Stamp to open, changes for free, and can be returned only in the same visit", () => {
  const state = careerAt(meritFor(8));
  const fighter = plainFighter.catalogId;
  let workshop = emptyWorkshop();
  const opened = openCommendation(workshop, stampWallet(workshop, state), fighter, "second-wind", "2026-12-11T10:00:00.000Z", "visit-a");
  assert.equal(opened.error, null);
  workshop = opened.workshop;
  assert.equal(stampWallet(workshop, state).balance, 0);
  assert.match(openCommendation(workshop, stampWallet(workshop, state), FIGHTERS[5].catalogId, "conditioning", "x", "visit-a").error, /no Gold Star/);
  assert.equal(chooseCommendation(workshop, fighter, "fast-tracked").error, "That option is not open to this fighter.");
  workshop = chooseCommendation(workshop, fighter, "conditioning").workshop;
  assert.equal(workshop.commendations[fighter], "conditioning");
  assert.equal(stampWallet(workshop, state).balance, 0, "changing is free");
  assert.ok(returnSpend(workshop, "commendation", fighter, "visit-b").error, "another visit cannot return it");
  const back = returnSpend(workshop, "commendation", fighter, "visit-a").workshop;
  assert.equal(stampWallet(back, state).balance, 1);
  assert.equal(back.commendations[fighter], undefined);
  const stored = cleanWorkshop(JSON.parse(JSON.stringify(forStorage(workshop))));
  assert.ok(returnSpend(stored, "commendation", fighter, "visit-a").error, "after a reload the spend is permanent");
});

test("refinement: owned Second Printing Market Attacks and Defenses only, once per card; starter cards are never offered", () => {
  const ATTACK = SP_ATTACK, DEFENSE = SP_DEFENSE;
  const offered = new Set(refinableCards().map((entry) => entry.card.catalogId));
  for (const entry of data.definition.starterDeck) assert.equal(offered.has(entry.catalogId), false, entry.catalogId);
  assert.ok(offered.has(ATTACK.catalogId) && offered.has(DEFENSE.catalogId));
  const asked = [];
  refineCard(emptyWorkshop(), stampWallet(emptyWorkshop(), careerAt(meritFor(12))), ATTACK.catalogId, (key) => { asked.push(key); return false; }, "x", "v");
  assert.deepEqual(asked, [`SP:${ATTACK.catalogId}`], "ownership is checked by the Second Printing collection key");
  const state = careerAt(meritFor(12));
  let workshop = emptyWorkshop();
  const earned = stampWallet(workshop, state).balance;
  assert.match(refineCard(workshop, stampWallet(workshop, state), ATTACK.catalogId, () => false, "x", "v").error, /Collect this card/);
  workshop = refineCard(workshop, stampWallet(workshop, state), ATTACK.catalogId, () => true, "x", "v").workshop;
  assert.equal(refineCard(workshop, stampWallet(workshop, state), ATTACK.catalogId, () => true, "x", "v").error, "This card is already refined.");
  assert.equal(stampWallet(workshop, state).balance, earned - 1);
  workshop = refineCard(workshop, stampWallet(workshop, state), DEFENSE.catalogId, () => true, "y", "v").workshop;
  assert.deepEqual(workshop.refinements.map((entry) => entry.catalogId), [ATTACK.catalogId, DEFENSE.catalogId]);
  const picked = carryFirst(workshop, DEFENSE.catalogId).workshop;
  assert.deepEqual(picked.refinements.map((entry) => entry.catalogId), [DEFENSE.catalogId, ATTACK.catalogId], "the player picks which refined card a match carries");
  assert.equal(stampWallet(picked, state).balance, earned - 2, "picking is free");
  assert.deepEqual(playerSeatUpgrades({ commendations: {}, refinements: picked.refinements, upgradesOn: true }, { printing: SP_PACK })[0].refinements.map((entry) => entry.catalogId), [DEFENSE.catalogId]);
});

test("a stored upgrade without the Stamp spent on it is dropped, never granted", () => {
  const unpaid = cleanWorkshop({ commendations: { [FIGHTERS[0].catalogId]: "conditioning" }, refinements: [{ catalogId: ATTACK.catalogId, option: "power", at: "x" }] });
  assert.deepEqual([unpaid.commendations, unpaid.refinements], [{}, []]);
  const paid = cleanWorkshop({ commendations: { [FIGHTERS[0].catalogId]: "conditioning" }, spends: [{ kind: "commendation", target: FIGHTERS[0].catalogId, option: "conditioning", at: "x" }] });
  assert.equal(paid.commendations[FIGHTERS[0].catalogId], "conditioning");
});

test("spends past the Stamps a career earned pay for nothing: those upgrades sit out of matches until Stamps cover them", () => {
  const spend = (fighter, at) => ({ kind: "commendation", target: fighter.catalogId, option: "conditioning", at });
  const record = cleanWorkshop({
    spends: [spend(FIGHTERS[0], "2026-12-01T00:00:00.000Z"), spend(FIGHTERS[1], "2026-12-02T00:00:00.000Z"), spend(FIGHTERS[2], "2026-12-03T00:00:00.000Z")],
    commendations: Object.fromEntries(FIGHTERS.slice(0, 3).map((fighter) => [fighter.catalogId, "conditioning"])),
  });
  const atEight = careerAt(meritFor(7));
  assert.deepEqual(Object.keys(paidUpgrades(record, atEight).commendations), [FIGHTERS[0].catalogId], "one Stamp earned pays for the oldest spend only");
  assert.deepEqual([stampWallet(record, atEight).unpaid, stampWallet(record, atEight).balance], [2, 0]);
  assert.equal(Object.keys(paidUpgrades(record, careerAt(meritFor(12))).commendations).length, 3, "every spend plays once the Stamps cover it");
  assert.equal(stampWallet(record, careerAt(meritFor(12))).unpaid, 0);
});

test("a spend on an upgrade the rules retired is refunded on read", () => {
  const workshop = cleanWorkshop({ spends: [{ kind: "refinement", target: "DDB-NOT-A-CARD-001", option: "power", at: "2026-12-11T10:00:00.000Z" }] });
  const wallet = stampWallet(workshop, careerAt(meritFor(8)));
  assert.deepEqual([wallet.spent, wallet.refunded, wallet.balance], [0, 1, 1]);
  assert.ok(wallet.receipts.some((receipt) => receipt.label.includes("retired, refunded")));
});

// ---------- Fairness ----------

const profile = {
  commendations: { [FIGHTERS[0].catalogId]: "conditioning" },
  refinements: [{ catalogId: SP_ATTACK.catalogId, option: "power", at: "x" }, { catalogId: SP_DEFENSE.catalogId, option: "guard", at: "x" }],
  upgradesOn: true,
};

test("upgrades play only in the Forge Five's activities: every activity and every event kind is walked", () => {
  const activities = new Set([...Object.keys(read("../../content/edition-policy.json").activities), ...FORGE_FIVE_POLICY.activities, ...FORGE_FIVE_POLICY.excluded, ...Object.keys(MATCH_EVENTS)]);
  const shared = ["daily", "incident", "weekly", "case", "kata", "exam", "orientation", "friend", "forge", "story-mode"];
  for (const activity of activities) {
    const table = withUpgrades(activity, { tempo: true }, profile);
    const plays = FORGE_FIVE_POLICY.activities.includes(activity) && !FORGE_FIVE_POLICY.excluded.includes(activity);
    assert.equal(Boolean(table.seatUpgrades), plays, activity);
    if (shared.includes(activity)) assert.equal(table.seatUpgrades, undefined, `${activity} is shared or competitive`);
    if (table.seatUpgrades) assert.deepEqual(table.seatUpgrades.map((entry) => entry.seat), [0], "only the player's seat");
  }
  for (const kind of Object.keys(MATCH_EVENTS)) assert.equal(withUpgradesOnMat({}, { event: { kind } }, profile).seatUpgrades, undefined, `event ${kind} on the mat`);
  assert.equal(withUpgradesOnMat({}, "resume", profile).seatUpgrades, undefined, "a resumed match keeps its own table");
  assert.ok(withUpgradesOnMat({}, { mode: "quick-duel" }, profile).seatUpgrades, "the player's own match on the mat");
  assert.equal(upgradesSitOut("play", { ...profile, upgradesOn: false }), "off", "the My upgrades switch");
  assert.equal(withUpgrades("play", {}, { ...profile, upgradesOn: false }).seatUpgrades, undefined);
});

test("refined cards share the five Forge slots with the Forge Five, at most one a match; a table of another printing carries commendations only", () => {
  assert.equal(rules.cardRefinement.maxPerMatch, 1, "the measured stack (Conditioning and two placed refinements) was over the limit");
  assert.equal(refinementRoom({}), 1);
  assert.equal(refinementRoom({ customCards: [1, 2, 3, 4], customCardPlacement: "market" }), 1);
  assert.equal(refinementRoom({ customCards: [1, 2, 3, 4, 5], customCardPlacement: "market" }), 0);
  assert.equal(refinementRoom({ customCards: [1, 2, 3, 4, 5], customCardPlacement: "deck" }), 1, "the test bench's deck cards are not in the Market");
  assert.equal(playerSeatUpgrades(profile, { printing: SP_PACK, customCards: [1, 2, 3, 4], customCardPlacement: "market" })[0].refinements.length, 1);
  const first = playerSeatUpgrades(profile, {});
  assert.deepEqual([first[0].commendations.length, first[0].refinements.length], [1, 0], "a First Printing table (archive replays only) never takes a Second Printing refinement");
  const table = withUpgrades("play", { printing: SP_PACK }, profile);
  const { printing: _pack, ...engineTable } = table; // the host reads `printing` to pick the engine, which never sees it
  assert.doesNotThrow(() => spGame(engineTable), "what the host sends, the engine accepts");
  assert.equal(carriedUpgrades(table, 0, FIGHTERS[0].catalogId).commendation.id, "conditioning");
  assert.deepEqual(carriedUpgrades(table, 0, FIGHTERS[0].catalogId).refined, [SP_ATTACK.catalogId], "the first refined card, as many as the Market has room for");
  assert.equal(UPGRADE_RULES.material.id, "gold-star");
});
