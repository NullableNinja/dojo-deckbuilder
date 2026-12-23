// Collection, packs and the Supply Cabinet (docs/collection-packs-plan.md): packs come from seeds and are unchanged,
// the reveal is planned from data, series rewards pay exactly once (also after a reload, a transfer code and a merge),
// a series completion is celebrated once per device, and the shop's balance can never lower (or raise) a level.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { loadEconomyInputs } from "../../scripts/lib/economy-inputs.mjs";
import { createShop, shopProblems } from "../../engine/economy/shop.mjs";
import { createCareerStore, exportCode, normalizeState, parseCode } from "../../app/career/career.ts";
import { claimCelebrations, markCelebrated, CELEBRATED_KEY } from "../../app/collection/series-celebration.ts";
import { isUnlocked, COSMETICS } from "../../app/collection/cosmetics.ts";
import { tallySeries } from "../../app/collection/series-progress.ts";
import { SAVE_RECORDS } from "../../app/platform/save-manifest.ts";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const { packs, cards, options } = loadEconomyInputs();
const shopJson = readJson("../../content/shop.json");
const cosmetics = readJson("../../content/cosmetics.json");
const economy = createEconomy(packs, cards, null, options);
const shop = createShop(shopJson, economy);
const TICKET = "booster-ticket";
const SHEET = "foil-sheet";
const fresh = (rngSeed = 7, profileId = `profile-${rngSeed}`) => economy.newCareer({ profileId, createdAt: "2026-12-11T09:00:00Z", rngSeed });
const firstSeries = (state) => economy.seriesStatus(state).find((series) => series.unlocked);
const seriesCards = (seriesId) => economy.boosters.find((pack) => pack.id === seriesId).cards.map((entry) => entry.catalogId);
const sheetsFor = (seriesId) => economy.seriesStatus(fresh()).find((series) => series.id === seriesId).rewards.filter((reward) => reward.kind === SHEET).reduce((sum, reward) => sum + reward.count, 0);

/** File every card of a series but `leave` of them, outside packs (as the Card of the Day does). */
function fileSeries(state, seriesId, leave = 0) {
  const ids = seriesCards(seriesId);
  return ids.slice(0, ids.length - leave).reduce((current, id) => economy.claimCard(current, id).state, state);
}

function memoryStorage() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), data };
}

// ---- Packs from seeds -------------------------------------------------------------------------

test("booster contents are unchanged for the same seed and serial (200 seeded profiles, 3 packs each)", () => {
  const hash = createHash("sha256");
  for (let seed = 1; seed <= 200; seed += 1) {
    let state = economy.newCareer({ profileId: `p${seed}`, createdAt: "2026-12-11T00:00:00Z", rngSeed: seed * 7919 });
    state = economy.settle({ ...state, merit: 100000, wallet: { ...state.wallet, [TICKET]: 3 } }).state;
    const open = economy.seriesStatus(state).filter((entry) => entry.unlocked);
    for (let pack = 0; pack < 3; pack += 1) {
      const opened = economy.openBooster(state, open[(seed + pack) % open.length].id, null);
      hash.update(JSON.stringify(opened.cards));
      state = opened.state;
    }
  }
  // The packs a profile gets never move. Recorded at cut-over M13 (the economy stopped reading First Printing cards),
  // equal to what the app's economy dealt before it from the same series (the First Printing boosters left).
  assert.equal(hash.digest("hex"), "bccfe17353b7b0100ad23fb14d4f8b844214b1fd139a9e7cc5cff7eac8661ae2");
});

test("the same seed and serial deal the same cards and the same foils", () => {
  const state = fresh(41);
  const series = firstSeries(state).id;
  assert.deepEqual(economy.openBooster(state, series, null), economy.openBooster(state, series, null));
});

// ---- The reveal ---------------------------------------------------------------------------------

