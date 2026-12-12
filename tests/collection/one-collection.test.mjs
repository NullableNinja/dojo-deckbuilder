// Second Printing cut-over M10 (docs/second-printing-cutover-plan.md): one collection. The Second Printing booster
// series are their own card lists; search reads the Second Printing's rules text; and the collection migration is
// written and tested (the switch, M11, runs it): nothing is lost, and running it twice changes nothing. Since M13 the
// economy reads no First Printing card: these tests build it from the fighters, the Second Printing's cards and series,
// and the migration's own lists (content/editions/second-printing/migration.json).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createEconomy, economyCards, COLLECTION_MIGRATION } from "../../engine/economy/collection.mjs";
import { seriesProblems } from "../../scripts/build/build-card-series.mjs";
import { loadEconomyInputs } from "../../scripts/lib/economy-inputs.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const { packs, cards, stamps, options } = loadEconomyInputs();
const collectible = read("../../content/editions/second-printing/collectible.json");
const series = options.secondPrintingSeries;
const migration = options.migration;
const reprints = options.reprints;
const economy = createEconomy(packs, cards, stamps, options);
/** The economy with one input replaced (a re-cut series file, say). */
const economyWith = (change) => createEconomy(packs, cards, stamps, { ...options, ...change });
/** The series that replaced a retired First Printing booster, and the ones that never had one. */
const replacing = new Set(migration.retiredSeries.map((entry) => entry.series));
const ownSeries = () => series.series.filter((entry) => !replacing.has(entry.id));

test("the Second Printing series are their own lists, valid, with the ids, keys and Clearance Levels the boosters had", () => {
  assert.deepEqual(seriesProblems(series, packs, collectible, migration), []);
  const fresh = (econ) => econ.newCareer({ profileId: "p", createdAt: "2026-12-12T00:00:00Z", rngSeed: 3 });
  assert.equal(replacing.size, 8, "the eight series that replaced a booster");
  // Each holds its booster's cards (as "SP:" keys) and, for three of them, the retired starter kits' cards (cut-over
  // M12); each opens at its own unlockLevel, the level the track opened its booster at (so at the same level as before).
  const kitCards = new Set(migration.retiredKits.flatMap((kit) => kit.cards.map((id) => `${prefix}${id}`)));
  for (const retired of migration.retiredSeries) {
    const entry = series.series.find((candidate) => candidate.id === retired.series);
    assert.deepEqual(entry.cards.map((card) => card.catalogId).filter((key) => !kitCards.has(key)).sort(), retired.cards.map((id) => `${prefix}${id}`).sort(), entry.id);
    const status = economy.seriesStatus(fresh(economy)).find((candidate) => candidate.id === entry.id);
    assert.deepEqual([status.total, status.unlockLevel], [entry.cards.length, entry.unlockLevel], entry.id);
    const announced = packs.levelTrack.levels.find((row) => row.rewards.some((reward) => reward.kind === "unlock-booster" && reward.pack === entry.id));
    assert.equal(announced?.level, entry.unlockLevel, `${entry.id}: the level track announces it at its own level`);
  }
  const names = new Map(collectible.cards.map((card) => [card.catalogId, card.name]));
  for (const entry of series.series) for (const card of entry.cards) assert.equal(card.name, names.get(card.catalogId), "named with its Second Printing name");
  // A list is content: drop a card and the economy follows the list.
  const trimmed = { ...series, series: series.series.map((entry, index) => (index ? entry : { ...entry, cards: entry.cards.slice(1) })) };
  const own = economyWith({ secondPrintingSeries: trimmed });
  assert.equal(own.seriesStatus(fresh(own)).find((entry) => entry.id === series.series[0].id).total, series.series[0].cards.length - 1);
});

