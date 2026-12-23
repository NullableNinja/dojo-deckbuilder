// Careers: the economy in engine/economy/collection.mjs (packs, earn rules, Clearance Levels) and the
// browser store in app/career/career.ts (localStorage, backup, export/import). Every number is read
// from content/packs.json, so these tests keep working when a fork retunes the data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { loadEconomyInputs } from "../../scripts/lib/economy-inputs.mjs";
import { spendFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";
import { CAREER_BACKUP_KEY, CAREER_KEY, createCareerStore, crc32, decodeCardSet, encodeCardSet, exportCode, parseCode } from "../../app/career/career.ts";

// The economy as the app builds it: the fighters, the Second Printing's Boss Profiles and collectible cards, the series.
// The result and bonus pay are pinned before the Hands-on bonus (earnRules.handsOn, tests/career/full-pay.test.mjs).
const { packs: livePacks, cards, options } = loadEconomyInputs();
const packs = withoutHandsOn(livePacks);
const economy = createEconomy(packs, cards, null, options);
const earn = packs.earnRules;
const TICKET = "booster-ticket";
const STUB = "ticket-stub";
const fresh = (rngSeed = 7) => economy.newCareer({ profileId: `profile-${rngSeed}`, createdAt: "2026-11-27T09:00:00Z", rngSeed });
const level = (n) => packs.levelTrack.levels.find((entry) => entry.level === n);
const ticketsAt = (n) => level(n).rewards.filter((reward) => reward.kind === TICKET).reduce((sum, reward) => sum + (reward.count ?? 1), 0);
const firstBooster = economy.boosters.find((pack) => economy.seriesStatus(fresh()).find((series) => series.id === pack.id).unlocked);
const lockedBooster = economy.boosters.find((pack) => !economy.seriesStatus(fresh()).find((series) => series.id === pack.id).unlocked);
/** A retired Starter Kit: migration data now (content/editions/second-printing/migration.json), plain catalog IDs. */
const kit = options.migration.retiredKits[0];
/** The fighter a series pays on completion (its completionRewards list). */
const seriesFighter = (pack) => pack.completionRewards.find((reward) => reward.kind === "unlock-character");
const withTickets = (state, count) => ({ ...state, wallet: { ...state.wallet, [TICKET]: count } });
const receipt = (overrides = {}) => ({ matchId: `match-${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, day: "2026-11-27", ...overrides });

// ---- New profiles -------------------------------------------------------------------------

test("a brand-new profile holds the every-profile packs, the starting roster and the level-1 rewards", () => {
  const state = fresh();
  const owned = economy.ownedCards(state);
  for (const pack of packs.packs.filter((entry) => entry.grant === "every-profile")) for (const card of pack.cards) assert.ok(owned.has(card.catalogId));
  assert.equal(owned.size, packs.packs.filter((entry) => entry.grant === "every-profile").reduce((sum, pack) => sum + pack.cards.length, 0));
  const roster = economy.unlockedRoster(state);
  assert.deepEqual([...roster.characters].sort(), packs.unlockables.characters.starting.map((entry) => entry.catalogId).sort());
  assert.deepEqual([...roster.bosses].sort(), packs.unlockables.bosses.starting.map((entry) => entry.catalogId).sort());
  assert.equal(state.wallet[TICKET], ticketsAt(1));
  assert.deepEqual(state.claimedLevels, [1]);
  assert.equal(economy.levelFor(state.merit), 1);
});

test("Starter Kits are retired: none is offered, and a kit an older career chose owns nothing by itself", () => {
  assert.ok(packs.levelTrack.levels.every((entry) => entry.rewards.every((reward) => reward.kind !== "starter-kit-choice")), "no level offers a kit");
  assert.equal("chooseStarterKit" in economy, false);
  assert.equal("pendingKitChoices" in economy, false);
  const chose = { ...fresh(), starterKits: [kit.id] };
  assert.deepEqual(economy.ownedCards(chose), economy.ownedCards(fresh()), "the kit's list is read by the migration only");
  assert.equal(economy.unlockSource(kit.cards[0]).kind, "standard", "a retired kit is nobody's source");
  for (const series of economy.seriesStatus(chose)) assert.ok(!series.id.startsWith("kit-"), series.id);
});

test("unlockEverything owns every card, Character and Boss and pays nothing", () => {
  const open = createEconomy({ ...packs, unlockEverything: true }, cards, null, options);
  const state = open.newCareer({ profileId: "x", createdAt: "x", rngSeed: 1 });
  assert.equal(open.ownedCards(state).size, cards.filter((card) => packs.collection.collectibleDecks.includes(card.deck)).length);
  assert.equal(open.unlockedRoster(state).characters.size, cards.filter((card) => card.deck === packs.unlockables.characters.deck).length);
  assert.equal(open.resolveMatchPool([open.manifest(state)]), null);
  assert.equal(open.applyMatchResult(state, receipt()).payroll.reason, "unlock-everything");
});

// ---- Boosters -----------------------------------------------------------------------------

test("a booster spends a ticket and holds only new cards from the chosen series", () => {
  const before = withTickets(fresh(), 1);
  const owned = economy.ownedCards(before);
  const { state, cards: pulled, error } = economy.openBooster(before, firstBooster.id, "2026-11-27T10:00:00Z");
  assert.equal(error, null);
  assert.equal(pulled.length, packs.boosterRules.cardsPerPack);
  assert.equal(new Set(pulled).size, pulled.length);
  for (const id of pulled) { assert.ok(firstBooster.cards.some((card) => card.catalogId === id)); assert.ok(!owned.has(id)); }
  assert.equal(state.wallet[TICKET], 0);
  assert.equal(state.packSerial, 1);
  assert.deepEqual(state.packHistory, [{ serial: 1, series: firstBooster.id, cards: pulled, at: "2026-11-27T10:00:00Z" }]);
});

test("opening a whole series never repeats a card, never hands out an owned card, and ends on a short last pack", () => {
  let state = withTickets(fresh(3), 50);
  const seen = new Set();
  const sizes = [];
  for (let pack = 0; pack < 50; pack += 1) {
    const owned = economy.ownedCards(state);
    const opened = economy.openBooster(state, firstBooster.id);
    if (opened.error) { assert.equal(opened.error, "complete"); break; }
    for (const id of opened.cards) { assert.ok(!seen.has(id) && !owned.has(id)); seen.add(id); }
    sizes.push(opened.cards.length);
    state = opened.state;
  }
  assert.equal(seen.size, firstBooster.cards.length);
  assert.equal(sizes.length, Math.ceil(firstBooster.cards.length / packs.boosterRules.cardsPerPack));
  assert.equal(sizes.at(-1), firstBooster.cards.length % packs.boosterRules.cardsPerPack || packs.boosterRules.cardsPerPack);
  const reward = seriesFighter(firstBooster);
  assert.ok(economy.unlockedRoster(state).characters.has(reward.catalogId), "completing a series unlocks its Character");
  assert.equal(economy.boosterBlocker(withTickets(state, 1), firstBooster.id), "complete");
});

test("packs are deterministic per profile seed and serial, and differ between profiles", () => {
  const roll = (seed) => economy.openBooster(withTickets(fresh(seed), 1), firstBooster.id).cards;
  assert.deepEqual(roll(11), roll(11));
  const rolls = new Set([11, 12, 13, 14, 15].map((seed) => roll(seed).join()));
  assert.ok(rolls.size > 1);
});

test("a booster needs a ticket and an unlocked, unfinished series", () => {
  assert.equal(economy.openBooster(withTickets(fresh(), 0), firstBooster.id).error, "no-ticket");
  assert.equal(economy.openBooster(withTickets(fresh(), 1), lockedBooster.id).error, "locked");
  assert.equal(economy.openBooster(withTickets(fresh(), 1), "no-such-series").error, "unknown-series");
  const opensAt = economy.seriesStatus(fresh()).find((series) => series.id === lockedBooster.id).unlockLevel;
  const promoted = economy.settle({ ...withTickets(fresh(), 1), merit: level(opensAt).meritTotal }).state;
  assert.equal(economy.openBooster(promoted, lockedBooster.id).error, null);
});

test("once every booster card is owned, tickets turn into Merit (foils come from Foil Sheets, never tickets)", () => {
  const boosterIds = economy.boosters.flatMap((pack) => pack.cards.map((card) => card.catalogId));
  const settled = economy.settle({ ...fresh(), opened: boosterIds, wallet: { [TICKET]: 2, [STUB]: 0 } });
  assert.equal(settled.state.wallet[TICKET], 0);
  assert.ok(settled.report.ticketsConverted >= 2);
  assert.equal(settled.report.meritFromTickets, settled.report.ticketsConverted * packs.boosterRules.completedCollection.ticketConvertsToMerit);
  assert.ok(economy.collectionComplete(settled.state));
});

// ---- Earn rules ---------------------------------------------------------------------------

test("a win pays a ticket and Merit, scaled by difficulty; a loss pays a stub", () => {
  const state = { ...fresh(), streak: { current: 0, best: 0, lastWinDay: "2026-11-27" } };
  const win = economy.applyMatchResult(state, receipt({ difficulty: "student" })).payroll;
  assert.equal(win.eligible, true);
  assert.equal(win.lines[0].merit, Math.round(earn.matchResults.win.merit * earn.difficultyMeritMultipliers.student));
  assert.equal(win.tickets, earn.matchResults.win[TICKET]);
  const loss = economy.applyMatchResult(state, receipt({ result: "loss" }));
  assert.equal(loss.payroll.merit, earn.matchResults.loss.merit);
  assert.equal(loss.state.wallet[STUB], earn.matchResults.loss[STUB]);
  assert.equal(loss.state.streak.current, 0);
});

test("bonuses: first win of the day, Belt promotions, every third win in a row, and Master wins", () => {
  const bonus = (when) => earn.bonuses.find((entry) => entry.when === when);
  const first = economy.applyMatchResult(fresh(), receipt({ promotions: 3, difficulty: "master" })).payroll;
  const line = (id) => first.lines.find((entry) => entry.id === id);
  assert.equal(line(bonus("first-win-local-day").id).merit, bonus("first-win-local-day").grants.merit);
  assert.equal(line(bonus("each-in-match-belt-promotion").id).merit, bonus("each-in-match-belt-promotion").grants.merit * 3);
  assert.ok(line(bonus("win-against-master-difficulty").id));
  let state = fresh();
  const streakLines = [];
  for (let win = 0; win < 3; win += 1) {
    const paid = economy.applyMatchResult(state, receipt());
    streakLines.push(paid.payroll.lines.some((entry) => entry.id === bonus("every-third-consecutive-win").id));
    state = paid.state;
  }
  assert.deepEqual(streakLines, [false, false, true]);
  assert.equal(economy.applyMatchResult(state, receipt()).payroll.lines.some((entry) => entry.id === bonus("first-win-local-day").id), false, "only the first win of the day");
});

test("three stubs become a ticket", () => {
  const rate = earn.currencies.find((currency) => currency.id === STUB).exchangeRate;
  const state = { ...fresh(), wallet: { [TICKET]: 0, [STUB]: rate - 1 } };
  const paid = economy.applyMatchResult(state, receipt({ result: "loss" }));
  assert.equal(paid.state.wallet[STUB], 0);
  assert.equal(paid.state.wallet[TICKET], 1);
  assert.equal(paid.payroll.stubsExchanged, 1);
});

test("rewards by table and mode: Clash losers, Boss Blitz stages, Open Dojo, short matches and repeats", () => {
  const clash = earn.modes.find((mode) => mode.extraMeritPerOpponent);
  const clashLoss = economy.applyMatchResult(fresh(), receipt({ mode: clash.mode, result: "loss", opponents: 4 })).payroll;
  const lossMerit = earn.matchResults.loss.merit;
  assert.equal(clashLoss.merit, lossMerit + Math.round(lossMerit * ((clash.effortMeritMultiplier ?? 1) - 1)) + clash.extraMeritPerOpponent * 3, "loss + effort bonus + extra opponents");
  const boss = earn.modes.find((mode) => mode.stageMeritMultipliers);
  const [stage, multiplier] = Object.entries(boss.stageMeritMultipliers).at(-1);
  const bossWin = economy.applyMatchResult({ ...fresh(), streak: { current: 0, best: 0, lastWinDay: "2026-11-27" } }, receipt({ mode: boss.mode, bossStage: stage, difficulty: "student" })).payroll;
  assert.equal(bossWin.lines[0].merit, Math.round(earn.matchResults.win.merit * multiplier), "Boss Blitz pays by stage, not difficulty");
  const openDojo = earn.tables.find((table) => table.rewards === "none").id;
  assert.equal(economy.applyMatchResult(fresh(), receipt({ table: openDojo })).payroll.reason, "open-dojo");
  assert.equal(economy.applyMatchResult(fresh(), receipt({ rounds: earn.eligibility.minimumCompletedRounds - 1 })).payroll.reason, "too-short");
  const once = economy.applyMatchResult(fresh(), receipt({ matchId: "same" }));
  const twice = economy.applyMatchResult(once.state, receipt({ matchId: "same" }));
  assert.equal(twice.payroll.reason, "already-paid");
  assert.equal(twice.state, once.state);
  const hotSeat = earn.tables.find((table) => table.rewards === "merit-only");
  if (hotSeat) assert.equal(economy.applyMatchResult(fresh(), receipt({ table: hotSeat.id })).payroll.tickets, 0);
});

test("Merit raises the Clearance Level once per level, paying its tickets and unlocks exactly once", () => {
  const state = { ...fresh(), merit: level(2).meritTotal - 1 };
  const quarterTickets = (n) => Object.values(level(n).quarters ?? {}).flat().filter((reward) => reward.kind === TICKET).reduce((sum, reward) => sum + (reward.count ?? 1), 0);
  const paid = economy.applyMatchResult(state, receipt({ result: "loss" }));
  assert.equal(paid.payroll.levelBefore, 1);
  assert.equal(paid.payroll.levelAfter, 2);
  assert.deepEqual(paid.payroll.levels.filter((entry) => !entry.quarter).map((entry) => entry.level), [2]);
  assert.deepEqual(paid.payroll.levels.filter((entry) => entry.quarter).map((entry) => `${entry.level}:${entry.quarter}`), ["1:25", "1:50", "1:75"], "the quarters on the way pay too, in order");
  const unlock = level(2).rewards.find((reward) => reward.kind === "unlock-character");
  assert.deepEqual(paid.payroll.unlocked.characters, [unlock.catalogId]);
  assert.equal(paid.state.wallet[TICKET], ticketsAt(1) + quarterTickets(1) + ticketsAt(2));
  assert.deepEqual(economy.settle(paid.state).state.wallet, paid.state.wallet, "settling again pays nothing new");
  const progress = economy.levelProgress(paid.state.merit);
  assert.equal(progress.level, 2);
  assert.equal(progress.span, level(3).meritTotal - level(2).meritTotal);
});

test("after the last level every meritPerReward pays a bonus reward", () => {
  const last = packs.levelTrack.levels.at(-1);
  const after = packs.levelTrack.afterFinalLevel;
  const state = economy.settle({ ...fresh(), merit: last.meritTotal + after.meritPerReward * 2 }).state;
  assert.equal(state.bonusRewards, 2);
  assert.equal(economy.levelProgress(state.merit).maxed, true);
});

// ---- Tables -------------------------------------------------------------------------------

test("the table pool is the sorted union of the seated manifests and always playable", () => {
  const a = economy.openBooster(withTickets(fresh(1), 1), firstBooster.id).state;
  const b = economy.openBooster(withTickets(fresh(2), 1), firstBooster.id).state;
  const ab = economy.resolveMatchPool([economy.manifest(a), economy.manifest(b)]);
  assert.deepEqual(ab, economy.resolveMatchPool([economy.manifest(b), economy.manifest(a)]));
  assert.deepEqual(ab, [...ab].sort());
  assert.ok(economy.poolIsPlayable(ab));
  const broken = economy.resolveMatchPool([{ cards: [], bosses: [] }]);
  assert.ok(economy.poolIsPlayable(broken), "a thin pool gets the every-profile packs added");
  for (const boss of packs.unlockables.bosses.starting) assert.ok(broken.includes(boss.catalogId));
});

test("unlock sources explain every locked card, Character and Boss", () => {
  const booster = firstBooster.cards[0].catalogId;
  assert.equal(economy.unlockSource(booster).kind, "booster");
  const levelUnlock = level(2).rewards.find((reward) => reward.kind === "unlock-character");
  assert.deepEqual(economy.unlockSource(levelUnlock.catalogId), { kind: "level", level: 2 });
  assert.equal(economy.unlockSource(seriesFighter(firstBooster).catalogId).kind, "series");
});

// ---- Import / merge -----------------------------------------------------------------------

test("importing merges and never loses progress", () => {
  const local = economy.openBooster(withTickets(fresh(5), 2), firstBooster.id).state;
  const other = economy.applyMatchResult(economy.openBooster(withTickets(fresh(6), 1), firstBooster.id).state, receipt()).state;
  const merged = economy.mergeCareers(local, other);
  for (const id of [...economy.ownedCards(local), ...economy.ownedCards(other)]) assert.ok(economy.ownedCards(merged).has(id));
  assert.equal(merged.merit, Math.max(local.merit, other.merit));
  assert.equal(merged.wallet[TICKET], local.wallet[TICKET] + other.wallet[TICKET] - ticketsAt(1), "different profiles add wallets; the starter grant they share counts once");
  const self = economy.mergeCareers(local, local);
  assert.deepEqual(self.wallet, local.wallet, "the same profile keeps the larger of each currency");
  assert.deepEqual(self.opened, local.opened);
});

// ---- Store --------------------------------------------------------------------------------

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = (storage) => createCareerStore({ storage: () => storage, now: () => new Date("2026-11-27T12:00:00Z"), random: () => 0.42 });

test("the store creates a profile on first use, saves with a checksum and keeps a backup", () => {
  const storage = memoryStorage();
  const store = storeOn(storage);
  const first = store.get();
  assert.equal(first.status, "career");
  const record = JSON.parse(storage.getItem(CAREER_KEY));
  assert.equal(record.checksum, crc32(JSON.stringify(record.data)));
  store.setOpenDojo(true);
  assert.ok(storage.getItem(CAREER_BACKUP_KEY), "the previous good state is backed up");
  assert.equal(JSON.parse(storage.getItem(CAREER_BACKUP_KEY)).data.openDojo, false);
  assert.equal(storeOn(storage).get().state.openDojo, true, "a new page load reads the saved career");
});

test("a corrupt primary is restored from the backup", () => {
  const storage = memoryStorage();
  const store = storeOn(storage);
  store.get();
  store.setOpenDojo(true);
  storage.setItem(CAREER_KEY, "{not json");
  const reloaded = storeOn(storage).get();
  assert.equal(reloaded.restoredFromBackup, true);
  assert.equal(reloaded.status, "career");
});

test("a newer schema is never overwritten; blocked storage means no career", () => {
  const storage = memoryStorage();
  const data = { ...fresh(), schema: 99 };
  storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(data)), data }));
  const store = storeOn(storage);
  assert.equal(store.get().status, "read-only");
  store.setOpenDojo(true);
  assert.equal(JSON.parse(storage.getItem(CAREER_KEY)).data.schema, 99);
  const blocked = createCareerStore({ storage: () => { throw new Error("SecurityError"); } });
  assert.equal(blocked.get().status, "unavailable");
  assert.equal(blocked.recordMatch(receipt()).eligible, false);
});

test("the store opens real packs, records matches once and notifies subscribers", () => {
  const store = storeOn(memoryStorage());
  let calls = 0;
  store.subscribe(() => { calls += 1; });
  const pack = store.openBooster(firstBooster.id);
  assert.equal(pack.error, null);
  assert.equal(pack.cards.length, packs.boosterRules.cardsPerPack);
  assert.equal(store.openBooster(firstBooster.id).error, "no-ticket");
  const { day: _day, ...match } = receipt({ matchId: "store-match" });
  assert.equal(store.recordMatch(match).eligible, true);
  assert.equal(store.recordMatch(match).reason, "already-paid");
  assert.ok(calls >= 2);
});

test("card sets and Dojo Record codes round-trip, and damaged codes are refused", async () => {
  const ids = firstBooster.cards.slice(0, 9).map((card) => card.catalogId);
  assert.deepEqual(decodeCardSet(encodeCardSet(ids)).sort(), [...ids].sort());
  const state = economy.applyMatchResult(economy.openBooster(withTickets(fresh(8), 1), firstBooster.id).state, receipt()).state;
  const code = await exportCode(state);
  assert.match(code, /^PFC1\.[zj]\./);
  const parsed = await parseCode(code);
  assert.deepEqual(parsed.opened.sort(), [...state.opened].sort());
  assert.equal(parsed.merit, state.merit);
  assert.deepEqual(parsed.wallet, state.wallet);
  assert.equal(parsed.profileId, state.profileId);
  await assert.rejects(parseCode("hello"), /not a Dojo Record/);
  const parts = code.split(".");
  await assert.rejects(parseCode([...parts.slice(0, 3), "00000000"].join(".")), /checksum/);
});

test("importing a code into the store merges into the current career", async () => {
  const store = storeOn(memoryStorage());
  store.get();
  const other = { ...economy.applyMatchResult(fresh(9), receipt()).state, starterKits: [kit.id] };
  const { after } = await store.importCode(await exportCode(other));
  assert.ok(after.starterKits.includes(kit.id), "an older career's kit is kept on the record");
  assert.ok(after.merit >= other.merit);
});

// ---- Finished tables ----------------------------------------------------------------------

test("a finished engine table becomes one receipt and pays once", async () => {
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  const { matchReceipt, recordSessionResult } = await import("../../app/career/career-match.ts");
  const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  const pool = economy.resolveMatchPool([economy.manifest(fresh())]);
  const session = new EngineSession({ mode: "quick-duel", seed: 41, fighters: [fighters[0], fighters[1]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", table: { cardPool: pool } });
  assert.equal(matchReceipt(session), null, "no receipt while the match runs");
  for (let step = 0; step < 20000 && !session.over; step += 1) {
    if (!session.humanToAct()) { session.stepBots(200); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  const match = matchReceipt(session);
  assert.equal(match.table, "vs-bots");
  assert.equal(match.result, session.game.winner === 0 ? "win" : "loss");
  assert.equal(match.rounds, session.game.round);
  const store = storeOn(memoryStorage());
  const first = recordSessionResult(session, store);
  assert.equal(first.eligible, match.rounds >= earn.eligibility.minimumCompletedRounds);
  assert.equal(recordSessionResult(session, store), first, "rendering the result again pays nothing more");
  assert.equal(store.get().state.receipts.length, first.eligible ? 1 : 0);
  const openDojo = new EngineSession({ mode: "quick-duel", seed: 41, fighters: [fighters[0], fighters[1]], humanSeats: [0], rulesVersion: "test", table: { cardPool: null } });
  assert.equal(matchReceipt({ ...openDojo, game: { ...openDojo.game, winner: 0, round: 9, events: [], players: openDojo.game.players }, setup: openDojo.setup }).table, "open-dojo");
});

test("forged cards in the Market (the Forge Five) pay like any match; forged cards in a deck (the test bench) still file as Open Dojo", async () => {
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  const { matchReceipt } = await import("../../app/career/career-match.ts");
  const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  const pool = economy.resolveMatchPool([economy.manifest(fresh())]);
  const spec = { catalogId: "FORGE-PAYS0001", name: "Stapler Parry", kind: "Defense", zone: "Mid", power: 3, effects: [{ id: "counter", amount: 2 }] };
  const finish = (session) => { for (let guard = 0; guard < 4000 && !session.over; guard += 1) session.stepBots(200); return session; };
  const humanSeat = (table) => {
    const session = new EngineSession({ mode: "quick-duel", seed: 43, fighters: [fighters[0], fighters[1]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", table });
    for (let step = 0; step < 20000 && !session.over; step += 1) {
      if (!session.humanToAct()) { session.stepBots(200); continue; }
      if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
      else session.act(session.game.defaultAction(session.legalFor(0)));
    }
    return session;
  };
  const market = humanSeat({ cardPool: pool, customCards: [spec], customCardPlacement: "market" });
  const paid = matchReceipt(market);
  assert.equal(paid.table, "vs-bots", "a vs-bots career table with the Forge Five pays");
  assert.ok(Object.keys(paid.played).every((key) => !key.includes("FORGE")), "forged cards earn no card stamps");
  const auto = finish(new EngineSession({ mode: "quick-duel", seed: 44, fighters: [fighters[0], fighters[1]], humanSeats: [], rulesVersion: "test", difficulty: "certified", event: { kind: "field-test", id: "run:1:0" }, table: { cardPool: null, customCards: [spec], customCardPlacement: "market" } }));
  assert.equal(matchReceipt(auto, { auto: true }).table, "auto-battle", "a Ladder auto-battle with the Forge Five files on the auto-battle table (decision 209)");
  const bench = humanSeat({ cardPool: pool, customCards: [spec] });
  assert.equal(matchReceipt(bench).table, "open-dojo", "the Forge's test bench still pays nothing");
});

test("a Care Package match with the Forge Five in its Market pays, notes the assist, and stamps neither loaned nor forged cards", async () => {
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  const { cardsPlayed, matchReceipt } = await import("../../app/career/career-match.ts");
  const { CARE_PACKAGE, loanedInstanceIds } = await import("../../app/play/care-package.ts");
  const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  const pool = economy.resolveMatchPool([economy.manifest(fresh())]);
  const spec = { catalogId: "FORGE-CARE0001", name: "Stapler Parry", kind: "Defense", zone: "Mid", power: 3, effects: [{ id: "counter", amount: 2 }] };
  const session = new EngineSession({ mode: "quick-duel", seed: 45, fighters: [fighters[0], fighters[1]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", table: { cardPool: pool, houseRules: [CARE_PACKAGE], customCards: [spec], customCardPlacement: "market" } });
  assert.deepEqual(session.setup.table.houseRules, [CARE_PACKAGE], "the assist stays on a vs-bots table");
  assert.equal(session.setup.table.customCardPlacement, "market");
  const loaned = [...loanedInstanceIds(session.game.players[0])];
  assert.equal(loaned.length > 0, true, "the player opened a Care Package");
  assert.ok(session.game.setup.openingPacks.every((pack) => pack.cards.every((card) => !card.catalogId.startsWith("FORGE-"))), "the pack never deals a forged card");
  assert.ok(session.game.market.some((card) => card.custom), "the forged card opens in the Market");
  const printed = session.game.market.find((card) => !card.custom);
  // A loaned card, a forged card and a printed one played: only the printed one earns a card stamp.
  const play = (cardId) => ({ kind: "action", action: { type: "play-card", playerId: 0, cardId } });
  const played = cardsPlayed({ setup: session.setup, game: session.game, decisions: [play(loaned[0]), play(`${spec.catalogId}#1`), play(printed.instanceId)] }, 0);
  // The table names no printing, so it is a new Second Printing match (cut-over M12): the stamp is filed under its SP: key.
  assert.deepEqual(played, { [`SP:${printed.catalogId}`]: 1 }, "only the printed card counts");
  for (let step = 0; step < 20000 && !session.over; step += 1) {
    if (!session.humanToAct()) { session.stepBots(200); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  const receipt = matchReceipt(session);
  assert.equal(receipt.table, "vs-bots", "the Forge Five match pays");
  assert.equal(receipt.assist, CARE_PACKAGE, "the receipt notes the Care Package");
  assert.ok(Object.keys(receipt.played).every((key) => !key.includes("FORGE")), "no forged card stamps");
});

// ---- Card of the Day -----------------------------------------------------------------------

test("claiming a card files it without spending a ticket, once", () => {
  const before = withTickets(fresh(), 1);
  const owned = economy.ownedCards(before);
  const target = firstBooster.cards.map((entry) => entry.catalogId).find((id) => !owned.has(id));
  const claimed = economy.claimCard(before, target);
  assert.equal(claimed.error, null);
  assert.deepEqual(claimed.cards, [target]);
  assert.ok(economy.ownedCards(claimed.state).has(target));
  assert.equal(claimed.state.wallet["booster-ticket"], before.wallet["booster-ticket"], "no ticket is spent");
  assert.equal(economy.claimCard(claimed.state, target).error, "owned");
});

test("only collectible cards can be claimed", () => {
  const character = cards.find((card) => card.deck === packs.unlockables.characters.deck);
  assert.equal(economy.claimCard(fresh(), character.catalogId).error, "not-collectible");
  assert.equal(economy.claimCard(fresh(), "DDB-NOPE-000").error, "not-collectible");
});

// ---- Foils --------------------------------------------------------------------------------

test("booster cards can arrive foil, from the pack's own seed, without changing which cards are in it", () => {
  const booster = economy.boosters.find((pack) => economy.seriesStatus(fresh()).find((series) => series.id === pack.id)?.unlocked);
  let state = withTickets(fresh(), 40);
  let foils = 0, cards = 0;
  for (let pack = 0; pack < 8 && !economy.boosterBlocker(state, booster.id); pack += 1) {
    const opened = economy.openBooster(state, booster.id);
    assert.equal(opened.error, null);
    assert.ok(opened.foils.every((id) => opened.cards.includes(id)));
    cards += opened.cards.length; foils += opened.foils.length; state = opened.state;
  }
  assert.ok(cards > 0);
  assert.deepEqual([...economy.ownedFoils(state)].sort(), state.packHistory.flatMap((entry) => entry.foils ?? []).sort());
  const again = economy.openBooster(withTickets(fresh(), 1), booster.id);
  assert.deepEqual(again, economy.openBooster(withTickets(fresh(), 1), booster.id), "same profile, same pack");
  assert.ok(foils <= cards);
});

test("ticket use: packs while a series is open, wait once they are all finished, Merit when every card is owned", () => {
  assert.equal(economy.ticketUse(fresh()), "packs");
  const boosterIds = economy.boosters.flatMap((pack) => pack.cards.map((card) => card.catalogId));
  const firstSeries = economy.seriesStatus(fresh()).filter((entry) => entry.unlocked).map((entry) => entry.id);
  const openIds = economy.boosters.filter((pack) => firstSeries.includes(pack.id)).flatMap((pack) => pack.cards.map((card) => card.catalogId));
  assert.equal(economy.ticketUse({ ...fresh(), opened: openIds }), "wait");
  assert.equal(economy.ticketUse({ ...fresh(), opened: boosterIds }), "merit");
  const tally = economy.foilTally({ ...fresh(), opened: boosterIds, foils: boosterIds });
  assert.equal(tally.held, tally.total);
  assert.equal(tally.gilded, tally.series);
});

// ---- Effort ---------------------------------------------------------------------------------

test("longer modes pay more, never less: an effort line on top of the result's own Merit", () => {
  const pay = (over) => economy.applyMatchResult(fresh(), { matchId: `e${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, day: "2026-12-04", at: "2026-12-04T00:00:00Z", ...over }).payroll;
  const quick = pay({});
  const effort = (payroll) => payroll.lines.find((line) => line.id === "effort")?.merit ?? 0;
  const result = (payroll) => payroll.lines.find((line) => line.id === "win" || line.id === "loss").merit;
  assert.equal(effort(quick), 0);
  const tag = pay({ mode: "tag-team" });
  assert.equal(result(tag), result(quick), "the result line is unchanged");
  assert.equal(effort(tag), result(quick), "Tag Team doubles it");
  const boss = pay({ mode: "dojo-drama", bossStage: "final-boss" });
  assert.equal(result(boss) + effort(boss), 300, "a Final Boss win: 100 × 1.5 stage × 2 effort");
  const ffa = pay({ mode: "standard-clash", opponents: 4 });
  assert.equal(ffa.lines.find((line) => line.id === "extra-opponents").merit, 45, "15 per extra opponent, on a win too");
  assert.ok(effort(pay({ event: "field-test" })) > 0, "Field Test bouts pay a little more");
  for (const mode of ["standard-clash", "tag-team", "dojo-drama"]) assert.ok(pay({ mode }).merit >= quick.merit, `${mode} pays at least a Quick Duel`);
});

test("an auto-battled bout on full pay pays as by hand, Merit only; past the day's full pay, the result at the auto-battle share, with no bonuses or streak", () => {
  const table = packs.earnRules.tables.find((entry) => entry.id === "auto-battle");
  const event = { mode: "quick-duel", event: "field-test", difficulty: "certified" };
  const fought = economy.applyMatchResult(fresh(), receipt({ ...event, table: "vs-bots" })).payroll;
  const onFullPay = economy.applyMatchResult(fresh(), receipt({ ...event, table: "auto-battle" })).payroll;
  assert.equal(onFullPay.merit, fought.merit, "skipped, it earns what fighting it pays, from the Ladder's room");
  assert.equal(onFullPay.tickets + onFullPay.stubs, 0, "but no tickets");
  const paid = economy.applyMatchResult(spendFullPay(fresh(), receipt().day), receipt({ ...event, table: "auto-battle", promotions: 3 }));
  const auto = paid.payroll;
  assert.ok(auto.eligible && auto.merit > 0);
  assert.deepEqual(auto.lines.map((line) => line.id), ["win", "timesheet"], "no effort bonus, Belt promotions or first-win bonus; the Timesheet line names its source");
  assert.ok(auto.merit < fought.merit * table.meritShare + 1 && auto.merit < fought.lines[0].merit);
  assert.equal(auto.tickets, 0);
  assert.equal(auto.stubs, 0);
  assert.equal(paid.state.streak.current, 0, "an auto win does not build a win streak");
});

test("auto-battles stop paying Merit when the Timesheet is full, bouts and run commendations together, and pay again the next day", () => {
  const cap = packs.earnRules.timesheet.sources["ladder-auto"].dayMerit; // the Ladder's own room a day (owner, Dec 17)
  let state = fresh();
  let paidToday = 0;
  for (let bout = 0; bout < 400; bout += 1) {
    const paid = economy.applyMatchResult(state, receipt({ mode: "quick-duel", event: "field-test", difficulty: "master", table: "auto-battle", matchId: `auto-${bout}`, day: "2026-12-04" }));
    state = paid.state; paidToday += paid.payroll.merit;
  }
  assert.equal(paidToday, cap);
  const commendation = economy.applyFieldTestRun(state, { runId: "spam", floorsCleared: 6, passed: true, firstPassWithFighter: true, foughtShare: 0, day: "2026-12-04" }).payroll;
  assert.equal(commendation.merit, 0, "an auto-played run's commendation is on the same Timesheet");
  assert.equal(commendation.tickets, 0, "and pays no tickets");
  assert.ok(commendation.lines.some((line) => line.id === "timesheet" && line.short > 0));
  const tomorrow = economy.applyMatchResult(state, receipt({ mode: "quick-duel", event: "field-test", difficulty: "master", table: "auto-battle", matchId: "auto-next", day: "2026-12-05" })).payroll;
  assert.ok(tomorrow.merit > 0);
  const foughtRun = economy.applyFieldTestRun(state, { runId: "fought", floorsCleared: 6, passed: true, foughtShare: 1, day: "2026-12-04" }).payroll;
  assert.ok(foughtRun.merit > 0 && foughtRun.tickets > 0, "a run you fought yourself is never capped");
});

test("finishing a fighter's campaign awards that fighter's foil once, cosmetic only", () => {
  const store = storeOn(memoryStorage());
  store.get();
  const before = store.get().state;
  assert.equal(store.awardFoil("DDB-CHR-CORE-001"), true);
  assert.ok(store.get().state.foils.includes("DDB-CHR-CORE-001"));
  assert.equal(store.awardFoil("DDB-CHR-CORE-001"), false, "replaying the campaign grants nothing more");
  assert.equal(store.get().state.foils.filter((key) => key === "DDB-CHR-CORE-001").length, 1);
  assert.equal(store.get().state.merit, before.merit, "no Merit, tickets or stats come with it");
});

test("each booster series is its own list of collectible cards, opening at its own level, which the track announces", () => {
  const listed = options.secondPrintingSeries.series.find((entry) => entry.id === "iron-wall-second-printing");
  const series = economy.boosters.find((pack) => pack.id === listed.id);
  assert.ok(series && series.edition === "second-printing");
  assert.deepEqual(series.cards.map((entry) => entry.catalogId), listed.cards.map((entry) => entry.catalogId));
  const start = economy.newCareer({ profileId: "sp", createdAt: "2026-12-04T00:00:00Z", rngSeed: 9 });
  const status = (state, id) => economy.seriesStatus(state).find((entry) => entry.id === id);
  // Every series opens at its own unlockLevel; a level-track reward that names it names that same level.
  for (const entry of options.secondPrintingSeries.series) {
    assert.equal(status(start, entry.id).unlockLevel, entry.unlockLevel, entry.id);
    const announced = packs.levelTrack.levels.find((row) => row.rewards.some((reward) => reward.kind === "unlock-booster" && reward.pack === entry.id));
    if (announced) assert.equal(announced.level, entry.unlockLevel, entry.id);
  }
  const later = economy.seriesStatus(start).find((entry) => entry.unlockLevel > 1);
  assert.ok(later, "some series opens above Level 1");
  assert.equal(economy.openBooster(withTickets(start, 1), later.id).error, "locked", "closed until its level");
  const opened = economy.openBooster({ ...withTickets(start, 1), merit: level(listed.unlockLevel).meritTotal }, series.id);
  assert.equal(opened.error, null);
  assert.ok(opened.cards.length > 0 && opened.cards.every((key) => key.startsWith("SP:")));
  assert.ok(opened.cards.every((key) => economy.ownedCards(opened.state).has(key)), "collected under their own keys");
  assert.ok(!economy.ownedCards(opened.state).has(opened.cards[0].slice(3)), "a bare catalog ID is no collectible");
});

test("a finished Field Test run files one commendation: floors, the pass, and a first pass with a fighter", () => {
  const rules = packs.earnRules.fieldTestRun;
  const fresh = economy.newCareer({ profileId: "ft", createdAt: "2026-12-04T00:00:00Z", rngSeed: 4 });
  const lost = economy.applyFieldTestRun(fresh, { runId: "field-1", floorsCleared: 2, passed: false });
  assert.deepEqual(lost.payroll.lines.map((line) => line.id), ["field-floors"]);
  assert.equal(lost.payroll.merit, rules.meritPerFloorCleared * 2);
  assert.equal(economy.applyFieldTestRun(lost.state, { runId: "field-1", floorsCleared: 2, passed: false }).payroll.reason, "already-paid", "once per run");
  const passed = economy.applyFieldTestRun(fresh, { runId: "field-2", floorsCleared: 6, passed: true, firstPassWithFighter: true });
  assert.deepEqual(passed.payroll.lines.map((line) => line.id), ["field-floors", "field-pass", "field-first-pass"]);
  assert.equal(passed.payroll.tickets, rules.pass["booster-ticket"] + rules.firstPassWithFighter["booster-ticket"]);
  assert.equal(economy.applyFieldTestRun(fresh, { runId: "field-3", floorsCleared: 0, passed: false }).payroll.eligible, false, "a run that cleared nothing pays nothing");
});