test("the reveal plan is deterministic, teases at most maxTeased cards and puts plain cards first", () => {
  const rules = packs.boosterRules.reveal;
  let teasedFoils = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const state = { ...fresh(seed), foils: [] };
    const opened = economy.openBooster(state, firstSeries(state).id, null);
    const pack = { series: firstSeries(state).id, cards: opened.cards, foils: opened.foils };
    const plan = economy.revealPlan(opened.state, pack);
    assert.deepEqual(plan, economy.revealPlan(opened.state, pack));
    assert.deepEqual([...plan.order.map((entry) => entry.key)].sort(), [...opened.cards].sort(), "every card is revealed once");
    const teased = plan.order.filter((entry) => entry.teaser);
    assert.ok(teased.length <= rules.maxTeased);
    const firstTeased = plan.order.findIndex((entry) => entry.teaser);
    if (firstTeased >= 0) assert.ok(plan.order.slice(firstTeased).every((entry) => entry.teaser), "teased cards come last");
    for (const entry of teased.filter((candidate) => opened.foils.includes(candidate.key))) { teasedFoils += 1; assert.equal(entry.teaser.when, "foil"); }
  }
  assert.ok(teasedFoils > 0, "the 60 packs tease some foils, so the foil teaser was checked");
});

test("the pack that completes a series teases its last card", () => {
  const state = fileSeries(fresh(), firstSeries(fresh()).id, 3);
  const series = firstSeries(fresh()).id;
  const opened = economy.openBooster({ ...state, wallet: { ...state.wallet, [TICKET]: 1 } }, series, null);
  const plan = economy.revealPlan(opened.state, { series, cards: opened.cards, foils: [] });
  assert.equal(plan.completesSeries, true);
  assert.ok(plan.order.some((entry) => entry.teaser?.when === "completes-series"));
});

test("the collection engine and the shop never name a card", () => {
  for (const path of ["../../engine/economy/collection.mjs", "../../engine/economy/shop.mjs"]) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.doesNotMatch(source, /DDB-[A-Z]{3}-/, `${path} reads cards from data, never by ID`);
    for (const card of cards.filter((entry) => entry.name.length > 6)) assert.ok(!source.includes(`"${card.name}"`), `${path} names ${card.name}`);
  }
});

// ---- Series rewards ------------------------------------------------------------------------------

test("every booster series pays a list of rewards, and a retired booster a career completed still pays what it earned", () => {
  const series = economy.seriesStatus(fresh());
  assert.equal(series.filter((entry) => !entry.retired).length, options.secondPrintingSeries.series.length);
  for (const entry of series) assert.ok(entry.rewards.some((reward) => reward.kind === "gold-star"), `${entry.id} pays a Gold Star`);
  const retired = series.filter((candidate) => candidate.retired);
  assert.equal(retired.length, options.migration.retiredSeries.length);
  for (const entry of retired) {
    assert.equal(entry.unlocked, false, `${entry.id} is never opened again`);
    assert.equal(entry.complete, false, `${entry.id} is complete for nobody who never opened it`);
    assert.ok(entry.completionReward?.kind === "unlock-character", `${entry.id} still pays its fighter`);
    const title = entry.rewards.find((reward) => reward.kind === "title");
    assert.ok(cosmetics.titles.some((item) => item.id === title?.id && item.series === entry.successor), `${entry.id}'s title is in the Wardrobe and unlocks with the series it became (${entry.successor})`);
  }
});

test("completing a series pays its Foil Sheets exactly once, also after settling again", () => {
  const series = firstSeries(fresh()).id;
  const before = fileSeries(fresh(), series, 1);
  assert.equal(before.wallet[SHEET] ?? 0, 0, "nothing is paid before the series is complete");
  const done = economy.claimCard(before, seriesCards(series).at(-1)).state;
  assert.equal(done.wallet[SHEET], sheetsFor(series));
  assert.ok(done.claimedSeries.includes(series));
  assert.deepEqual(economy.settle(economy.settle(done).state).state.wallet, done.wallet);
});

test("series rewards pay once after a reload, a transfer code and merging an older copy", async () => {
  const series = firstSeries(fresh()).id;
  const storage = memoryStorage();
  const store = createCareerStore({ storage: () => storage, now: () => new Date("2026-12-11T10:00:00Z"), random: () => 0.25 });
  const start = store.get().state;
  for (const id of seriesCards(series)) store.claimCard(id);
  const paid = store.get().state.wallet[SHEET];
  assert.equal(paid, sheetsFor(series));

  const reloaded = createCareerStore({ storage: () => storage, now: () => new Date(), random: () => 0.5 });
  assert.equal(reloaded.get().state.wallet[SHEET], paid, "a reload pays nothing more");

  const code = await exportCode(store.get().state);
  const parsed = await parseCode(code);
  assert.deepEqual(parsed.claimedSeries, store.get().state.claimedSeries, "the transfer code carries the claims");
  await reloaded.importCode(code);
  assert.equal(reloaded.get().state.wallet[SHEET], paid, "importing your own code pays nothing more");

  const merged = economy.mergeCareers(store.get().state, start);
  assert.equal(merged.wallet[SHEET], paid, "merging an older copy of the same profile pays nothing more");
  const mergedBack = economy.mergeCareers(start, store.get().state);
  assert.equal(mergedBack.wallet[SHEET], paid, "an older copy that imports the finished one is paid once");
});

