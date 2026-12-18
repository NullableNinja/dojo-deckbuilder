// Lost & Found (app/collection/lost-and-found-pack.ts): the day's pack comes from the real pack opener under a seed of
// the day plus a per-install salt, it is claimed once a day, a refused filing never costs the day, it is off until
// packs.json earnRules.lostAndFound turns it on, and it pays no Merit (scripts/measure/lost-and-found-measure.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { claimSlot, claimedToday, daySeed, filedMatchToday, foundPack, LOST_AND_FOUND_KEY, lostAndFoundGrant, peekRecord, pickedInCareer, picksPerDay, readRecord, todayStatus } from "../../app/collection/lost-and-found-pack.ts";
import { SAVE_RECORDS } from "../../app/platform/save-manifest.ts";
import { measureLostAndFound } from "../../scripts/measure/lost-and-found-measure.mjs";

const economy = loadEconomy();
const fresh = (rngSeed = 7) => economy.newCareer({ profileId: `profile-${rngSeed}`, createdAt: "2026-12-11T09:00:00Z", rngSeed });
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), data }; };
const record = (salt = 11) => ({ version: 1, salt, claimed: null });
const fileInto = (holder) => (card) => { const filed = economy.claimCard(holder.state, card); if (filed.error) return false; holder.state = filed.state; return true; };

test("the earn rule (earnRules.ideas lost-and-found) reads off when missing or off, and on from freeClaimsPerDay", () => {
  const rules = (rule) => ({ ideas: { rules: [{ id: "lost-and-found", ...rule }] } });
  assert.equal(picksPerDay(undefined), 0);
  assert.equal(picksPerDay({}), 0);
  assert.equal(picksPerDay(economy.packs.earnRules), 0, "held off until the wallet-ledger design keeps one offline pick a day (lead, Dec 18)");
  assert.equal(picksPerDay(rules({ enabled: false, freeClaimsPerDay: 1 })), 0);
  assert.equal(picksPerDay(rules({ enabled: true, freeClaimsPerDay: "nope" })), 0);
  assert.equal(picksPerDay(rules({ enabled: true, freeClaimsPerDay: 1 })), 1);
  const shipped = economy.packs.earnRules.ideas.rules.find((rule) => rule.id === "lost-and-found");
  assert.equal(shipped.freeClaimsPerDay, 1, "the value the seeded sim measured: one pick a day");
});

test("the found pack is the real pack opener's, seeded by the day and the install", () => {
  const state = fresh();
  const pack = foundPack(economy, state, "2026-12-12", 11);
  assert.ok(pack, "a fresh career has a series to find");
  const series = economy.seriesStatus(state).find((entry) => entry.id === pack.seriesId);
  assert.ok(series.unlocked && !series.complete);
  const seed = daySeed("2026-12-12", 11);
  const real = economy.openBooster({ ...state, rngSeed: seed, packSerial: 0, wallet: { ...state.wallet, "booster-ticket": 1 } }, pack.seriesId).cards;
  assert.deepEqual([...pack.cards].sort(), [...real].sort(), "the same cards the pack opener draws for that seed");
  assert.ok(pack.cards.every((card) => !economy.ownedCards(state).has(card)), "only cards the player does not own");
  assert.ok(pack.owner.length > 0);
  assert.deepEqual(foundPack(economy, state, "2026-12-12", 11), pack, "same day and install, same tray");
  assert.equal(state.packSerial, 0, "nothing spent or filed on the real career");
  assert.equal(state.wallet["booster-ticket"] ?? 0, fresh().wallet["booster-ticket"] ?? 0);
});

test("the seed differs per install and per day", () => {
  const state = fresh();
  const trays = new Set(Array.from({ length: 12 }, (_, salt) => JSON.stringify(foundPack(economy, state, "2026-12-12", salt + 1).cards)));
  assert.ok(trays.size >= 10, `12 installs should see (nearly) 12 different trays, saw ${trays.size}`);
  assert.notEqual(daySeed("2026-12-12", 5), daySeed("2026-12-13", 5));
  assert.notEqual(daySeed("2026-12-12", 5), daySeed("2026-12-12", 6));
});

