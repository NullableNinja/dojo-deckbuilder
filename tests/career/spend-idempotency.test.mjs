// The can't-fail sweep of the spend doors (bug hunt, Dec 2026, the lead's brief; the twin of reward-idempotency.test.mjs):
// every place that spends a Booster Ticket, a Foil Sheet, a Ticket Stub, shop balance or a Gold Star must charge it once
// and keep what it bought, however the spend arrives again:
//   (a) a reload: the store is rebuilt from storage after the spend;
//   (b) a two-device merge: one copy spent and the other did not, or both copies made the same spend;
//   (c) a replay: the same receipt is filed twice on one copy.
// Each case that failed when the sweep ran was a finding (docs/qa/bug-hunt-2026-12.md SP-1 to SP-3); all are fixed now.
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, createCareerStore, crc32, economy } from "../../app/career/career.ts";
import { choiceLevels, trackLevels } from "../../app/forge/track-ladder.ts";
import { shop } from "../../app/collection/shop.ts";
import { mergeSaves } from "../../app/platform/cloud-sync.ts";
import { cleanWorkshop, emptyWorkshop, fileTrackLevel, forStorage, grantStamps, refinableCards, refineCard, returnSpend, stampWallet, trackLevel, UPGRADE_RULES } from "../../app/forge/workshop.ts";

const DAY = "2026-12-11";
const AT = `${DAY}T10:00:00.000Z`;
const LATER = `${DAY}T11:00:00.000Z`;
const TICKET = "booster-ticket";
const STUB = "ticket-stub";
const SHEET = economy.foilCurrency;
const STUB_RATE = economy.packs.earnRules.currencies.find((currency) => currency.id === STUB).exchangeRate;

/** A settled career with room to spend: tickets, Foil Sheets, a stub short of an exchange, and shop balance. */
const funded = () => {
  const started = economy.settle(economy.newCareer({ profileId: "sweep", createdAt: "2026-12-01T00:00:00Z", rngSeed: 11 })).state;
  const granted = economy.grantRewards(started, { receiptId: "sweep:funds", mode: "story-mode", rewards: [{ kind: TICKET, count: 2 }, { kind: SHEET, count: 2 }, { kind: STUB, count: STUB_RATE - 1 }], at: AT }).state;
  const priced = Math.max(...shop.items.map((item) => item.price)) * 4;
  return economy.settle({ ...granted, merit: Math.ceil(priced / shop.currency.perMerit) }).state;
};
const onDevice = (state, ledgerSource) => ({ ...state, ledgerSource });
const openSeries = (state) => economy.seriesStatus(state).find((series) => series.unlocked && !series.complete).id;
const PACK = shop.items.find((item) => item.kind === TICKET);

/** Everything a spend can take or give, in one comparable shape. */
const holdings = (state) => ({
  tickets: state.wallet[TICKET] ?? 0,
  stubs: state.wallet[STUB] ?? 0,
  sheets: state.wallet[SHEET] ?? 0,
  cards: economy.ownedCards(state).size,
  foils: (state.foils ?? []).length,
  packsOpened: state.packHistory.length,
  purchases: (state.purchases ?? []).length,
  shopLeft: shop.balance(state).left,
});

/**
 * One row per career spend door: `engine(state)` makes the spend on a career state (the same spend every time it is
 * called on the same state), `store(store)` makes it through the career store.
 */
const SPENDS = [
  { name: "opening a booster (openBooster)", engine: (state) => economy.openBooster(state, openSeries(state), AT).state,
    store: (store) => store.openBooster(openSeries(store.get().state)) },
  { name: "drawing a foil (drawFoil)", engine: (state) => economy.drawFoil(state, AT).state,
    store: (store) => store.drawFoil() },
  { name: "buying from the Supply Cabinet (shop.buy)", engine: (state) => shop.buy(state, PACK.id, { id: "sweep-receipt", at: AT }).state,
    store: (store) => store.buy(PACK.id, shop) },
  { name: "exchanging Ticket Stubs (settle)", engine: (state) => economy.grantRewards(state, { receiptId: "sweep:stub", mode: "story-mode", rewards: [{ kind: STUB, count: 1 }], at: AT }).state,
    store: (store) => store.grantRewards({ receiptId: "sweep:stub", mode: "story-mode", rewards: [{ kind: STUB, count: 1 }] }) },
];


