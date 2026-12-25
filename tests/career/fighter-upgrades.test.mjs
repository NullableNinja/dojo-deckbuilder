// What Gold Stars buy (docs/design/gold-stars-fighter-track.md, docs/card-forge-v5-plan.md part B): the engine plays a
// fighter's Personnel Track perks and refined cards as table data (engine/seat-upgrades.mjs) and refuses anything
// content/fighter-upgrades.json does not offer; a table without them deals exactly as before; seeded simulations keep
// each perk and the whole track within their size limits; and the Workshop's wallet, the track's filing rules and the
// fairness rule (app/forge/workshop.ts, app/forge/workshop-table.ts) behave in every activity.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { Rng } from "../../engine/rng.mjs";
import { runPerkAbility } from "../../engine/seat-upgrades.mjs";
import { availableFor, carryFirst, chooseSpecialty, completesRank, nextRankAt, rankAt, rankOf, cleanWorkshop, emptyWorkshop, fileTrackLevel, forStorage, grantStamps, levelStamps, nextTrackLevel, paidUpgrades, refinableCards, refineCard, returnable, returnSpend, specialtyOf, stampLevels, stampWallet, trackCosmetics, trackLevel, trackLevels, trackPerks, UPGRADE_RULES } from "../../app/forge/workshop.ts";
import { carriedUpgrades, playerSeatUpgrades, refinementRoom, trackLoadout, upgradesSitOut, withUpgrades, withUpgradesOnMat } from "../../app/forge/workshop-table.ts";
import { FORGE_FIVE_POLICY } from "../../app/forge/forge-five.ts";
import { fileStoryStars } from "../../app/forge/story-stars.ts";
import { MATCH_EVENTS } from "../../app/result/match-events.ts";
import { economy } from "../../app/career/career.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const base = await loadGameData();
const second = createSecondPrintingData(base, { cards: read("../../content/editions/second-printing/cards.json").cards, programs: read("../../content/editions/second-printing/effects.json").programs, statuses: read("../../content/editions/second-printing/statuses.json") });
// The engine plays the Second Printing (the First Printing is retired, cut-over M12).
const data = second;
const rules = data.upgrades;
const FIGHTERS = data.cards.filter((card) => card.cardType === "Character");
const LEVELS = [...rules.fighterTrack.levels].sort((left, right) => left.level - right.level);
const levelOf = (id) => LEVELS.find((level) => level.id === id);
/** A perk by its level's id, or by a Specialty pick's id. */
const perkOf = (id) => levelOf(id)?.effect ?? LEVELS.flatMap((level) => level.choices ?? []).find((choice) => choice.id === id).effect;
const POWER = "Attack Power";
const marketCard = (printing, subtype, stat) => printing.cards.find((card) => printing.definition.economy.market.decks.includes(card.deck) && card.subtype === subtype && card.stats?.[stat] !== undefined && (card.rarity ?? "Common") === "Common");
const ATTACK = marketCard(data, "Attack", POWER);
const DEFENSE = marketCard(data, "Defense", "Guard");
// The Workshop refines Second Printing cards (docs/gold-stars-sp.md); a Second Printing table is `printing: SP_PACK`.
const SP_ATTACK = marketCard(second, "Attack", POWER);
const SP_DEFENSE = marketCard(second, "Defense", "Guard");
const SP_PACK = "combat-v3";
const spGame = (table, seed = 7) => { const fighters = second.cards.filter((card) => card.cardType === "Character"); return new SecondPrintingGame(second, { seed, characters: [fighters[0], fighters[1]], table }); };
/** A table whose seat carries these perks for `fighter` and these refinements. */
const upgraded = (fighter, perks = [], refinements = [], seat = 0) => ({ seatUpgrades: [{ seat, track: fighter && perks.length ? [{ character: fighter.catalogId, effects: perks }] : [], refinements }] });
const game = (table, characters = [FIGHTERS[0], FIGHTERS[1]], seed = 7) => new SecondPrintingGame(data, { seed, characters, table });
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
const perkStatuses = (player, action) => player.statuses.filter((status) => status.sourceId === "perk" && status.action === action);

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
  // first-29 b27ae8bf90bec930) went with the printing (cut-over M12). second-29 moved when the Stapled status's applied
  // event began to name its zone (mat-lock reasons, SN-104): the same 268 events and winner, and without the zone field
  // the digest is the old ccf37affd8027baf, so play did not change. second-11 moved when the attack event's breakdown
  // began to add up to its totals (rules audit #1): the same 145 events and winner, and with the breakdowns stripped the
  // digest is the same as before (ef57cd620fd223c8 then), so play did not change.
  const golden = { "second-11": "49aab82fb51abad8", "second-29": "fe40656eaea17ce0" };
  for (const seed of [11, 29]) {
    const fighters = second.cards.filter((card) => card.cardType === "Character");
    const sp = new SecondPrintingGame(second, { seed, characters: [fighters[seed % 41], fighters[(seed * 7 + 3) % 41]], table: { balancedMarket: true } });
    const spRun = sp.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
    assert.equal(digest({ setup: sp.setup, events: spRun.events, winner: spRun.winner }), golden[`second-${seed}`]);
    assert.equal(sp.setup.table.seatUpgrades, undefined, "nothing recorded when no seat carries an upgrade");
  }
});

