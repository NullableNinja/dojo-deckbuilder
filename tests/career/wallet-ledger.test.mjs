// The wallet ledger (engine/economy/collection.mjs): Booster Tickets, Ticket Stubs and Foil Sheets are kept as earned and spent
// totals per source (a device, the shared starter grant, a career saved before the ledger), and copies of a career merge
// by the larger total of each source. The balance is what was earned less what was spent, so a merge never brings a
// spent ticket back, never adds a fresh device's starter grant to the account, and never adds the same copy twice.
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, createCareerStore, crc32, economy, exportCode } from "../../app/career/career.ts";
import { isNewerCareer, mergeCareerRecords } from "../../app/platform/cloud-sync.ts";
import { shop } from "../../app/collection/shop.ts";

const TICKET = "booster-ticket";
const SHEET = economy.foilCurrency;
const newCareer = (profileId, rngSeed = 5) => economy.migrateToOneCollection(economy.newCareer({ profileId, createdAt: "2026-12-01T00:00:00Z", rngSeed })).state;
const record = (state) => JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
const fromRecord = (text) => JSON.parse(text).data;
let grants = 0;
/** Earn tickets (and sheets) the way the game pays them: a grant, filed once. */
const earn = (state, tickets, sheets = 0) => economy.grantRewards(state, { receiptId: `grant-${(grants += 1)}`, mode: "event", rewards: [{ kind: TICKET, count: tickets }, ...(sheets ? [{ kind: SHEET, count: sheets }] : [])] }).state;
const openSeries = (state) => economy.seriesStatus(state).find((series) => series.unlocked && !series.complete).id;
/**
 * Each device opens its own series first, so two devices' packs are different packs, each with its own ticket. (Two
 * copies opening the same pack is one pack, charged once: tests/career/spend-idempotency.test.mjs, SP-1.)
 */
const DEVICE_SERIES = { a: 0, b: 1, c: 2, phone: 0, laptop: 1 };
const deviceSeries = (state) => {
  const open = economy.seriesStatus(state).filter((series) => series.unlocked && !series.complete);
  return open[(DEVICE_SERIES[state.ledgerSource] ?? 0) % open.length].id;
};
function spend(state, tickets) {
  let next = state;
  for (let pack = 0; pack < tickets; pack += 1) {
    const opened = economy.openBooster(next, deviceSeries(next));
    assert.equal(opened.error, null);
    next = opened.state;
  }
  return next;
}
/** A device's copy: its own ledger source, as the career store stamps it. */
const onDevice = (state, source) => ({ ...state, ledgerSource: source });

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

test("tickets spent on this device stay spent after a cloud sync (no refill from the cloud's older copy)", () => {
  const base = onDevice(earn(newCareer("p1"), 5), "phone");
  const cloud = record(base);
  const tickets = base.wallet[TICKET];
  const local = spend(base, tickets);
  assert.equal(local.wallet[TICKET], 0);
  const merged = fromRecord(mergeCareerRecords(record(local), cloud, "phone"));
  assert.equal(merged.wallet[TICKET], 0, "the opened packs' tickets do not come back");
  assert.equal(merged.packHistory.length, local.packHistory.length);
});

test("Foil Sheets spent on a device stay spent after a merge", () => {
  const base = onDevice(earn(newCareer("p1"), 0, 2), "phone");
  const drawn = economy.drawFoil(economy.drawFoil(base).state).state;
  assert.equal(drawn.wallet[SHEET], 0);
  assert.equal(economy.mergeCareers(base, drawn).wallet[SHEET], 0);
  assert.equal(economy.mergeCareers(drawn, base).wallet[SHEET], 0);
});

test("tickets earned on two devices at the same time add up", () => {
  const base = earn(newCareer("p1"), 1);
  const phone = earn(onDevice(base, "phone"), 2);
  const laptop = earn(onDevice(base, "laptop"), 3);
  const merged = economy.mergeCareers(phone, laptop);
  assert.equal(merged.wallet[TICKET], base.wallet[TICKET] + 5);
});

test("a fresh device signing in does not add its starter ticket to the account", () => {
  let cloud = onDevice(earn(newCareer("account"), 2), "phone");
  const start = cloud.wallet[TICKET];
  for (let device = 0; device < 3; device += 1) {
    const fresh = onDevice(newCareer(`fresh-${device}`, 10 + device), `device-${device}`);
    cloud = fromRecord(mergeCareerRecords(record(fresh), record(cloud), `device-${device}`));
  }
  assert.equal(cloud.wallet[TICKET], start, "each fresh device's starter grant is the same grant the account already holds");
});