test("merging a career that completed a series into one that did not pays nothing twice", () => {
  const series = firstSeries(fresh()).id;
  const finished = fileSeries(fresh(3, "a"), series);
  const other = fresh(4, "b");
  const merged = economy.mergeCareers(other, finished);
  assert.equal(merged.wallet[SHEET], sheetsFor(series), "the finisher's Sheets arrive once and the merge does not pay the series again");
});

test("Gold Stars and titles from a series are derived from completion, so they never double", () => {
  const series = firstSeries(fresh()).id;
  const done = fileSeries(fresh(), series);
  assert.ok(tallySeries(economy.seriesStatus(done)).complete.has(series));
  assert.equal(economy.mergeCareers(done, done).claimedSeries.filter((id) => id === series).length, 1);
  // The series titles name the Second Printing series (content/cosmetics.json): a career that completed one earns its
  // title, and a career that completed the retired First Printing booster it replaced before the switch (its plain IDs
  // opened) keeps it, with no First Printing card data.
  const retired = options.migration.retiredSeries[0];
  const title = COSMETICS.title.find((item) => item.series === retired.series);
  assert.ok(title, `${retired.series} has a series title`);
  const finisher = fileSeries(fresh(), retired.series);
  assert.equal(isUnlocked(title, 1, { solved: 0, clean: 0 }, { ledger: 0 }, tallySeries(economy.seriesStatus(finisher))), true, "finishing the series earns its title");
  const veteran = economy.settle({ ...fresh(), opened: [...fresh().opened, ...retired.cards] }).state;
  const tally = tallySeries(economy.seriesStatus(veteran));
  assert.ok(tally.complete.has(retired.id));
  assert.equal(tally.complete.has(retired.series), true, "the retired booster counts as the series it became");
  assert.equal(isUnlocked(title, 1, { solved: 0, clean: 0 }, { ledger: 0 }, tally), true);
  assert.equal(isUnlocked(title, 1, { solved: 0, clean: 0 }, { ledger: 0 }, tallySeries(economy.seriesStatus(fresh()))), false);
});

test("every series title names a booster series the economy offers", () => {
  const offered = new Set(economy.boosters.map((pack) => pack.id));
  for (const item of COSMETICS.title.filter((entry) => entry.series !== undefined)) assert.ok(offered.has(item.series), `${item.id} names ${item.series}`);
});

test("the collection score adds up from data", () => {
  const weights = packs.collectionScore;
  const state = fileSeries(fresh(), firstSeries(fresh()).id);
  const { total, parts } = economy.collectionScore(state);
  assert.equal(total, Object.entries(parts).reduce((sum, [part, count]) => sum + count * weights[part], 0));
  assert.equal(parts.seriesComplete, 1);
  assert.ok(total > economy.collectionScore(fresh()).total);
});

// ---- Celebrating once per device -------------------------------------------------------------------

test("a series completion is celebrated once per device, never for completions older than the record", () => {
  const storage = memoryStorage();
  assert.deepEqual(claimCelebrations(["iron-wall"], storage), [], "the first look only creates the record");
  assert.deepEqual(claimCelebrations(["iron-wall", "flow-state"], storage), ["flow-state"]);
  assert.deepEqual(claimCelebrations(["iron-wall", "flow-state"], storage), [], "a reload celebrates nothing again");
  markCelebrated(["red-tape-riot"], storage);
  assert.deepEqual(claimCelebrations(["iron-wall", "flow-state", "red-tape-riot"], storage), [], "a pack opening's own celebration counts");
  assert.ok(JSON.parse(storage.getItem(CELEBRATED_KEY)).includes("red-tape-riot"));
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.deepEqual(claimCelebrations(["iron-wall"], blocked), [], "blocked storage celebrates nothing rather than forever");
});

// ---- The Supply Cabinet ------------------------------------------------------------------------------

const rich = (merit = 5000, seed = 9) => economy.settle({ ...fresh(seed), merit }).state;

