// The can't-fail sweep of the reward doors (bug hunt, Dec 2026, the lead's brief): every place that grants Merit,
// currency or cards must grant the same thing once, however it arrives again:
//   (a) a reload: the career store is rebuilt from storage and the same filing is made again;
//   (b) a two-device merge: the same receipt is filed on two devices' copies of one career, which then merge;
//   (c) a replay: the same receipt is filed twice on one copy.
// Each grant door is one row of GRANTS. A row whose case fails today is a finding (docs/qa/bug-hunt-2026-12.md): its
// test still runs, marked `todo` with the finding's id, so it reports without failing the suite until it is fixed.
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, createCareerStore, crc32, economy } from "../../app/career/career.ts";

const DAY = "2026-12-11";
const AT = `${DAY}T10:00:00.000Z`;
const TICKET = "booster-ticket";
const STUB = "ticket-stub";
const SHEET = economy.foilCurrency;
const fresh = () => economy.settle(economy.newCareer({ profileId: "sweep", createdAt: "2026-12-01T00:00:00Z", rngSeed: 11 })).state;
const collectible = [...economy.boosters[0].cards.map((card) => card.catalogId)];
const unowned = (state) => collectible.find((id) => !economy.ownedCards(state).has(id));

/** Everything a grant can give, in one comparable shape. */
const holdings = (state) => ({
  lifetimeMerit: state.merit + (Number(state.meritOnly) || 0),
  tickets: state.wallet[TICKET] ?? 0,
  stubs: state.wallet[STUB] ?? 0,
  sheets: state.wallet[SHEET] ?? 0,
  cards: economy.ownedCards(state).size,
  foils: (state.foils ?? []).length,
});

/**
 * One row per grant door: `engine(state)` files the grant on a career state (the same receipt every time it is
 * called), `store(store)` files it through the career store, `findings` names the cases that fail today.
 */
const GRANTS = [
  { name: "a finished match (fileResult)", engine: (state) => economy.applyMatchResult(state, { matchId: "sweep-match", mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 1, opponents: 1, day: DAY, at: AT }).state,
    store: (store) => store.fileResult({ matchId: "sweep-match", mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 1, opponents: 1 }) },
  { name: "a Ladder run (recordFieldTestRun)", engine: (state) => economy.applyFieldTestRun(state, { runId: "sweep-run", floorsCleared: 4, passed: true, foughtShare: 1, day: DAY, at: AT }).state,
    store: (store) => store.recordFieldTestRun({ runId: "sweep-run", floorsCleared: 4, passed: true, foughtShare: 1 }) },
  { name: "a sparring sheet (recordSparringSheet)", engine: (state) => economy.applySparringSheet(state, { sheetId: "sweep-sheet", reports: [{ won: true }, { won: false }], day: DAY, at: AT }).state,
    store: (store) => store.recordSparringSheet({ sheetId: "sweep-sheet", reports: [{ won: true }, { won: false }] }) },
  { name: "a Quarterly Review week (recordWeeklyBoss)", engine: (state) => economy.applyWeeklyBoss(state, { week: "2026-W50", damage: 150, at: AT }).state,
    store: (store) => store.recordWeeklyBoss({ week: "2026-W50", damage: 150 }) },
  { name: "a Job Board contract (recordContract)", engine: (state) => economy.applyJobBoard(state, { day: DAY, contractId: "job-10", tier: "hazardous", at: AT }).state,
    store: (store) => store.recordContract({ day: DAY, contractId: "job-10", tier: "hazardous" }) },
  { name: "a punch card (recordPunchCard)", engine: (state) => economy.applyPunchCard(state, { card: 1, at: AT }).state,
    store: (store) => store.recordPunchCard(1) },
  { name: "an event's rewards (grantRewards)", engine: (state) => economy.grantRewards(state, { receiptId: "story:sweep", mode: "story-mode", rewards: [{ kind: TICKET, count: 2 }, { kind: SHEET, count: 1 }, { kind: "merit", count: 40 }], at: AT }).state,
    store: (store) => store.grantRewards({ receiptId: "story:sweep", mode: "story-mode", rewards: [{ kind: TICKET, count: 2 }, { kind: SHEET, count: 1 }, { kind: "merit", count: 40 }] }) },
  { name: "an idea's pay (fileIdeaPay, through grantRewards)", engine: (state) => economy.grantRewards(state, { receiptId: "pool:sweep", mode: "idea:office-pool", rewards: [{ kind: "merit", count: 300 }], at: AT }).state,
    store: (store) => store.fileIdeaPay("office-pool", "pool:sweep", { perfect: true }) },
  { name: "one card outside a booster (claimCard)", engine: (state) => { const id = unowned(fresh()); const claimed = economy.claimCard(state, id); return claimed.error ? state : claimed.state; },
    store: (store) => store.claimCard(unowned(fresh())) },
  { name: "the level track's milestones (settle)", engine: (state) => economy.settle({ ...state, merit: Math.max(state.merit, economy.levels.find((entry) => entry.level === 6).meritTotal) }).state,
    store: null },
];

/**
 * The findings this sweep reported: the cases that fail today, by row name and case. RS-1: a receipt's own wallet
 * items (tickets, stubs, Foil Sheets) are booked to the filing device's ledger source, so two devices that file the
 * same receipt each book it and a merge adds both (Merit does not double: it merges as a pair). docs/qa/bug-hunt-2026-12.md.
 */
const RS1 = "RS-1: a receipt's wallet items double on a two-device merge (not fixed yet)";
const FINDINGS = Object.fromEntries([
  "a finished match (fileResult)", "a Ladder run (recordFieldTestRun)", "a Quarterly Review week (recordWeeklyBoss)",
  "a Job Board contract (recordContract)", "a punch card (recordPunchCard)", "an event's rewards (grantRewards)",
].map((name) => [`${name} / merge`, RS1]));
const finding = (name, kase) => FINDINGS[`${name} / ${kase}`];

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = (storage, source) => {
  const store = createCareerStore({ storage: () => storage, now: () => new Date(AT), random: () => 0.42 });
  if (source) store.get();
  return store;
};

for (const grant of GRANTS) {
  test(`${grant.name}: a replay of the same receipt grants nothing more`, { todo: finding(grant.name, "replay") }, () => {
    const once = grant.engine(fresh());
    assert.deepEqual(holdings(grant.engine(once)), holdings(once));
  });

  test(`${grant.name}: filed on two devices' copies of one career, a merge grants it once`, { todo: finding(grant.name, "merge") }, () => {
    const base = fresh();
    const phone = grant.engine({ ...base, ledgerSource: "phone" });
    const laptop = grant.engine({ ...base, ledgerSource: "laptop" });
    const expected = holdings(phone);
    assert.deepEqual(holdings(economy.mergeCareers(phone, laptop, { source: "phone" })), expected, "the phone merges the laptop's copy");
    assert.deepEqual(holdings(economy.mergeCareers(laptop, phone, { source: "laptop" })), expected, "the laptop merges the phone's copy");
  });

  if (grant.store) test(`${grant.name}: filed again after a reload grants nothing more`, { todo: finding(grant.name, "reload") }, () => {
    const storage = memoryStorage();
    storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(fresh())), data: fresh() }));
    const before = holdings(storeOn(storage).get().state);
    grant.store(storeOn(storage));
    const first = holdings(storeOn(storage).get().state);
    assert.notDeepEqual(first, before, "the first filing grants something (the case is not vacuous)");
    grant.store(storeOn(storage));
    assert.deepEqual(holdings(storeOn(storage).get().state), first);
  });
}