test("importing the same Dojo Record code again adds nothing more", async () => {
  const other = onDevice(earn(newCareer("friend", 9), 3, 2), "friend-phone");
  const code = await exportCode(other);
  const store = createCareerStore({ storage: () => memoryStorage(), now: () => new Date("2026-12-01T12:00:00Z"), random: () => 0.42 });
  const before = store.get().state.wallet;
  await store.importCode(code);
  const once = store.get().state.wallet;
  assert.equal(once[TICKET], before[TICKET] + 3, "another career's own earnings are added once");
  assert.equal(once[SHEET] ?? 0, (before[SHEET] ?? 0) + 2);
  await store.importCode(code);
  await store.importCode(code);
  assert.deepEqual(store.get().state.wallet, once, "the same copy merged again changes nothing");
});

test("the career store books its own wallet changes under this device's source, kept across page loads, and each receipt and pack under its own", () => {
  const storage = memoryStorage();
  const PACK = shop.items.find((item) => item.kind === TICKET);
  // Shop balance for two purchases: a purchase's item is this device's own wallet change.
  const funded = { ...newCareer("p1"), merit: Math.ceil((PACK.price * 2) / shop.currency.perMerit) };
  storage.setItem(CAREER_KEY, record(economy.settle(funded).state));
  const store = createCareerStore({ storage: () => storage, now: () => new Date("2026-12-01T12:00:00Z"), random: () => 0.42 });
  store.grantRewards({ receiptId: "event-1", mode: "event", rewards: [{ kind: TICKET, count: 2 }] });
  store.openBooster(openSeries(store.get().state));
  assert.equal(store.buy(PACK.id, shop).error ?? null, null);
  const saved = fromRecord(storage.getItem(CAREER_KEY));
  assert.equal(saved.ledgerSource, undefined, "the source is this device's, never written into the travelling record");
  const deviceSources = (ledger) => Object.keys(ledger).filter((source) => source !== "starter" && !source.startsWith("receipt:") && !source.startsWith("milestone:"));
  const receiptSources = (ledger) => Object.keys(ledger).filter((source) => source.startsWith("receipt:"));
  const device = deviceSources(saved.ledger);
  assert.equal(device.length, 1, "the purchase's tickets are booked to this device's source");
  assert.equal(receiptSources(saved.ledger).length, 2, "the grant books to its receipt, the pack's ticket to the pack's");
  const reloaded = createCareerStore({ storage: () => storage, now: () => new Date("2026-12-01T13:00:00Z"), random: () => 0.9 });
  reloaded.grantRewards({ receiptId: "event-2", mode: "event", rewards: [{ kind: TICKET, count: 1 }] });
  reloaded.openBooster(openSeries(reloaded.get().state));
  assert.equal(reloaded.buy(PACK.id, shop).error ?? null, null);
  const after = fromRecord(storage.getItem(CAREER_KEY)).ledger;
  assert.deepEqual(deviceSources(after), device, "the same device source after a page load");
  assert.equal(receiptSources(after).length, 4, "a second receipt and a second pack, each its own source");
});

test("a career saved before the ledger keeps its balance, and two copies of it do not double", () => {
  const legacy = (state) => { const { ledger, ...rest } = state; return rest; };
  const saved = legacy(earn(newCareer("old"), 4));
  const balance = saved.wallet[TICKET];
  assert.equal(economy.mergeCareers(saved, saved).wallet[TICKET], balance);
  const fresh = onDevice(newCareer("fresh", 12), "new-phone");
  assert.equal(fromRecord(mergeCareerRecords(record(fresh), record(saved), "new-phone")).wallet[TICKET], balance, "a fresh device adds nothing to an old account");
  const spentHere = spend(onDevice(economy.settle(saved).state, "phone"), 2);
  assert.equal(economy.mergeCareers(spentHere, saved).wallet[TICKET], balance - 2, "spending after the move stays spent");
});

// ---- Careers saved before the ledger: what a player holds today is the baseline, nothing is clawed back ---------------

const beforeLedger = (state) => { const { ledger, ...rest } = state; return rest; };