test("the Paperwork cards are a ninth series of their own: collectible, opened from packs, no longer owned by default", () => {
  const own = ownSeries();
  assert.equal(own.length, 1, "one series with no First Printing original");
  const [paperwork] = own;
  const listed = new Set(series.series.flatMap((entry) => entry.cards.map((card) => card.catalogId)));
  const paperworkCards = collectible.cards.filter((card) => card.catalogId.includes("-PPR-"));
  assert.equal(paperworkCards.length, 49);
  for (const card of paperworkCards) assert.ok(listed.has(card.catalogId), `${card.catalogId} is in a series`);
  const fresh = economy.newCareer({ profileId: "p9", createdAt: "2026-12-12T00:00:00Z", rngSeed: 9 });
  const status = (state) => economy.seriesStatus(state).find((entry) => entry.id === paperwork.id);
  assert.deepEqual([status(fresh).total, status(fresh).owned, status(fresh).unlockLevel, status(fresh).unlocked], [49, 0, paperwork.unlockLevel, false]);
  assert.equal(economy.seriesStatus(fresh).filter((entry) => entry.edition === "second-printing").length, 9);
  for (const card of paperwork.cards) assert.equal(economy.unlockSource(card.catalogId).kind, "booster", "a Paperwork card is collected, not issued");
  assert.ok(status(fresh).look && status(fresh).cardsPerPack === paperwork.boosterRules.cardsPerPack);
  // Open packs until the series is filed: each pack holds only unfiled Paperwork cards, the last one what is left.
  const level = packs.levelTrack.levels.find((entry) => entry.level === paperwork.unlockLevel);
  let state = { ...fresh, merit: level.meritTotal, wallet: { ...fresh.wallet, "booster-ticket": 20 } };
  assert.equal(economy.boosterBlocker(state, paperwork.id), null);
  const seen = new Set();
  while (!status(state).complete) {
    const opened = economy.openBooster(state, paperwork.id);
    assert.equal(opened.error, null);
    assert.ok(opened.cards.length >= 1 && opened.cards.length <= paperwork.boosterRules.cardsPerPack);
    for (const key of opened.cards) { assert.ok(!seen.has(key), "never a repeat"); seen.add(key); }
    state = opened.state;
  }
  assert.equal(seen.size, 49);
  assert.equal(economy.boosterBlocker(state, paperwork.id), "complete");
});

test("a series' own boosterRules and unlockLevel are read from the data, so the packs can be re-cut without code", () => {
  const id = ownSeries()[0].id;
  const recut = { ...series, series: series.series.map((entry) => (entry.id !== id ? entry : { ...entry, unlockLevel: 1, boosterRules: { cardsPerPack: 2, foil: { chance: 1 } } })) };
  const econ = economyWith({ secondPrintingSeries: recut });
  const fresh = econ.newCareer({ profileId: "p", createdAt: "2026-12-12T00:00:00Z", rngSeed: 4 });
  const state = { ...fresh, wallet: { ...fresh.wallet, "booster-ticket": 1 } };
  assert.equal(econ.seriesStatus(state).find((entry) => entry.id === id).unlocked, true, "opens at Level 1");
  const opened = econ.openBooster(state, id);
  assert.equal(opened.cards.length, 2);
  assert.deepEqual(opened.foils, opened.cards, "foil chance 1 foils every card");
  const broken = { ...series, series: [...series.series, { id: "x", name: "X", cards: [series.series[0].cards[0]] }] };
  const problems = seriesProblems(broken, packs, collectible, migration);
  assert.ok(problems.some((line) => line.includes("unlockLevel")) && problems.some((line) => line.includes("also in")), problems.join("; "));
});