test("the perk vocabulary: a heal at half HP fires once a match, and anything unnamed does nothing", () => {
  const usage = {};
  const player = { hp: 12, maxHp: 25, statuses: [], nextAttackPower: 0 };
  const heal = { kind: "ability", trigger: "startOfTurn", condition: "hpAtOrBelowHalfMax", action: "heal", amount: 1, limit: { per: "game", count: 1 } };
  assert.deepEqual(runPerkAbility(heal, "startOfTurn", player, usage), { action: "heal", amount: 1 });
  assert.equal(player.hp, 13);
  player.hp = 5;
  assert.equal(runPerkAbility(heal, "startOfTurn", player, usage), null, "once a match");
  assert.equal(runPerkAbility({ ...heal, condition: "whenever" }, "startOfTurn", player, {}), null, "an unknown condition does nothing");
  assert.equal(runPerkAbility({ ...heal, action: "explode" }, "startOfTurn", player, {}), null, "an unknown action does nothing");
  assert.equal(runPerkAbility(heal, "promotion", player, {}), null, "another moment does nothing");
});

test("a refined Market card is placed once in the opening row and refined only on the copy its seat buys", () => {
  const table = upgraded(null, [], [{ catalogId: ATTACK.catalogId, stat: POWER, amount: 1 }]);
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
    upgraded(FIGHTERS[0], [{ kind: "maxHp", amount: 3 }]),
    upgraded(FIGHTERS[0], [{ kind: "maxAtk", amount: 1 }]),
    upgraded(FIGHTERS[0], [{ ...perkOf("promotion"), amount: 9 }]),
    upgraded(FIGHTERS[0], [{ ...perkOf("promotion"), limit: { per: "game", count: 9 } }]),
    upgraded(null, [], [{ catalogId: ATTACK.catalogId, stat: POWER, amount: 2 }]),
    upgraded(null, [], [{ catalogId: starter.catalogId, stat: POWER, amount: 1 }]),
    upgraded(null, [], [{ catalogId: DEFENSE.catalogId, stat: POWER, amount: 1 }]),
    upgraded(null, [], Array.from({ length: rules.cardRefinement.maxPerMatch + 1 }, (_, index) => ({ catalogId: `DDB-ATK-CORE-${String(index + 1).padStart(3, "0")}`, stat: POWER, amount: 1 }))),
    { seatUpgrades: [{ seat: 0, track: [] }, { seat: 0, track: [] }] },
    { seatUpgrades: [{ seat: 0, track: [{ character: FIGHTERS[0].catalogId, effects: [perkOf("conditioning")] }, { character: FIGHTERS[0].catalogId, effects: [perkOf("conditioning")] }] }] },
  ];
  for (const table of bad) assert.throws(() => game(table), /seatUpgrades/, JSON.stringify(table));
});