test("an old career's whole balance is its baseline: two different old careers still add up in full", () => {
  const mine = beforeLedger(spend(earn(newCareer("mine"), 3), 1));
  const theirs = beforeLedger(spend(earn(newCareer("theirs", 7), 2), 3));
  assert.equal(economy.settle(mine).state.wallet[TICKET], mine.wallet[TICKET], "opening the ledger changes nothing");
  assert.equal(economy.mergeCareers(mine, theirs).wallet[TICKET], mine.wallet[TICKET] + theirs.wallet[TICKET]);
});

test("an old career signing in on a second device keeps every ticket and adds none", () => {
  const old = beforeLedger(earn(newCareer("old"), 4));
  const fresh = onDevice(newCareer("second", 21), "second-device");
  const cloud = fromRecord(mergeCareerRecords(record(old), record(fresh), "first-device"));
  const second = fromRecord(mergeCareerRecords(record(fresh), record(cloud), "second-device"));
  assert.equal(cloud.wallet[TICKET], old.wallet[TICKET]);
  assert.equal(second.wallet[TICKET], old.wallet[TICKET]);
  assert.equal(fromRecord(mergeCareerRecords(record(second), record(cloud), "second-device")).wallet[TICKET], old.wallet[TICKET], "syncing again changes nothing");
});

test("an old career's Dojo Record code imported twice adds its tickets once", async () => {
  const old = beforeLedger(earn(newCareer("friend-old", 9), 3));
  const code = await exportCode(old);
  const store = createCareerStore({ storage: () => memoryStorage(), now: () => new Date("2026-12-01T12:00:00Z"), random: () => 0.42 });
  await store.importCode(code);
  const once = store.get().state.wallet[TICKET];
  await store.importCode(code);
  assert.equal(store.get().state.wallet[TICKET], once);
});

test("an old device that was offline syncs later: its own earnings are kept, the cloud's spends stay spent", () => {
  const old = beforeLedger(earn(newCareer("offline"), 4));
  const cloud = spend(onDevice(economy.settle(old).state, "phone"), 2);
  const offline = beforeLedger(earn(old, 3));
  const merged = fromRecord(mergeCareerRecords(record(offline), record(cloud), "tablet"));
  assert.equal(merged.wallet[TICKET], old.wallet[TICKET] + 3 - 2);
  assert.equal(fromRecord(mergeCareerRecords(record(cloud), record(merged), "phone")).wallet[TICKET], merged.wallet[TICKET], "the other device agrees after its next sync");
});

// ---- Builds from before the ledger ------------------------------------------------------------------------------------
// A build from before the ledger reads a career, drops the ledger it does not know and uploads it. The next ledger
// build would then open a fresh baseline from that copy and count the device's earnings twice. So a ledger career is
// written with a schema a pre-ledger build reads as newer: its guard stops it ("Reload this page to keep syncing").

/** The career schema of the last build without the wallet ledger. */
const PRE_LEDGER_SCHEMA = 2;
/** What a pre-ledger build makes of a ledger career it reads and stores again. */
const throughPreLedgerBuild = (state) => { const { ledger, claimedGrants, ...rest } = state; return { ...rest, schema: PRE_LEDGER_SCHEMA }; };

test("a ledger career is written with a schema a pre-ledger build treats as newer, so its sync stops", () => {
  const career = earn(newCareer("mixed"), 2);
  assert.ok(career.schema > PRE_LEDGER_SCHEMA);
  assert.equal(isNewerCareer(record(career), PRE_LEDGER_SCHEMA), true, "the old build's guard refuses it");
  assert.equal(isNewerCareer(record(career)), false, "this build reads it");
  const storage = memoryStorage();
  createCareerStore({ storage: () => storage, now: () => new Date("2026-12-01T12:00:00Z"), random: () => 0.42 }).grantRewards({ receiptId: "e", mode: "event", rewards: [{ kind: TICKET, count: 1 }] });
  assert.ok(fromRecord(storage.getItem(CAREER_KEY)).schema > PRE_LEDGER_SCHEMA, "what the store writes is marked too");
});