test("the collection migration keeps every First Printing card, foil and stamp and adds each one's Second Printing twin", () => {
  const start = economy.newCareer({ profileId: "fixture", createdAt: "2026-12-01T00:00:00Z", rngSeed: 11 });
  const prefix = collectible.keyPrefix;
  const twins = new Set(collectible.cards.map((card) => card.catalogId));
  const booster = migration.retiredSeries[0].cards.filter((id) => twins.has(`${prefix}${id}`)).slice(0, 12);
  // The old names come from the frozen reprints list, never from First Printing card data.
  const renamedId = booster.find((id) => reprints.cards[id]);
  assert.ok(renamedId, "the fixture holds a renamed card");
  const career = {
    ...start, opened: [...start.opened, ...booster],
    foils: [booster[0], booster[1], `${prefix}${booster[2]}`],
    usage: { [booster[0]]: { plays: 7, wins: 3 }, [`${prefix}${booster[0]}`]: { plays: 2, wins: 1 }, [booster[3]]: { plays: 4, wins: 0 } },
  };
  const before = economy.ownedCards(career);
  const { state, summary } = economy.migrateToOneCollection(career);
  const after = economy.ownedCards(state);
  for (const key of before) assert.ok(after.has(key), `${key} is still owned`);
  for (const id of before) if (!id.startsWith(prefix) && twins.has(`${prefix}${id}`)) assert.ok(after.has(`${prefix}${id}`), `${id}'s Second Printing twin is owned`);
  for (const key of career.foils) assert.ok(state.foils.includes(key), `foil ${key} kept`);
  assert.ok(state.foils.includes(`${prefix}${booster[0]}`) && state.foils.includes(`${prefix}${booster[1]}`), "First Printing foils carried to their twins");
  assert.equal(state.foils.filter((key) => key === `${prefix}${booster[2]}`).length, 1, "a foil already held is not doubled");
  assert.deepEqual(state.usage[booster[0]], { plays: 7, wins: 3 }, "the First Printing stamp record is kept");
  assert.deepEqual(state.usage[`${prefix}${booster[0]}`], { plays: 9, wins: 4 }, "plays and wins summed into the twin");
  assert.deepEqual(state.usage[`${prefix}${booster[3]}`], { plays: 4, wins: 0 });
  assert.ok(summary.renamed.some((entry) => entry.catalogId === renamedId && entry.from === reprints.cards[renamedId].from && entry.to === reprints.cards[renamedId].to), "renamed cards are listed for the summary");
  assert.equal(state.collectionMigration.version, COLLECTION_MIGRATION);
  // Everything the career had is untouched apart from what the migration adds.
  for (const key of ["merit", "wallet", "claimedLevels", "packHistory", "starterKits", "stats", "receipts"]) assert.deepEqual(state[key], career[key], key);
});

test("running the migration twice changes nothing, through a save and a reload", () => {
  const start = economy.newCareer({ profileId: "twice", createdAt: "2026-12-01T00:00:00Z", rngSeed: 5 });
  const once = economy.migrateToOneCollection({ ...start, foils: [start.opened[0] ?? "DDB-ATK-CORE-001"], usage: { "DDB-ATK-CORE-001": { plays: 3, wins: 2 } } });
  const reloaded = JSON.parse(JSON.stringify(once.state));
  const twice = economy.migrateToOneCollection(reloaded);
  assert.ok(twice.summary.already);
  assert.deepEqual(twice.state, reloaded);
  assert.equal(twice.state.usage[`${collectible.keyPrefix}DDB-ATK-CORE-001`].plays, 3, "stamps are not added twice");
});

test("search finds a Second Printing card by its rules text", async () => {
  const { searchSecondPrinting } = await import("../../app/shell/search-cards.ts");
  const card = collectible.cards.find((entry) => (entry.rulesText ?? "").split(" ").length > 6);
  const words = card.rulesText.split(/\s+/).slice(0, 5).join(" ").toLowerCase();
  assert.ok(!card.name.toLowerCase().includes(words), "the words are from the rules, not the name");
  assert.ok(searchSecondPrinting(words).some((entry) => entry.sourceCatalogId === card.sourceCatalogId), `"${words}" finds ${card.name}`);
  const tagged = collectible.cards.find((entry) => (entry.tags ?? []).length);
  assert.ok(searchSecondPrinting(tagged.tags[0].toLowerCase()).some((entry) => entry.sourceCatalogId === tagged.sourceCatalogId), "and by its tags");
});

test("search finds the Paperwork series by name, and a Paperwork card names its series", async () => {
  const { searchSecondPrintingSeries, secondPrintingSeriesOf, seriesShortName } = await import("../../app/shell/search-cards.ts");
  const paperwork = ownSeries()[0];
  const short = seriesShortName(paperwork.name);
  assert.deepEqual(searchSecondPrintingSeries(short.toLowerCase()).map((entry) => entry.id), [paperwork.id]);
  assert.equal(secondPrintingSeriesOf(paperwork.cards[0].catalogId.replace(/^SP:/, "")), short);
  assert.equal(searchSecondPrintingSeries("iron wall").length, 1, "every series is findable, not only the new one");
});

// ---- Reconciled from the sp-cutover-2 branch: what else the migration and the lists must hold -------------------------