function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = (storage) => createCareerStore({ storage: () => storage, now: () => new Date(AT), random: () => 0.42 });

for (const spend of SPENDS) {
  test(`${spend.name}: a spend on one copy is kept by a merge with an untouched copy`, () => {
    const base = funded();
    const phone = spend.engine(onDevice(base, "phone"));
    const laptop = onDevice(base, "laptop");
    const expected = holdings(phone);
    assert.notDeepEqual(expected, holdings(base), "the spend changes something (the case is not vacuous)");
    assert.deepEqual(holdings(economy.mergeCareers(phone, laptop, { source: "phone" })), expected, "the phone merges the laptop's copy");
    assert.deepEqual(holdings(economy.mergeCareers(laptop, phone, { source: "laptop" })), expected, "the laptop merges the phone's copy");
  });

  test(`${spend.name}: a spend after a reload is kept, neither refunded nor charged again`, () => {
    const storage = memoryStorage();
    storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(funded())), data: funded() }));
    const before = holdings(storeOn(storage).get().state);
    const spender = storeOn(storage);
    spend.store(spender);
    const spent = holdings(spender.get().state);
    assert.notDeepEqual(spent, before, "the spend changes something (the case is not vacuous)");
    assert.deepEqual(holdings(storeOn(storage).get().state), spent, "a rebuilt store reads the spend");
    assert.deepEqual(holdings(storeOn(storage).get().state), spent, "and a second rebuild changes nothing");
  });
}

// Both copies make the same spend (SP-1): a pack or foil draw is rolled from (seed, pack serial), so two offline copies
// get the same cards, which merge to one pack; it must cost one ticket or sheet.
for (const spend of SPENDS.slice(0, 2)) {
  test(`${spend.name}: made on two copies of one career, a merge charges it once`, () => {
    const base = funded();
    const phone = spend.engine(onDevice(base, "phone"));
    const laptop = spend.engine(onDevice(base, "laptop"));
    const expected = holdings(phone);
    assert.deepEqual(holdings(economy.mergeCareers(phone, laptop, { source: "phone" })), expected, "the phone merges the laptop's copy");
    assert.deepEqual(holdings(economy.mergeCareers(laptop, phone, { source: "laptop" })), expected, "the laptop merges the phone's copy");
  });
}

test("opening different packs on two copies charges each its own ticket and keeps both packs", () => {
  const base = funded();
  const [first, second] = economy.seriesStatus(base).filter((series) => series.unlocked && !series.complete).map((series) => series.id);
  const phone = economy.openBooster(onDevice(base, "phone"), first, AT).state;
  const laptop = economy.openBooster(onDevice(base, "laptop"), second, AT).state;
  for (const merged of [economy.mergeCareers(phone, laptop, { source: "phone" }), economy.mergeCareers(laptop, phone, { source: "laptop" })]) {
    assert.equal(holdings(merged).tickets, holdings(base).tickets - 2);
    assert.equal(holdings(merged).packsOpened, 2);
    assert.equal(holdings(merged).cards, holdings(phone).cards + holdings(laptop).cards - holdings(base).cards);
  }
});

test("two purchases on two copies both stand: each charged once, each item paid once", () => {
  const base = funded();
  const phone = shop.buy(onDevice(base, "phone"), PACK.id, { id: "sweep-phone", at: AT }).state;
  const laptop = shop.buy(onDevice(base, "laptop"), PACK.id, { id: "sweep-laptop", at: LATER }).state;
  for (const merged of [economy.mergeCareers(phone, laptop, { source: "phone" }), economy.mergeCareers(laptop, phone, { source: "laptop" })]) {
    assert.equal(holdings(merged).purchases, 2);
    assert.equal(holdings(merged).shopLeft, holdings(base).shopLeft - 2 * PACK.price);
    assert.equal(holdings(merged).tickets, holdings(base).tickets + 2 * PACK.count);
  }
});

test("a purchase replayed with the same receipt is refused and charges nothing more", () => {
  const once = shop.buy(funded(), PACK.id, { id: "sweep-receipt", at: AT });
  const again = shop.buy(once.state, PACK.id, { id: "sweep-receipt", at: AT });
  assert.equal(again.error, "duplicate-receipt");
  assert.deepEqual(holdings(again.state), holdings(once.state));
});