test("one claim a day: the first pick files the card, a second is refused, tomorrow opens again", () => {
  const storage = memory();
  const holder = { state: fresh() };
  const today = foundPack(economy, holder.state, "2026-12-12", 11);
  const first = claimSlot(record(), today, 2, { storage, picks: 1, matchFiledToday: true, file: fileInto(holder) });
  assert.equal(first.error, null);
  assert.equal(first.card, today.cards[2]);
  assert.ok(economy.ownedCards(holder.state).has(first.card), "filed into the career");
  assert.ok(claimedToday(first.record, "2026-12-12"));
  assert.deepEqual(JSON.parse(storage.getItem(LOST_AND_FOUND_KEY)).claimed.cards, today.cards, "the tray is kept as it was");

  const again = claimSlot(first.record, today, 0, { storage, picks: 1, matchFiledToday: true, file: fileInto(holder) });
  assert.equal(again.error, "claimed");

  const tomorrow = foundPack(economy, holder.state, "2026-12-13", 11);
  assert.equal(claimSlot(first.record, tomorrow, 0, { storage, picks: 1, matchFiledToday: true, file: fileInto(holder) }).error, null);
});

test("off, empty, a bad slot or a refused filing never marks the day", () => {
  const storage = memory();
  const pack = foundPack(economy, fresh(), "2026-12-12", 11);
  assert.equal(claimSlot(record(), pack, 0, { storage, picks: 0, matchFiledToday: true, file: () => true }).error, "off");
  assert.equal(claimSlot(record(), null, 0, { storage, picks: 1, matchFiledToday: true, file: () => true }).error, "empty");
  assert.equal(claimSlot(record(), pack, 99, { storage, picks: 1, matchFiledToday: true, file: () => true }).error, "bad-slot");
  const refused = claimSlot(record(), pack, 0, { storage, picks: 1, matchFiledToday: true, file: () => false });
  assert.equal(refused.error, "not-filed");
  assert.equal(refused.record.claimed, null);
  assert.equal(storage.getItem(LOST_AND_FOUND_KEY), null);
});

test("the install record keeps its salt, and an unreadable one starts fresh", () => {
  const storage = memory();
  const first = readRecord(storage, () => 42);
  assert.equal(first.salt, 42);
  assert.equal(readRecord(storage, () => 99).salt, 42, "the salt is kept");
  storage.setItem(LOST_AND_FOUND_KEY, "{not json");
  assert.equal(readRecord(storage, () => 7).salt, 7);
  assert.ok(SAVE_RECORDS.some((spec) => `paper-fu:${spec.name}` === LOST_AND_FOUND_KEY), "listed in the save manifest");
});