const prefix = collectible.keyPrefix;
/** A retired First Printing booster's plain catalog IDs (migration data). */
const boosterIds = (id) => migration.retiredSeries.find((entry) => entry.id === id).cards;
/** An old career: a chosen kit (as saved before kits were retired), one First Printing series finished and claimed,
 *  foils, stamps in both printings. */
function oldCareer() {
  let state = economy.newCareer({ profileId: "old", createdAt: "2026-11-01T00:00:00Z", rngSeed: 7 });
  state = economy.settle({ ...state, merit: economy.levels.find((entry) => entry.level === 12).meritTotal }).state;
  state = { ...state, starterKits: ["kit-striker"] };
  state = economy.settle({ ...state, opened: [...state.opened, ...boosterIds("iron-wall")] }).state;
  const [first] = boosterIds("iron-wall");
  return { ...state, foils: [first, "DDB-CHR-CORE-001"], usage: { [first]: { plays: 5, wins: 3 }, [`${prefix}${first}`]: { plays: 2, wins: 1 }, "DDB-CHR-CORE-001": { plays: 9, wins: 4 } } };
}

test("a series already claimed in the First Printing is not paid again when the migration completes its Second Printing list", () => {
  const before = oldCareer();
  assert.ok(before.claimedSeries.includes("iron-wall"));
  const { state, summary } = economy.migrateToOneCollection(before);
  assert.deepEqual(summary.series, ["iron-wall-second-printing"]);
  // The list also holds the retired Guardian Kit's cards now: file them so the list is complete, then settle.
  const missing = economy.seriesStatus(state).find((entry) => entry.id === "iron-wall-second-printing");
  const listed = series.series.find((entry) => entry.id === "iron-wall-second-printing").cards.map((card) => card.catalogId);
  const complete = { ...state, opened: [...new Set([...state.opened, ...listed])] };
  assert.ok(missing && economy.seriesStatus(complete).find((entry) => entry.id === "iron-wall-second-printing").complete);
  const settled = economy.settle(complete);
  assert.equal(settled.state.wallet[economy.FOIL_SHEET] ?? 0, before.wallet[economy.FOIL_SHEET] ?? 0, "no Foil Sheets minted");
  assert.deepEqual(settled.report.series, []);
});

test("the migration keeps every unlocked fighter and Boss, and fighters keep their own stamps and foils", () => {
  const before = oldCareer();
  const { state } = economy.migrateToOneCollection(before);
  const roster = economy.unlockedRoster(before);
  assert.ok(roster.characters.has("DDB-CHR-CORE-026"), "Iron Wall's fighter");
  for (const id of [...roster.characters, ...roster.bosses]) assert.ok(state.keptRoster.includes(id), id);
  assert.deepEqual(state.usage["DDB-CHR-CORE-001"], before.usage["DDB-CHR-CORE-001"]);
  assert.ok(!state.foils.includes(`${prefix}DDB-CHR-CORE-001`));
  const [first] = boosterIds("iron-wall");
  assert.deepEqual(state.usage[`${prefix}${first}`], { plays: 7, wins: 4 }, "summed into the Second Printing card");
});

test("merging an older career into a migrated one migrates it first, so nothing arrives half-moved", () => {
  const migrated = economy.migrateToOneCollection(oldCareer()).state;
  const other = economy.settle({ ...economy.newCareer({ profileId: "other", createdAt: "2026-11-02T00:00:00Z", rngSeed: 5 }), opened: boosterIds("flow-state").slice(0, 5) }).state;
  const merged = economy.mergeCareers(migrated, other);
  for (const id of boosterIds("flow-state").slice(0, 5)) assert.ok(merged.opened.includes(`${prefix}${id}`), id);
  assert.equal(merged.collectionMigration.version, COLLECTION_MIGRATION);
  const [first] = boosterIds("iron-wall");
  assert.deepEqual(merged.usage[`${prefix}${first}`], { plays: 7, wins: 4 }, "stamps are not added twice by the merge");
});