test("a track can only carry what its levels print, each level once: no repeated perk, one Specialty and one Cross-Training pick", () => {
  const conditioning = perkOf("conditioning");
  assert.equal(game(upgraded(FIGHTERS[0], [conditioning, perkOf("deep-conditioning")])).players[0].maxHp, 25 + conditioning.amount + perkOf("deep-conditioning").amount, "the two Conditioning levels, each once");
  // A retired dose stands only in its own level's place (#353's two +5 HP); today's Conditioning never repeats.
  const impossible = [
    Array.from({ length: 16 }, () => conditioning),
    [conditioning, conditioning],
    Array.from({ length: 16 }, () => perkOf("speed-training")),
    [perkOf("attack-training"), perkOf("defense-training"), perkOf("speed-training")],
    [perkOf("promotion"), perkOf("promotion")],
  ];
  for (const perks of impossible) assert.throws(() => game(upgraded(FIGHTERS[0], perks)), /seatUpgrades/, JSON.stringify(perks.map((perk) => perk.kind)));
  assert.doesNotThrow(() => game(upgraded(FIGHTERS[0], trackPerks(LEVELS.length, "Speed"))), "the whole track is legal");
});

test("the setup records the upgrades, so a replay rebuilds the same match", () => {
  const table = upgraded(FIGHTERS[3], trackPerks(LEVELS.length, "Attack"), [{ catalogId: DEFENSE.catalogId, stat: "Guard", amount: 1 }]);
  const first = game(table, [FIGHTERS[3], FIGHTERS[4]], 41);
  const result = first.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
  const again = new SecondPrintingGame(data, { seed: 41, characters: [FIGHTERS[3], FIGHTERS[4]], table: first.setup.table });
  const replay = again.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
  assert.equal(digest(replay.events), digest(result.events));
  assert.deepEqual(first.setup.table.seatUpgrades, table.seatUpgrades);
});

// ---------- Size: as measured (scripts/probes/fighter-track-levels.mjs) ----------

/**
 * Walk measured rows level by level from `previous` points: each playing level is felt, each look plays the same, the
 * rounds stay in range, and the top stays at the target.
 */
function assertFelt(measured, levels, previous, which, topWinRate = rules.sizeLimit.trackTargetWinRate) {
  const size = rules.sizeLimit;
  for (const level of levels) {
    const row = measured[level.level];
    assert.ok(row && row.seeds >= 600, `level ${level.level} (${which}) is measured on at least 600 seeds, each pairing both ways`);
    // A level that only shows the player something (Read the Room) is felt at the table, not in a bot-versus-bot win rate.
    if ((level.effect || level.choices) && !level.informationOnly) assert.ok(row.change - previous >= size.perPlayingLevelMinPoints, `level ${level.level} (${level.id}, ${which}) adds ${(row.change - previous).toFixed(1)} points: not felt`);
    else assert.equal(row.change, previous, `level ${level.level} is a look and plays no differently`);
    assert.ok(row.rounds >= size.matchRounds[0] && row.rounds <= size.matchRounds[1], `level ${level.level} (${which}): ${row.rounds} rounds`);
    previous = row.change;
  }
  const top = measured[LEVELS.length].winRate;
  assert.ok(top <= topWinRate && top <= size.trackCeilingWinRate, `the top (${which}) wins ${top}`);
}