test("the Today row shows only while on, and says when today's pick is taken", () => {
  const pack = foundPack(economy, fresh(), "2026-12-12", 11);
  assert.equal(todayStatus(record(), pack, "2026-12-12", 0).shown, false);
  const open = todayStatus(record(), pack, "2026-12-12", 1);
  assert.equal(open.shown, true);
  assert.equal(open.done, false);
  const taken = { ...record(), claimed: { day: "2026-12-12", owner: pack.owner, seriesId: pack.seriesId, cards: pack.cards, picked: 0 } };
  assert.equal(todayStatus(taken, null, "2026-12-12", 1).done, true);
  const firstVisit = todayStatus(null, pack, "2026-12-12", 1);
  assert.equal(firstVisit.shown, true);
  assert.match(firstVisit.note, /^A coworker's locker/, "no salt yet, so no owner named");
});

test("peeking at the record never writes it", () => {
  const storage = memory();
  assert.equal(peekRecord(storage), null);
  assert.equal(storage.data.size, 0);
  readRecord(storage, () => 5);
  assert.equal(peekRecord(storage).salt, 5);
});

test("seeded sim: about one card a day and no Merit", () => {
  const result = measureLostAndFound({ installs: 6, days: 10, economy });
  assert.equal(result.with.found, 10, "one pick every day");
  assert.ok(result.extraCardsPerDay > 0.9 && result.extraCardsPerDay <= 1, `extra cards a day ${result.extraCardsPerDay}`);
  assert.equal(result.meritPerMinute, 0, "Lost & Found pays no Merit");
});

test("the install's salt and claim never leave the device: a save bundle leaves them behind", async () => {
  const { isExported } = await import("../../app/platform/save-manifest.ts");
  const { collectBundle } = await import("../../app/platform/profile-bundle.ts");
  assert.equal(isExported("paper-fu-lost-and-found-v1"), false);
  const storage = memory();
  readRecord(storage, () => 42);
  storage.setItem("paper-fu:paper-fu-theme", "dark");
  const keys = (store) => Object.assign(store, { get length() { return store.data.size; }, key: (index) => [...store.data.keys()][index] ?? null, removeItem: (key) => store.data.delete(key) });
  const bundle = collectBundle(keys(storage), { light: false }, new Date("2026-12-12T12:00:00Z"));
  assert.equal("paper-fu-lost-and-found-v1" in bundle.keys, false);
  assert.equal(bundle.keys["paper-fu-theme"], "dark", "other records still travel");
});

test("the daily pick waits until a match is filed that day (owner, Dec 17), and waiting never marks the day", () => {
  const storage = memory();
  const holder = { state: fresh() };
  const before = holder.state;
  const pack = foundPack(economy, holder.state, "2026-12-12", 11);
  const waiting = claimSlot(record(), pack, 0, { storage, picks: 1, matchFiledToday: false, file: fileInto(holder) });
  assert.equal(waiting.error, "waiting");
  assert.equal(waiting.record.claimed, null);
  assert.equal(storage.getItem(LOST_AND_FOUND_KEY), null);
  assert.equal(holder.state, before, "nothing filed");
  const status = todayStatus(record(), pack, "2026-12-12", 1, false);
  assert.equal(status.shown, true);
  assert.equal(status.done, false);
  assert.match(status.note, /after today's first match/i);
  assert.doesNotMatch(todayStatus(record(), pack, "2026-12-12", 1, true).note, /first match/i);
});

test("a match filed today is a match receipt (an engine mode) whose filing falls on the local day; a grant is not", () => {
  const modes = economy.packs.earnRules.modes.map((entry) => entry.mode);
  const localNoon = (day) => new Date(`${day}T12:00:00`).toISOString();
  const day = "2026-12-12";
  assert.equal(filedMatchToday([], modes, day), false);
  assert.equal(filedMatchToday([{ matchId: "office-pool:3", mode: "idea:office-pool", at: localNoon(day) }], modes, day), false, "a grant");
  assert.equal(filedMatchToday([{ matchId: "contract:x", mode: "job-board", at: localNoon(day) }], modes, day), false, "a contract fee");
  assert.equal(filedMatchToday([{ matchId: "m1", mode: "quick-duel", at: localNoon("2026-12-11") }], modes, day), false, "yesterday's match");
  assert.equal(filedMatchToday([{ matchId: "m1", mode: "quick-duel", at: null }], modes, day), false, "no time filed");
  assert.equal(filedMatchToday([{ matchId: "m2", mode: "quick-duel", at: localNoon(day) }], modes, day), true);
  assert.equal(filedMatchToday([{ matchId: "m3", mode: "tag-team", at: localNoon(day) }], modes, day), true);
});

test("the pick is once a day per career: a second install, or a cleared install record, takes nothing more", () => {
  const day = "2026-12-12";
  const career = { state: fresh() };
  const fileOnce = (card) => { const filed = economy.claimCard(career.state, card, { grantId: lostAndFoundGrant(day) }); if (filed.error) return false; career.state = filed.state; return true; };
  const owned = () => economy.ownedCards(career.state).size;
  const start = owned();
  const pickOn = (install) => {
    const held = readRecord(install, () => 11);
    return claimSlot(held, foundPack(economy, career.state, day, held.salt), 0, { storage: install, picks: 1, matchFiledToday: true, pickedInCareer: pickedInCareer(career.state.claimedGrants, day), file: fileOnce });
  };
  assert.equal(pickOn(memory()).error, null, "the first install's pick lands");
  assert.equal(owned(), start + 1);
  assert.ok(pickedInCareer(career.state.claimedGrants, day), "the day is marked on the career, which every install shares");
  assert.equal(pickOn(memory()).error, "claimed", "a second install (or a cleared record) sees the day taken");
  const another = foundPack(economy, career.state, day, 11).cards[0];
  assert.equal(economy.claimCard(career.state, another, { grantId: lostAndFoundGrant(day) }).error, "claimed", "and the career refuses it even if asked directly");
  assert.equal(owned(), start + 1, "one card that day");
  assert.equal(economy.claimCard(career.state, another, { grantId: lostAndFoundGrant("2026-12-13") }).error, null, "the next day opens again");
  assert.equal(todayStatus(null, null, day, 1, true, true).done, true, "Today's row reads the day as done");
});