test("the migration stamp survives the career store's reload and a Dojo Record code, so the migration never runs twice", async () => {
  const { normalizeState, exportCode, parseCode } = await import("../../app/career/career.ts");
  const migrated = economy.migrateToOneCollection(oldCareer()).state;
  const reloaded = normalizeState(JSON.parse(JSON.stringify(migrated)));
  assert.equal(reloaded.collectionMigration?.version, COLLECTION_MIGRATION);
  const [first] = boosterIds("iron-wall");
  assert.equal(economy.migrateToOneCollection(reloaded).state.usage[`${prefix}${first}`].plays, 7, "a reload does not add stamps again");
  assert.equal((await parseCode(await exportCode(migrated))).collectionMigration?.version, COLLECTION_MIGRATION);
  assert.equal(normalizeState(JSON.parse(JSON.stringify(oldCareer()))).collectionMigration, undefined);
});

test("the switch (M11) runs the migration once as the career store loads an older career, and keeps the old save as the backup", async () => {
  const { createCareerStore, CAREER_KEY, CAREER_BACKUP_KEY, CAREER_BEFORE_ONE_COLLECTION_KEY, crc32 } = await import("../../app/career/career.ts");
  const map = new Map();
  const storage = { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
  const old = oldCareer();
  storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(old)), data: old }));
  const storeOn = () => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-12T12:00:00Z"), random: () => 0.42 });
  const loaded = storeOn().get().state;
  assert.equal(loaded.collectionMigration?.version, COLLECTION_MIGRATION);
  const [first] = boosterIds("iron-wall");
  assert.ok(loaded.opened.includes(`${prefix}${first}`), "the twin is owned");
  assert.deepEqual(loaded.usage[`${prefix}${first}`], { plays: 7, wins: 4 });
  assert.equal(JSON.parse(storage.getItem(CAREER_KEY)).data.collectionMigration?.version, COLLECTION_MIGRATION, "written back at once");
  assert.equal(JSON.parse(storage.getItem(CAREER_BACKUP_KEY)).data.collectionMigration, undefined, "the save before the migration is the backup");
  const kept = JSON.parse(storage.getItem(CAREER_BEFORE_ONE_COLLECTION_KEY));
  assert.equal(kept.data.collectionMigration, undefined, "the save before the migration is kept on its own record, past the next save");
  assert.deepEqual(kept.data.opened, old.opened);
  const again = storeOn().get().state;
  assert.deepEqual(again.usage[`${prefix}${first}`], { plays: 7, wins: 4 }, "a reload does not add stamps again");
  assert.equal(again.opened.length, loaded.opened.length);
  const fresh = createCareerStore({ storage: () => ({ getItem: () => null, setItem: () => {}, removeItem: () => {} }), now: () => new Date("2026-12-12T12:00:00Z"), random: () => 0.42 }).get().state;
  assert.equal(fresh.collectionMigration?.version, COLLECTION_MIGRATION, "a new career starts on one collection");
});

test("the economy reads no First Printing Technique or Item card: fighters, the printing's Boss Profiles and collectible cards are enough", () => {
  const firstCards = read("../../app/data/cards.json").cards;
  const printed = read("../../content/editions/second-printing/runtime.json").cards;
  // Only the fighters survive from the First Printing's file; the full file gives the same catalog.
  const onlyFighters = firstCards.filter((card) => card.deck === packs.unlockables.characters.deck);
  const lean = economyCards(packs, { fighters: onlyFighters, printed, collectible: collectible.cards });
  assert.deepEqual(economyCards(packs, { fighters: firstCards, printed, collectible: collectible.cards }), lean);
  for (const card of lean) if (packs.collection.collectibleDecks.includes(card.deck)) assert.ok(card.catalogId.startsWith(prefix), `${card.catalogId} is a collection key`);
  const leanEconomy = createEconomy(packs, lean, stamps, options);
  const fresh = leanEconomy.migrateToOneCollection(leanEconomy.newCareer({ profileId: "lean", createdAt: "2026-12-12T00:00:00Z", rngSeed: 8 })).state;
  const veteran = leanEconomy.settle(leanEconomy.migrateToOneCollection(oldCareer()).state).state;
  for (const state of [fresh, veteran]) {
    const view = (econ) => ({ series: econ.seriesStatus(state), owned: [...econ.ownedCards(state)].sort(), roster: Object.values(econ.unlockedRoster(state)).map((set) => [...set].sort()), foilPool: econ.foilPool(state), done: econ.nothingLeftToCollect(state) });
    assert.deepEqual(view(leanEconomy), view(economy));
  }
  assert.ok(leanEconomy.unlockedRoster(veteran).characters.has("DDB-CHR-CORE-026"), "a retired booster's fighter, kept with no First Printing card");
  assert.ok(veteran.claimedSeries.includes("iron-wall-second-printing"));
});