test("Ticket Stubs earned on two copies exchange once per full set on a merge", () => {
  const base = funded();
  const stub = (state, receiptId) => economy.grantRewards(state, { receiptId, mode: "story-mode", rewards: [{ kind: STUB, count: 1 }], at: AT }).state;
  const phone = stub(onDevice(base, "phone"), "sweep:stub-phone");
  const laptop = stub(onDevice(base, "laptop"), "sweep:stub-laptop");
  const earned = holdings(base).stubs + 2;
  const expected = { tickets: holdings(base).tickets + Math.floor(earned / STUB_RATE), stubs: earned % STUB_RATE };
  for (const merged of [economy.mergeCareers(phone, laptop, { source: "phone" }), economy.mergeCareers(laptop, phone, { source: "laptop" })]) {
    assert.deepEqual({ tickets: holdings(merged).tickets, stubs: holdings(merged).stubs }, expected);
  }
});

// ---- Gold Stars (app/forge/workshop.ts): the Workshop record is its own save record, merged by cloud sync ----------
const WORKSHOP = "paper-fu-forge-workshop-v1";
const SEALS = new Set(["bronze", "silver", "gold"]);
const starred = () => grantStamps(emptyWorkshop(), "sweep:stars", 3, AT).workshop;
const FIGHTER = "DDB-CHR-CORE-001";
const REFINABLE = refinableCards()[0].card.catalogId;
const fileLevel = (workshop, visit = "sweep-visit") => fileTrackLevel(workshop, stampWallet(workshop, null), FIGHTER, { seals: SEALS, at: AT, visit });
const refine = (workshop, at = LATER) => refineCard(workshop, stampWallet(workshop, null), REFINABLE, () => true, at, "sweep-visit");
/** What the Workshop holds: the fighter's track level, the refined cards, and the Gold Stars left. */
const workshopHoldings = (workshop) => ({ track: trackLevel(workshop, FIGHTER), refined: workshop.refinements.length, balance: stampWallet(workshop, null).balance });
/** A device's save holding only its Workshop record, changed at `at`. */
const saveOf = (workshop, at) => ({ format: "paper-fu-profile", version: 1, savedAt: at, keys: { [WORKSHOP]: JSON.stringify(forStorage(workshop)) }, stamps: { [WORKSHOP]: at } });
const mergedWorkshop = (local, remote) => cleanWorkshop(JSON.parse(mergeSaves(local, remote).keys[WORKSHOP]));
const stored = (workshop) => cleanWorkshop(JSON.parse(JSON.stringify(forStorage(workshop))));

test("Gold Stars: a spend is kept through a reload, charged once", () => {
  const filed = fileLevel(starred());
  assert.equal(filed.error, null);
  assert.notDeepEqual(workshopHoldings(filed.workshop), workshopHoldings(starred()), "the spend changes something");
  assert.deepEqual(workshopHoldings(stored(filed.workshop)), workshopHoldings(filed.workshop));
  assert.deepEqual(workshopHoldings(stored(stored(filed.workshop))), workshopHoldings(filed.workshop));
});

test("Gold Stars: refining the same card twice is refused and charges nothing more", () => {
  const once = refine(starred());
  const again = refine(once.workshop);
  assert.ok(again.error);
  assert.deepEqual(workshopHoldings(again.workshop), workshopHoldings(once.workshop));
});

test("Gold Stars: a spend on one device is kept by a cloud merge with an untouched copy", () => {
  const untouched = saveOf(starred(), AT);
  const spent = refine(starred()).workshop;
  const phone = saveOf(spent, LATER);
  assert.deepEqual(workshopHoldings(mergedWorkshop(phone, untouched)), workshopHoldings(spent), "the phone merges the cloud's copy");
  assert.deepEqual(workshopHoldings(mergedWorkshop(untouched, phone)), workshopHoldings(spent), "the laptop merges the phone's copy");
});

test("Gold Stars: spends on two devices both stand after a cloud merge (SP-3)", () => {
  const phone = fileLevel(starred()).workshop;
  const laptop = refine(starred()).workshop;
  const expected = { track: workshopHoldings(phone).track, refined: workshopHoldings(laptop).refined, balance: workshopHoldings(starred()).balance - 2 };
  assert.deepEqual(workshopHoldings(mergedWorkshop(saveOf(phone, AT), saveOf(laptop, LATER))), expected, "the phone merges the laptop's later record");
  assert.deepEqual(workshopHoldings(mergedWorkshop(saveOf(laptop, LATER), saveOf(phone, AT))), expected, "the laptop merges the phone's earlier record");
});