test("the track is measured level by level on two seed ranges: every playing level is felt, level 5 lands near 75%, the top stays at the target", () => {
  const size = rules.sizeLimit;
  const ranges = Object.entries(rules.measured.levels);
  assert.ok(ranges.length >= 2, "at least two seed ranges, so one lucky range cannot pass the track");
  // Cross-Training's other choice, a second stat, is measured from its level up on the same seeds (GS-26).
  const cross = LEVELS.filter((level) => level.choices?.length)[1];
  for (const [range, measured] of ranges) {
    assertFelt(measured, LEVELS, 0, `${range}, Cross-Training as max HP`);
    // The second-stat top may reach 86% (sizeLimit.crossTrainingStatTopWinRate, GS-33): every version of that pick at or
    // under 85% on both ranges is not felt at level 7, and 0.1 to 0.8 points over sit inside the probe's noise.
    assertFelt(rules.measured.crossTraining[range], LEVELS.filter((level) => level.level >= cross.level), measured[cross.level - 1].change, `${range}, Cross-Training as a second stat`, size.crossTrainingStatTopWinRate);
    const atFive = measured[5].winRate;
    assert.ok(atFive >= size.levelFiveWinRate[0] && atFive <= size.levelFiveWinRate[1], `level 5 wins ${atFive} (${range})`);
  }
  for (const id of rules.cardRefinement.options.map((option) => option.id)) {
    const refinement = rules.measured.options[id]?.second;
    assert.ok(refinement && refinement.seeds >= 1500 && refinement.change <= size.refinementWinRatePoints, `${id} is measured within its limit`);
  }
});

test("every level plays, looks or both, and every look is named", () => {
  for (const level of LEVELS) {
    const plays = Boolean(level.effect || level.choices);
    assert.ok(plays || level.cosmetic, `${level.id} does something`);
    if (level.cosmetic) assert.ok(level.cosmetic.slot && level.cosmetic.id, `${level.id}'s look is named`);
    assert.ok(level.price >= 1 && Number.isInteger(level.price), `${level.id} has a whole price`);
  }
  assert.deepEqual(LEVELS.map((level) => level.level), LEVELS.map((_, index) => index + 1), "levels run 1, 2, 3 ... in order");
});