test("Starter Kits are retired (M12): a kit chosen before the migration still files its twins, and no current card is lost", () => {
  const kits = migration.retiredKits;
  assert.equal(kits.length, 3, "the three kits stay as data, for the migration only");
  for (const kit of kits) {
    const chose = { ...economy.newCareer({ profileId: `kit-${kit.id}`, createdAt: "2026-11-01T00:00:00Z", rngSeed: 4 }), starterKits: [kit.id] };
    const { state } = economy.migrateToOneCollection(chose);
    const owned = economy.ownedCards(state);
    const twins = kit.cards.map((id) => `${prefix}${id}`).filter((key) => collectible.cards.some((card) => card.catalogId === key));
    assert.equal(twins.length, kit.cards.length, `${kit.id}: every kit card has a current twin`);
    for (const key of twins) assert.ok(owned.has(key), `${kit.id}: ${key} is owned after the migration`);
    // The kit's own (retired) keys are not owned any more: only the current cards count.
    for (const id of kit.cards) assert.ok(!owned.has(id), `${kit.id}: ${id} is not owned under its retired key`);
    // A career migrated while kits were still owned keeps every current card: the twins live in `opened`.
    const current = (set) => [...set].filter((key) => key.startsWith(prefix)).sort();
    assert.deepEqual(current(owned), current(new Set([...economy.ownedCards(chose), ...twins, ...economy.everyProfile.flatMap((pack) => pack.cards.map((card) => card.catalogId))])));
  }
});

test("each Second Printing series that replaces a booster pays what that booster paid (its fighter and title), and so does the retired booster for a career that completed it", () => {
  const statuses = economy.seriesStatus(economy.newCareer({ profileId: "r", createdAt: "2026-12-12T00:00:00Z", rngSeed: 2 }));
  for (const retired of migration.retiredSeries) {
    const entry = series.series.find((item) => item.id === retired.series);
    assert.ok(entry.completionRewards.some((reward) => reward.kind === "unlock-character") && entry.completionRewards.some((reward) => reward.kind === "title"), entry.id);
    assert.deepEqual(statuses.find((status) => status.id === retired.id).rewards, entry.completionRewards, retired.id);
  }
});

test("after the migration a Foil Sheet never draws a card that has a Second Printing twin", () => {
  const migrated = economy.migrateToOneCollection(economy.newCareer({ profileId: "foil", createdAt: "2026-12-12T00:00:00Z", rngSeed: 6 })).state;
  const pool = economy.foilPool(migrated);
  assert.ok(pool.length > 0);
  for (const key of pool) assert.ok(key.startsWith(prefix) || !collectible.cards.some((card) => card.catalogId === `${prefix}${key}`), key);
});

test("a Second Printing series finished before the kit cards joined it keeps its fighter and never pays twice", () => {
  // A career that collected the shorter list (before M12 added the retired kits' cards) and claimed it.
  const kitCards = new Set(migration.retiredKits.flatMap((kit) => kit.cards.map((id) => `${prefix}${id}`)));
  const shorter = { ...series, series: series.series.map((entry) => ({ ...entry, cards: entry.cards.filter((card) => !kitCards.has(card.catalogId)) })) };
  const before = economyWith({ secondPrintingSeries: shorter });
  const grown = ["iron-wall-second-printing", "pressure-point-second-printing", "flow-state-second-printing"];
  let state = before.newCareer({ profileId: "sp-only", createdAt: "2026-12-01T00:00:00Z", rngSeed: 3 });
  state = before.settle({ ...state, merit: before.levels.find((entry) => entry.level === 14).meritTotal }).state;
  for (const id of grown) {
    const list = shorter.series.find((entry) => entry.id === id).cards.map((card) => card.catalogId);
    state = before.settle({ ...state, opened: [...new Set([...state.opened, ...list])] }).state;
  }
  for (const id of grown) assert.ok(state.claimedSeries.includes(id), id);
  const fighters = [...before.unlockedRoster(state).characters];
  const sheets = state.wallet[economy.FOIL_SHEET] ?? 0;
  // Under the longer lists the three series are a few cards short, and every fighter they unlocked stays unlocked.
  for (const id of grown) assert.equal(economy.seriesStatus(state).find((entry) => entry.id === id).complete, false, id);
  const now = economy.unlockedRoster(economy.settle(state).state).characters;
  for (const fighter of fighters) assert.ok(now.has(fighter), fighter);
  // Collecting the kit cards completes them again without paying their Foil Sheets a second time.
  const kitTwins = grown.flatMap((id) => series.series.find((entry) => entry.id === id).cards.map((card) => card.catalogId).filter((key) => kitCards.has(key)));
  const settled = economy.settle({ ...state, opened: [...new Set([...state.opened, ...kitTwins])] });
  for (const id of grown) assert.ok(economy.seriesStatus(settled.state).find((entry) => entry.id === id).complete, id);
  assert.equal(settled.state.wallet[economy.FOIL_SHEET] ?? 0, sheets, "no Foil Sheets minted");
  assert.deepEqual(settled.report.series, []);
});