test("Gold Stars: the same track level filed on two devices is charged once after a cloud merge", () => {
  const phone = fileLevel(starred()).workshop;
  const laptop = fileLevel(starred()).workshop;
  const expected = workshopHoldings(phone);
  assert.notDeepEqual(expected, workshopHoldings(starred()), "the spend changes something (the case is not vacuous)");
  assert.deepEqual(workshopHoldings(mergedWorkshop(saveOf(phone, AT), saveOf(laptop, LATER))), expected);
  assert.deepEqual(workshopHoldings(mergedWorkshop(saveOf(laptop, LATER), saveOf(phone, AT))), expected);
});

test("Gold Stars: grants from different sources on two devices both stand after a cloud merge", () => {
  const phone = grantStamps(starred(), "sweep:phone-chapter", 2, AT).workshop;
  const laptop = grantStamps(starred(), "sweep:laptop-chapter", 1, LATER).workshop;
  const expected = workshopHoldings(starred()).balance + 3;
  assert.equal(workshopHoldings(mergedWorkshop(saveOf(phone, AT), saveOf(laptop, LATER))).balance, expected);
  assert.equal(workshopHoldings(mergedWorkshop(saveOf(laptop, LATER), saveOf(phone, AT))).balance, expected);
});

// ---- A spend returned in its visit stays returned through a sync (the lead's tombstone decision) -------------------
const RETURNED_AT = `${DAY}T12:00:00.000Z`;
const giveBack = (workshop, kind, target = kind === "track" ? FIGHTER : REFINABLE) => {
  const back = returnSpend(workshop, kind, target, "sweep-visit");
  assert.equal(back.error, null);
  return back.workshop;
};
const RETURNS = [
  { kind: "track", spend: (workshop) => fileLevel(workshop) },
  { kind: "refinement", spend: (workshop) => refine(workshop) },
];

for (const { kind, spend } of RETURNS) {
  test(`Gold Stars: a ${kind} spent, synced, then returned in its visit stays returned after the next sync, the star back`, () => {
    const before = workshopHoldings(starred());
    const spent = spend(starred()).workshop;
    const cloud = saveOf(spent, LATER);
    const synced = mergedWorkshop(saveOf(spent, LATER), cloud);
    assert.notDeepEqual(workshopHoldings(synced), before, "the spend changes something (the case is not vacuous)");
    const returned = giveBack(spent, kind);
    assert.deepEqual(workshopHoldings(returned), before, "the return gives the star back");
    const next = saveOf(returned, RETURNED_AT);
    assert.deepEqual(workshopHoldings(mergedWorkshop(next, cloud)), before, "this device merges the cloud's copy, which still holds the spend");
    assert.deepEqual(workshopHoldings(mergedWorkshop(cloud, next)), before, "the cloud's copy merges this device's");
  });

  test(`Gold Stars: a ${kind} returned on one device is not brought back by another device's copy, in either order`, () => {
    const before = workshopHoldings(starred());
    const spent = spend(starred()).workshop;
    const laptop = saveOf(spent, LATER); // the laptop synced the spend and kept it
    const phone = saveOf(giveBack(spent, kind), RETURNED_AT);
    assert.deepEqual(workshopHoldings(mergedWorkshop(phone, laptop)), before);
    assert.deepEqual(workshopHoldings(mergedWorkshop(laptop, phone)), before);
    const laptopNewer = saveOf(spent, `${DAY}T13:00:00.000Z`); // the laptop's record changed after the phone's return
    assert.deepEqual(workshopHoldings(mergedWorkshop(phone, laptopNewer)), before);
    assert.deepEqual(workshopHoldings(mergedWorkshop(laptopNewer, phone)), before);
  });
}

test("Gold Stars: a level bought again after its return stands after a sync with a copy that held the returned one", () => {
  const spent = fileLevel(starred()).workshop;
  const laptop = saveOf(spent, LATER);
  const rebought = fileTrackLevel(giveBack(spent, "track"), stampWallet(giveBack(spent, "track"), null), FIGHTER, { seals: SEALS, at: `${DAY}T14:00:00.000Z`, visit: "sweep-visit-2" }).workshop;
  const phone = saveOf(rebought, `${DAY}T14:00:00.000Z`);
  const expected = workshopHoldings(spent);
  assert.deepEqual(workshopHoldings(mergedWorkshop(phone, laptop)), expected);
  assert.deepEqual(workshopHoldings(mergedWorkshop(laptop, phone)), expected);
});