test("mixed builds never count a device's earnings twice: desktop earns 3, the old phone stops, the desktop still holds 10 + 3", () => {
  const start = earn(newCareer("mixed-2"), 10 - newCareer("mixed-2").wallet[TICKET]);
  const cloud = record(onDevice(start, "desktop"));
  assert.equal(start.wallet[TICKET], 10);
  const desktop = earn(onDevice(start, "desktop"), 3);
  const uploaded = fromRecord(mergeCareerRecords(record(desktop), cloud, "desktop"));
  assert.equal(uploaded.wallet[TICKET], 13);
  // The old phone's guard refuses the uploaded career, so it uploads nothing and the cloud keeps the desktop's copy.
  assert.equal(isNewerCareer(record(uploaded), PRE_LEDGER_SCHEMA), true);
  const again = fromRecord(mergeCareerRecords(record(desktop), record(uploaded), "desktop"));
  assert.equal(again.wallet[TICKET], 13);
  // What the guard prevents: had the old phone stored and uploaded its stripped copy, the desktop's earnings would count
  // again on top of the stripped copy's baseline.
  const stripped = throughPreLedgerBuild(uploaded);
  assert.ok(fromRecord(mergeCareerRecords(record(desktop), record(stripped), "desktop")).wallet[TICKET] > 13);
});

// ---- Merge properties ------------------------------------------------------------------------------------------------

/** A small seeded generator (mulberry32), so every run checks the same histories. */
function rng(seed) {
  let value = seed >>> 0;
  return () => { value = (value + 0x6d2b79f5) >>> 0; let t = value; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
/** Three devices play from one base: each step earns or spends on one device, or syncs one device with another. */
function histories(seed) {
  const random = rng(seed);
  const base = earn(newCareer("prop", seed), 2);
  const devices = ["a", "b", "c"].map((source) => onDevice(base, source));
  let earned = 0, spent = 0;
  for (let step = 0; step < 14; step += 1) {
    const at = Math.floor(random() * devices.length);
    const roll = random();
    if (roll < 0.4) { const count = 1 + Math.floor(random() * 3); devices[at] = earn(devices[at], count); earned += count; }
    else if (roll < 0.75) { if (devices[at].wallet[TICKET] > 0) { devices[at] = spend(devices[at], 1); spent += 1; } }
    else { const other = (at + 1 + Math.floor(random() * 2)) % devices.length; devices[at] = onDevice(economy.mergeCareers(devices[at], devices[other]), devices[at].ledgerSource); }
  }
  return { devices, expected: base.wallet[TICKET] + earned - spent };
}
const walletOf = (state) => ({ tickets: state.wallet[TICKET] ?? 0, ledger: state.ledger });
/** The ledger's own ticket balance: below zero when two devices spent the same tickets before they met (a debt). */
const ledgerTickets = (ledger) => Object.values(ledger).reduce((sum, entry) => sum + (entry.earned[TICKET] ?? 0) - (entry.spent[TICKET] ?? 0), 0);

test("tickets two devices both spent before they met stay owed: the next earnings pay the debt, nothing is minted", () => {
  const base = earn(newCareer("p1"), 2);
  const held = base.wallet[TICKET];
  const phone = spend(onDevice(base, "phone"), held);
  const laptop = spend(onDevice(base, "laptop"), held);
  const merged = onDevice(economy.mergeCareers(phone, laptop), "phone");
  assert.equal(merged.wallet[TICKET], 0);
  assert.equal(ledgerTickets(merged.ledger), -held);
  const paid = earn(merged, held + 1);
  assert.equal(paid.wallet[TICKET], 1, "the debt is paid off first");
  assert.equal(economy.mergeCareers(paid, laptop).wallet[TICKET], 1);
});

test("merging is commutative, associative and idempotent, and the balance is everything earned less everything spent", () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const { devices: [a, b, c], expected } = histories(seed);
    const all = economy.mergeCareers(economy.mergeCareers(a, b), c);
    assert.equal(ledgerTickets(all.ledger), expected, `seed ${seed}: no spent ticket comes back and no earned ticket is lost`);
    assert.equal(all.wallet[TICKET], Math.max(0, expected), `seed ${seed}: a debt shows as an empty wallet`);
    assert.deepEqual(walletOf(economy.mergeCareers(a, b)), walletOf(economy.mergeCareers(b, a)), `seed ${seed}: commutative`);
    assert.deepEqual(walletOf(all), walletOf(economy.mergeCareers(a, economy.mergeCareers(b, c))), `seed ${seed}: associative`);
    assert.deepEqual(walletOf(economy.mergeCareers(all, all)), walletOf(all), `seed ${seed}: idempotent`);
    assert.deepEqual(walletOf(economy.mergeCareers(all, a)), walletOf(all), `seed ${seed}: an older copy adds nothing`);
  }
});