test("the Loadout dialog names each perk and says where the HP comes from", () => {
  const table = upgraded(FIGHTERS[0], trackPerks(6, "Defense")).seatUpgrades;
  const loadout = trackLoadout({ seatUpgrades: table }, 0, FIGHTERS[0].catalogId, 25 + perkOf("conditioning").amount);
  assert.deepEqual(loadout.hp.parts.map((part) => [part.label, part.detail ?? null, part.value]), [["Fighter", null, 25], ["Personnel Track", "Conditioning", perkOf("conditioning").amount]]);
  assert.deepEqual(loadout.perks.map((perk) => perk.label), ["Conditioning", "Specialty: Defense Training", "Signature Move", "Second Wind", "Mastery", "Field Prep"]);
  assert.equal(trackLoadout({ seatUpgrades: table }, 1, FIGHTERS[0].catalogId, 25), null, "the other seat carries none");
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

test("seeded simulations: a level-5 fighter and a refinement play about as measured when the game deals them (40 seeds)", () => {
  // 40 seeds cannot measure a few points finely (the probes run 600 to 6,000); they catch an upgrade dealt far bigger
  // or smaller than it was measured, e.g. a wrong amount or an ability that fires every turn.
  const allowance = 25;
  const levelFive = Object.values(rules.measured.levels)[0][5].change;
  const track = pairedChange(second, SecondPrintingGame, (fighter) => ({ track: [{ character: fighter.catalogId, effects: trackPerks(5, "Attack") }], refinements: [] }), 40);
  assert.ok(track.count >= 15 && Math.abs(track.change - levelFive) <= allowance, `level 5 measured ${track.change.toFixed(1)} points over 40 seeds (recorded ${levelFive})`);
  const power = pairedChange(second, SecondPrintingGame, (_fighter, card) => ({ track: [], refinements: [{ catalogId: card.catalogId, stat: POWER, amount: 1 }] }), 40);
  assert.ok(power.count >= 15 && power.change <= rules.sizeLimit.refinementWinRatePoints + 10, `a refinement measured ${power.change.toFixed(1)} points over 40 seeds`);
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

test("Story Mode's Gold Stars are earmarked for the fighter whose case paid them: that fighter's track only", () => {
  const state = careerAt(0);
  const [mine, other] = [FIGHTERS[0].catalogId, FIGHTERS[1].catalogId];
  let workshop = grantStamps(emptyWorkshop(), "story:saga:chapter:test-1", 3, "2026-12-18T10:00:00.000Z", mine).workshop;
  assert.equal(grantStamps(workshop, "story:saga:chapter:test-1", 3, null, mine).error, "Already filed.", "a grant is filed once");
  const wallet = stampWallet(workshop, state);
  assert.deepEqual([wallet.earned, wallet.balance, wallet.earmarked[mine]], [3, 0, 3], "earned, but not spendable on just anything");
  assert.equal(availableFor(wallet, mine), 3);
  assert.equal(availableFor(wallet, other), 0);
  const seals = new Set(["bronze", "silver", "gold"]);
  assert.match(fileTrackLevel(workshop, wallet, other, { seals, at: "x", visit: "v" }).error, /costs/, "another fighter cannot spend them");
  assert.match(refineCard(workshop, wallet, SP_ATTACK.catalogId, () => true, "x", "v").error, /no Gold Star/, "nor can a card refinement");
  for (const stat of [null, "Speed"]) workshop = fileTrackLevel(workshop, stampWallet(workshop, state), mine, { seals, stat, at: "x", visit: "v" }).workshop;
  assert.equal(trackLevel(workshop, mine), 2);
  assert.deepEqual(paidUpgrades(workshop, state).tracks[mine], { level: 2, specialty: "Speed", crossTraining: "Health" }, "levels paid by earmarked stars play");
  assert.equal(stampWallet(workshop, state).earmarked[mine], 1);
  assert.ok(stampWallet(workshop, state).receipts.some((receipt) => receipt.label.startsWith("Story Mode") && receipt.label.includes(FIGHTERS[0].name)));
  const kept = cleanWorkshop(JSON.parse(JSON.stringify(forStorage(workshop))));
  assert.equal(stampWallet(kept, state).earmarked[mine], 1, "the earmark survives a save");
});

test("a Story result's Gold Stars are filed in the Workshop once per grant, earmarked for the fighter they are for", () => {
  const map = new Map();
  const store = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  const fighter = FIGHTERS[3].catalogId;
  const grants = [
    { key: "saga:chapter:test-case", rewards: [{ kind: "forgeMaterial", id: "gold-star", amount: 8, for: fighter }, { kind: "foil-sheet", amount: 1 }] },
    { key: "saga:arc:test-arc", rewards: [{ kind: "forgeMaterial", id: "gold-star", amount: 6, for: fighter }] },
    { key: "saga:chapter:anyone", rewards: [{ kind: "forgeMaterial", id: "gold-star", amount: 1 }] },
    { key: "saga:chapter:no-stars", rewards: [{ kind: "foil-sheet", amount: 2 }] },
  ];
  assert.equal(fileStoryStars(grants, "2026-12-18T10:00:00.000Z", store), 15);
  assert.equal(fileStoryStars(grants, "2026-12-18T11:00:00.000Z", store), 0, "each grant key once");
  const workshop = cleanWorkshop(JSON.parse(map.get("paper-fu:paper-fu-forge-workshop-v1")));
  const wallet = stampWallet(workshop, careerAt(0));
  assert.deepEqual([wallet.earned, wallet.balance, wallet.earmarked[fighter]], [15, 1, 14], "14 for the case's fighter, 1 for anything");
});

test("ranks: every level belongs to a rank, ranks run two levels each, and each rank asks for at most one seal", () => {
  const ranks = rules.fighterTrack.ranks;
  assert.deepEqual(ranks.map((rank) => rank.title), ["Temp", "Associate", "Specialist", "Manager", "Partner"]);
  for (const rank of ranks) {
    const levels = LEVELS.filter((level) => level.rank === rank.id);
    assert.equal(levels.length, 2, `${rank.id} has two levels`);
    assert.ok(new Set(levels.map((level) => level.needs).filter(Boolean)).size <= 1, `${rank.id} asks for one seal at most`);
  }
  assert.ok(LEVELS.every((level) => ranks.some((rank) => rank.id === level.rank)), "every level names a rank");
  assert.equal(levelOf("signature-finisher").needs, "silver", "level 8 gates on Silver (fighter ranks study, Option B)");
});

test("a fighter's rank is the last rank whose levels are all filed; New Hire before that", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 7, 8, 10].map((level) => rankAt(level).title), ["New Hire", "New Hire", "Temp", "Temp", "Associate", "Specialist", "Manager", "Partner"]);
  assert.equal(nextRankAt(0).title, "Temp");
  assert.equal(nextRankAt(8).title, "Partner");
  assert.equal(nextRankAt(10), null, "Partner is the top");
  assert.ok(completesRank(2) && completesRank(10) && !completesRank(3), "filing a rank's last level is a rank-up");
  const state = careerAt(meritFor(30));
  const fighter = FIGHTERS[6].catalogId;
  let workshop = emptyWorkshop();
  const seals = new Set(["bronze", "silver"]);
  for (let index = 0; index < 8; index += 1) {
    const result = fileTrackLevel(workshop, stampWallet(workshop, state), fighter, { seals, stat: index === 1 ? "Defense" : null, at: "x", visit: "v" });
    assert.equal(result.error, null, `level ${index + 1} files with Bronze and Silver alone`);
    workshop = result.workshop;
  }
  assert.equal(rankOf(workshop, fighter).title, "Manager", "Manager needs no Gold Seal");
  assert.match(fileTrackLevel(workshop, stampWallet(workshop, state), fighter, { seals, at: "x", visit: "v" }).error, /Gold Seal/, "Partner does");
});

test("the track files in order, costs each level's price, and asks for the seal a level names", () => {
  const state = careerAt(meritFor(30));
  const fighter = FIGHTERS[2].catalogId;
  const visit = "visit-a";
  const all = new Set(["bronze", "silver", "gold"]);
  let workshop = emptyWorkshop();
  const file = (seals = all, stat = null) => fileTrackLevel(workshop, stampWallet(workshop, state), fighter, { seals, stat, at: "2026-12-18T10:00:00.000Z", visit });
  workshop = file().workshop;
  assert.equal(trackLevel(workshop, fighter), 1);
  workshop = file(all, "Defense").workshop;
  assert.deepEqual([trackLevel(workshop, fighter), specialtyOf(workshop, fighter)], [2, "Defense"]);
  const needs = nextTrackLevel(workshop, fighter).needs;
  assert.ok(needs, "level 3 asks for a seal");
  assert.match(file(new Set()).error, /Seal first/);
  workshop = file().workshop;
  assert.equal(trackLevel(workshop, fighter), 3);
  const spent = LEVELS.slice(0, 3).reduce((sum, level) => sum + level.price, 0);
  assert.equal(stampWallet(workshop, state).spent, spent);
  assert.equal(stampWallet(workshop, careerAt(meritFor(30))).balance, stampWallet(emptyWorkshop(), state).balance - spent);
  workshop = chooseSpecialty(workshop, fighter, "Speed").workshop;
  assert.equal(stampWallet(workshop, state).spent, spent, "changing the Specialty is free");
  assert.equal(chooseSpecialty(emptyWorkshop(), fighter, "Speed").error, "File this fighter's Specialty first.");
  assert.equal(chooseSpecialty(workshop, fighter, "Luck").error, "That pick is not on offer.");
  const broke = fileTrackLevel(workshop, { ...stampWallet(workshop, state), balance: 0 }, fighter, { seals: all, at: "x", visit });
  assert.match(broke.error, /costs/);
});

test("the top level can be returned in the same visit, Gold Stars back; after a reload it is permanent", () => {
  const state = careerAt(meritFor(30));
  const fighter = FIGHTERS[4].catalogId;
  const seals = new Set(["bronze"]);
  let workshop = emptyWorkshop();
  for (const stat of [null, "Attack"]) workshop = fileTrackLevel(workshop, stampWallet(workshop, state), fighter, { seals, stat, at: "x", visit: "visit-a" }).workshop;
  assert.equal(returnable(workshop, "track", fighter, "visit-b"), false, "another visit cannot return it");
  const back = returnSpend(workshop, "track", fighter, "visit-a").workshop;
  assert.deepEqual([trackLevel(back, fighter), back.specialties[fighter]], [1, undefined], "returning the Specialty level drops the pick");
  assert.equal(stampWallet(back, state).spent, LEVELS[0].price);
  const stored = cleanWorkshop(JSON.parse(JSON.stringify(forStorage(workshop))));
  assert.equal(returnable(stored, "track", fighter, "visit-a"), false, "after a reload the spend is permanent");
});

test("a fighter's perks follow its level and Specialty; looks never play", () => {
  assert.deepEqual(trackPerks(0, "Attack"), []);
  assert.deepEqual(trackPerks(1, "Attack"), [perkOf("conditioning")]);
  assert.deepEqual(trackPerks(2, "Speed"), [perkOf("conditioning"), perkOf("speed-training")]);
  const top = trackPerks(LEVELS.length, "Attack");
  const plays = LEVELS.filter((level) => level.effect || level.choices).length;
  const upgraded = LEVELS.filter((level) => level.upgrades).length;
  assert.equal(top.length, plays - upgraded, "one perk per level that plays, less the ones a later level upgrades");
  const has = (id) => top.some((perk) => JSON.stringify(perk) === JSON.stringify(perkOf(id)));
  assert.ok(has("signature-finisher") && !has("promotion"), "the Signature Finisher replaces the Signature Move");
  assert.deepEqual(trackCosmetics(LEVELS.length).map((look) => look.level), LEVELS.filter((level) => level.cosmetic).map((level) => level.level));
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
  assert.deepEqual(playerSeatUpgrades({ tracks: {}, refinements: picked.refinements, upgradesOn: true }, { printing: SP_PACK })[0].refinements.map((entry) => entry.catalogId), [DEFENSE.catalogId]);
});

test("a stored Specialty without the track spent on it is dropped, never granted", () => {
  const fighter = FIGHTERS[0].catalogId;
  const unpaid = cleanWorkshop({ specialties: { [fighter]: "Speed" }, refinements: [{ catalogId: ATTACK.catalogId, option: "power", at: "x" }] });
  assert.deepEqual([unpaid.specialties, unpaid.refinements], [{}, []]);
  const filed = (...levels) => levels.map((option) => ({ kind: "track", target: fighter, option, at: "x" }));
  assert.deepEqual(cleanWorkshop({ specialties: { [fighter]: "Speed" }, spends: filed("conditioning") }).specialties, {}, "a track short of the Specialty's level holds no pick");
  const paid = cleanWorkshop({ specialties: { [fighter]: "Speed" }, spends: filed("conditioning", "specialty") });
  assert.equal(paid.specialties[fighter], "Speed");
});

test("spends past the Gold Stars a career earned pay for nothing: a track plays up to its first unpaid level", () => {
  const spend = (fighter, level, at) => ({ kind: "track", target: fighter.catalogId, option: level.id, at });
  const record = cleanWorkshop({ spends: [spend(FIGHTERS[0], LEVELS[0], "2026-12-01T00:00:00.000Z"), spend(FIGHTERS[0], LEVELS[1], "2026-12-02T00:00:00.000Z"), spend(FIGHTERS[1], LEVELS[0], "2026-12-03T00:00:00.000Z")] });
  const atSeven = careerAt(meritFor(7));
  assert.equal(stampWallet(emptyWorkshop(), atSeven).earned, 1);
  assert.deepEqual(paidUpgrades(record, atSeven).tracks, { [FIGHTERS[0].catalogId]: { level: 1, specialty: specialtyOf(record, FIGHTERS[0].catalogId), crossTraining: "Health" } }, "one Gold Star earned pays for the oldest spend only");
  assert.deepEqual([stampWallet(record, atSeven).unpaid, stampWallet(record, atSeven).balance], [2, 0]);
  assert.equal(Object.keys(paidUpgrades(record, careerAt(meritFor(12))).tracks).length, 2, "every spend plays once Gold Stars cover it");
  assert.equal(stampWallet(record, careerAt(meritFor(12))).unpaid, 0);
});

test("a spend on an upgrade the rules retired, a Field Commendation among them, is refunded on read", () => {
  const workshop = cleanWorkshop({ spends: [{ kind: "refinement", target: "DDB-NOT-A-CARD-001", option: "power", at: "2026-12-11T10:00:00.000Z" }, { kind: "commendation", target: FIGHTERS[0].catalogId, option: "conditioning", at: "2026-12-11T10:00:00.000Z" }] });
  const wallet = stampWallet(workshop, careerAt(meritFor(8)));
  assert.deepEqual([wallet.spent, wallet.refunded, wallet.balance], [0, 2, 1]);
  assert.ok(wallet.receipts.some((receipt) => receipt.label.includes("Field Commendation") && receipt.label.includes("retired, refunded")));
});

// ---------- Fairness ----------

const profile = {
  tracks: { [FIGHTERS[0].catalogId]: { level: 2, specialty: "Attack" } },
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

test("refined cards share the five Forge slots with the Forge Five, at most one a match; a table of another printing carries the tracks only", () => {
  assert.equal(rules.cardRefinement.maxPerMatch, 1, "the measured stack (Conditioning and two placed refinements) was over the limit");
  assert.equal(refinementRoom({}), 1);
  assert.equal(refinementRoom({ customCards: [1, 2, 3, 4], customCardPlacement: "market" }), 1);
  assert.equal(refinementRoom({ customCards: [1, 2, 3, 4, 5], customCardPlacement: "market" }), 0);
  assert.equal(refinementRoom({ customCards: [1, 2, 3, 4, 5], customCardPlacement: "deck" }), 1, "the test bench's deck cards are not in the Market");
  assert.equal(playerSeatUpgrades(profile, { printing: SP_PACK, customCards: [1, 2, 3, 4], customCardPlacement: "market" })[0].refinements.length, 1);
  const first = playerSeatUpgrades(profile, {});
  assert.deepEqual([first[0].track.length, first[0].refinements.length], [1, 0], "a First Printing table (archive replays only) never takes a Second Printing refinement");
  const table = withUpgrades("play", { printing: SP_PACK }, profile);
  const { printing: _pack, ...engineTable } = table; // the host reads `printing` to pick the engine, which never sees it
  assert.doesNotThrow(() => spGame(engineTable), "what the host sends, the engine accepts");
  assert.deepEqual(carriedUpgrades(table, 0, FIGHTERS[0].catalogId).perks.map((perk) => perk.label), ["Conditioning", "Specialty: Attack Training"]);
  assert.deepEqual(carriedUpgrades(table, 0, FIGHTERS[0].catalogId).refined, [SP_ATTACK.catalogId], "the first refined card, as many as the Market has room for");
  assert.equal(UPGRADE_RULES.material.id, "gold-star");
});