test("every Second Printing twin of a retired starter kit's cards is in a series, so a new career can collect it", () => {
  const inSeries = new Set(series.series.flatMap((entry) => entry.cards.map((card) => card.catalogId)));
  const kits = migration.retiredKits;
  assert.equal(kits.length, 3);
  for (const kit of kits) for (const catalogId of kit.cards) {
    const twin = `${prefix}${catalogId}`;
    if (collectible.cards.some((card) => card.catalogId === twin)) assert.ok(inSeries.has(twin), `${kit.id}: ${twin}`);
  }
});

test("the series check catches a misnamed card, a card in two series, two series replacing one booster and a short list", () => {
  const edit = (change, migrationChange = () => {}) => {
    const copy = structuredClone(series); const moved = structuredClone(migration);
    change(copy.series); migrationChange(moved);
    return seriesProblems(copy, packs, collectible, moved);
  };
  assert.ok(edit((list) => { list[0].cards[0].name = "Wrong Name"; }).some((line) => /is named ".*" in the Second Printing, not "Wrong Name"/.test(line)));
  assert.ok(edit((list) => { list[1].cards.push({ ...list[0].cards[0] }); }).some((line) => /is also in/.test(line)));
  assert.ok(edit((list) => { list[1].cards.push({ ...packs.packs[0].cards[0] }); }).some((line) => /which every profile owns/.test(line)), "a card every profile owns is in no series");
  assert.ok(edit(() => {}, (moved) => { moved.retiredSeries[1].series = moved.retiredSeries[0].series; }).some((line) => /another retired booster already became/.test(line)));
  assert.ok(edit((list) => { list[0].cards = list[0].cards.slice(0, 2); }).some((line) => /fewer than one pack/.test(line)));
  assert.ok(edit((list) => { list[0].id = "orientation"; }).some((line) => /used twice/.test(line)), "a series id may not reuse a pack's");
  assert.ok(edit((list) => { list[0].id = migration.retiredSeries[1].id; }).some((line) => /reuses a series id/.test(line)), "nor a retired booster's");
  // Each series names its own Clearance Level, and the track's reward (when it has one) announces that same level.
  assert.ok(edit((list) => { delete list[0].unlockLevel; }).some((line) => /needs a whole-number "unlockLevel"/.test(line)));
  assert.ok(edit((list) => { list[0].unlockLevel += 1; }).some((line) => /the level track opens it at level/.test(line)));
  assert.ok(edit(() => {}, (moved) => { moved.retiredKits[0].cards.push("DDB-ATK-CORE-999"); }).some((line) => /has no collectible twin/.test(line)));
});

test("search finds a Second Printing card by its flavour text and its zone", async () => {
  const { searchSecondPrinting } = await import("../../app/shell/search-cards.ts");
  const card = collectible.cards.find((entry) => entry.flavorText && entry.flavorText.length > 30);
  const phrase = card.flavorText.slice(0, 24).toLocaleLowerCase();
  assert.ok(searchSecondPrinting(phrase).some((entry) => entry.sourceCatalogId === card.sourceCatalogId));
  assert.ok(collectible.cards.some((entry) => entry.zone), "zones are in the list");
});