test("Gold Stars: a pick stands only while its own level is filed, so a merge that removes a returned level drops it", () => {
  const [specialty, cross] = choiceLevels();
  const filedUpTo = (level) => trackLevels().filter((entry) => entry.level <= level).map((entry) => ({ kind: "track", target: FIGHTER, option: entry.id, at: AT }));
  const stat = (level) => level.choices[0].stat;
  const record = (level) => cleanWorkshop({ ...emptyWorkshop(), spends: filedUpTo(level), specialties: { [FIGHTER]: stat(specialty) }, crossTraining: { [FIGHTER]: stat(cross) } });
  assert.deepEqual([record(cross.level).specialties, record(cross.level).crossTraining], [{ [FIGHTER]: stat(specialty) }, { [FIGHTER]: stat(cross) }], "both levels filed: both picks stand");
  assert.deepEqual([record(cross.level - 1).specialties, record(cross.level - 1).crossTraining], [{ [FIGHTER]: stat(specialty) }, {}], "the Cross-Training level gone: its pick goes, the Specialty stays");
});

test("Gold Stars: a level filed under its old id on one copy and its new id on another is charged once", () => {
  const [oldId, newId] = Object.entries(UPGRADE_RULES.fighterTrack.renamed).find(([, to]) => trackLevels().some((level) => level.id === to));
  const spendOn = (option) => ({ kind: "track", target: FIGHTER, option, at: AT });
  const merged = mergedWorkshop(saveOf({ ...forStorage(starred()), spends: [spendOn(oldId)] }, AT), saveOf({ ...forStorage(starred()), spends: [spendOn(newId)] }, LATER));
  assert.deepEqual(merged.spends.map((spend) => spend.option), [newId]);
});

// ---- The Workshop's list cap keeps the newest entries, never the first --------------------------------------------
const OVER_CAP = 520;
const minuteAfter = (minutes) => new Date(Date.parse(AT) + minutes * 60_000).toISOString();
/** `count` old returned refinements of made-up cards, oldest first, then shuffled so the record is not in time order. */
const oldReturns = (count) => Array.from({ length: count }, (_, index) => ({ kind: "refinement", target: `OLD-${index}`, option: "power", at: minuteAfter(-10_000 + index) })).reverse();

test("Gold Stars: past the cap a record keeps its newest returned spend, so a sync still never brings it back", () => {
  const spent = refine(starred()).workshop;
  const returned = giveBack(spent, "refinement");
  const tombstone = returned.returned.at(-1);
  // The newest tombstone first, then over 512 older ones: a cap that kept the first entries would still hold it, so
  // put it last, where a merge (the newer copy's entries first) can leave it.
  const crowded = { ...forStorage(returned), returned: [...oldReturns(OVER_CAP), tombstone] };
  assert.ok(crowded.returned.length > 512, "the case is over the cap");
  const kept = cleanWorkshop(JSON.parse(JSON.stringify(crowded)));
  assert.ok(kept.returned.some((entry) => entry.target === tombstone.target && entry.at === tombstone.at), "the newest tombstone is kept");
  assert.equal(kept.returned.length, 512);
  const before = workshopHoldings(starred());
  const phone = saveOf(crowded, RETURNED_AT);
  const laptop = saveOf(spent, LATER);
  assert.deepEqual(workshopHoldings(mergedWorkshop(phone, laptop)), before, "the refinement stays returned, the star back");
  assert.deepEqual(workshopHoldings(mergedWorkshop(laptop, phone)), before);
});

test("Gold Stars: past the cap a record keeps its newest spends, in their stored order", () => {
  // Stored oldest first, the way spends are appended: a cap that kept the first 512 would keep the oldest.
  const spends = Array.from({ length: OVER_CAP }, (_, index) => ({ kind: "refinement", target: `CARD-${index}`, option: "power", at: minuteAfter(index) }));
  const kept = cleanWorkshop({ ...emptyWorkshop(), spends }).spends;
  assert.equal(kept.length, 512);
  assert.deepEqual(kept.map((spend) => spend.target), spends.slice(-512).map((spend) => spend.target), "the newest 512, in stored order");
  assert.ok(!kept.some((spend) => spend.target === "CARD-0"), "the oldest is the one left out");
});