test("the balance is lifetime Merit at the printed rate less the receipts", () => {
  const state = rich(1000);
  assert.deepEqual(shop.balance(state), { earned: 1000 * shopJson.currency.perMerit, spent: 0, left: 1000 * shopJson.currency.perMerit, owed: 0 });
  const bought = shop.buy(state, "booster-pack", { id: "r1", at: "2026-12-11T10:00:00Z" });
  assert.equal(bought.error, null);
  assert.equal(shop.balance(bought.state).left, 1000 - shopJson.items.find((item) => item.id === "booster-pack").price);
});

test("buying never changes Merit or the Clearance Level", () => {
  let state = rich(20000);
  const merit = state.merit;
  const level = economy.levelFor(merit);
  for (let index = 0; index < 10; index += 1) {
    const item = index % 2 ? "foil-sheet" : "booster-pack";
    const bought = shop.buy(state, item, { id: `r${index}`, at: null });
    if (bought.error) continue;
    state = bought.state;
    assert.equal(state.merit, merit);
    assert.equal(economy.levelFor(state.merit), level);
  }
  assert.ok(state.purchases.length > 0);
});

test("a bought pack is a Booster Ticket and a bought sheet is a Foil Sheet", () => {
  const state = rich();
  assert.equal(shop.buy(state, "booster-pack", { id: "a", at: null }).state.wallet[TICKET], (state.wallet[TICKET] ?? 0) + 1);
  assert.equal(shop.buy(state, "foil-sheet", { id: "b", at: null }).state.wallet[SHEET], (state.wallet[SHEET] ?? 0) + 1);
});

test("short, owed and Open Dojo balances refuse to sell; a pack is not sold when nothing is left to open", () => {
  assert.equal(shop.buyBlocker(rich(10), "booster-pack"), "short");
  assert.equal(shop.buyBlocker({ ...rich(), openDojo: true }, "booster-pack"), "open-dojo");
  const owing = { ...rich(400), purchases: [{ id: "x", item: "foil-sheet", kind: SHEET, price: 500, count: 1, at: null }] };
  assert.equal(shop.balance(owing).owed, 100);
  assert.equal(shop.buyBlocker(owing, "booster-pack"), "owed");
  // The level track pays Foil Sheets of its own (quarter milestones, docs/progression.md); owing takes none of them away.
  assert.equal(owing.wallet[SHEET] ?? 0, rich(400).wallet[SHEET] ?? 0, "an owed balance takes nothing away (the sheet was paid when bought)");
  const everything = economy.boosters.reduce((state, pack) => fileSeries(state, pack.id), rich(400000));
  assert.equal(shop.buyBlocker(everything, "booster-pack"), "nothing-to-open");
  assert.equal(shop.buy(rich(), "booster-pack", { id: "r", at: null }).state.purchases.length, 1);
});

test("two devices' receipts merge by receipt id: both kept, none twice", () => {
  const base = rich(5000);
  const phone = shop.buy(base, "booster-pack", { id: "phone-1", at: "2026-12-11T10:00:00Z" }).state;
  const laptop = shop.buy(base, "foil-sheet", { id: "laptop-1", at: "2026-12-11T11:00:00Z" }).state;
  const merged = economy.mergeCareers(phone, laptop);
  assert.deepEqual(merged.purchases.map((receipt) => receipt.id), ["phone-1", "laptop-1"]);
  assert.deepEqual(economy.mergeCareers(merged, phone).purchases.map((receipt) => receipt.id), ["phone-1", "laptop-1"]);
  assert.equal(shop.balance(merged).spent, 300 + 500);
});

test("the shop file is fair: sellable kinds only, fixed prices, no timers, odds generated from data", () => {
  assert.deepEqual(shopProblems(shopJson), []);
  assert.ok(shopProblems({ ...shopJson, items: [...shopJson.items, { id: "merit", kind: "merit", count: 1, price: 1 }] }).some((problem) => /never sold/.test(problem)));
  assert.ok(shopProblems({ ...shopJson, items: [{ ...shopJson.items[0], expiresAt: "tomorrow" }] }).some((problem) => /pressure/.test(problem)));
  assert.ok(shopProblems({ ...shopJson, dailyDeal: {} }).some((problem) => /pressure/.test(problem)));
  const pack = shopJson.items.find((item) => item.kind === TICKET);
  const odds = shop.oddsLine(pack);
  assert.match(odds, new RegExp(`${packs.boosterRules.cardsPerPack} cards`));
  assert.match(odds, new RegExp(`${Math.round(packs.boosterRules.foil.chance * 1000) / 10}%`));
  assert.equal(shop.oddsLine(shopJson.items.find((item) => item.kind === SHEET)), null, "a direct item has no odds");
});

// ---- Saves ---------------------------------------------------------------------------------------------

test("the transfer code round-trips claimed series and receipts; an older record still loads", async () => {
  const series = firstSeries(fresh()).id;
  const state = shop.buy(fileSeries(rich(), series), "foil-sheet", { id: "rt", at: "2026-12-11T12:00:00Z" }).state;
  const parsed = await parseCode(await exportCode(state));
  assert.deepEqual(parsed.claimedSeries, state.claimedSeries);
  assert.deepEqual(parsed.purchases, state.purchases);
  const older = normalizeState({ schema: 1, profileId: "old", merit: 300, curveRevision: 1, opened: [], wallet: { [TICKET]: 2 } });
  assert.deepEqual(older.claimedSeries, []);
  assert.deepEqual(older.purchases, []);
  assert.equal(older.curveRevision, 1, "the record is on the older level curve");
  // It moves once to today's track: never lower, and never with more lifetime Merit than it had.
  const settled = economy.settle(older).state;
  assert.equal(economy.lifetimeMerit(settled), 300, "an older record neither loses nor gains Merit");
  assert.ok(economy.levelOf(settled) >= 2, "the level it held on the older curve is kept");
  assert.equal(settled.curveRevision, packs.levelTrack.curveRevision);
});

test("every new record is listed in the save manifest", () => {
  const listed = new Set(SAVE_RECORDS.map((spec) => `${spec.area}:${spec.name}`));
  for (const name of ["local:paper-fu-celebrated-series-v1", "visit:paper-fu-collection-filter", "visit:paper-fu-pack-counter-series"]) assert.ok(listed.has(name), name);
});

import { packReveal } from "../../app/collection/pack-reveal.ts";
test("the pack that completes an already-claimed series shows no wallet reward it does not pay", () => {
  const series = firstSeries(fresh()).id;
  const last = seriesCards(series).at(-1);
  const almost = fileSeries(fresh(), series, 1);
  const paidNow = economy.claimCard(almost, last).state;
  assert.ok(packReveal(paidNow, series, [last], [], almost.claimedSeries).completion.rewards.some((reward) => reward.kind === SHEET), "a first completion shows its Foil Sheets");

  const preClaimed = { ...almost, claimedSeries: [...(almost.claimedSeries ?? []), series] };
  const after = economy.claimCard(preClaimed, last).state;
  assert.equal(after.wallet[SHEET] ?? 0, preClaimed.wallet[SHEET] ?? 0, "nothing is paid twice");
  const { completion } = packReveal(after, series, [last], [], preClaimed.claimedSeries);
  assert.ok(completion, "the series is still complete");
  assert.ok(!completion.rewards.some((reward) => reward.kind === SHEET), "no Foil Sheet certificate for a reward that was not paid");
});

test("the ownership filter is one value for the visit: the Series tab and its open sheet never drift apart", async () => {
  const { saveKey, setSaveBackend, resetSaveBackends } = await import("../../app/platform/save-store.ts");
  const visit = new Map();
  setSaveBackend("visit", () => ({ get length() { return visit.size; }, key: (index) => [...visit.keys()][index] ?? null, getItem: (key) => visit.get(key) ?? null, setItem: (key, value) => { visit.set(key, String(value)); }, removeItem: (key) => { visit.delete(key); } }));
  const filter = await import("../../app/collection/collection-filter.ts");
  assert.equal(typeof filter.subscribeOwnershipFilter, "function", "every view of the filter can follow a change made in another");
  const seen = [];
  const stop = filter.subscribeOwnershipFilter(() => seen.push(filter.currentOwnershipFilter()));
  filter.chooseOwnershipFilter("foil");
  assert.deepEqual(seen, ["foil"], "the preview behind the sheet hears the sheet's choice");
  assert.equal(filter.currentOwnershipFilter(), "foil");
  assert.equal(visit.get(saveKey("paper-fu-collection-filter")), "foil", "kept for the visit as the bare id, the same bytes as before");
  stop();
  filter.chooseOwnershipFilter("all");
  assert.deepEqual(seen, ["foil"]);
  resetSaveBackends();
  assert.match(readFileSync(new URL("../../app/collection/collection-filter.ts", import.meta.url), "utf8"), /useSyncExternalStore\(subscribeOwnershipFilter, currentOwnershipFilter/);
});
