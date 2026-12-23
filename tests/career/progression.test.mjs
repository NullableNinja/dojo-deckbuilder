// Progression (docs/progression.md, owner decisions of Dec 11): which modes open at which Clearance Level, the modes a
// player has already played staying open, nobody ever demoted, every quarter milestone paying exactly once (also
// after a reload and an import), invite links always opening, the reward table, the Foil Sheet draw and the measured
// curve. Every number is read from content/packs.json and content/modes.json, so a retune keeps these tests honest.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CAREER_KEY, createCareerStore, crc32, economy, exportCode, parseCode } from "../../app/career/career.ts";
import { MODES, isAbsorbedMode, modeAccess, modeById, modeOfRoute, modeOpensAt, modesEvidenced } from "../../app/play/mode-unlocks.ts";
import { parseRoute } from "../../app/shell/routing.ts";
import { SAVE_PREFIX } from "../../app/platform/save-manifest.ts";
import { FIT_AWAY, targetHours, typicalHoursToLevels } from "../../scripts/measure/progression-measure.mjs";
import { shellAppSource } from "../helpers/shell-source.mjs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const cards = readJson("../../app/data/cards.json").cards;
const SHEET = "foil-sheet";
const TICKET = "booster-ticket";
const track = packs.levelTrack;
const levelEntry = (n) => economy.levels.find((entry) => entry.level === n);
const meritFor = (n) => levelEntry(n).meritTotal;
const fresh = (seed = 7) => economy.newCareer({ profileId: `profile-${seed}`, createdAt: "2026-12-11T09:00:00Z", rngSeed: seed });
const receipt = (overrides = {}) => ({ matchId: `match-${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "loss", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, day: "2026-12-11", ...overrides });

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = (storage) => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-11T12:00:00Z"), random: () => 0.42 });
const saveCareer = (storage, data) => storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(data)), data }));

/** The Dec 11 rewrite's starting point: the first track (revision 1), whatever revisions came after it. */
const revisionOne = track.previousRevisions.find((entry) => entry.revision === 1);

/** A career as an older build saved it: on track revision 1, with no quarters and no floor (the fields this change
 *  added). A record with no revision at all now reads as the current track (tests/career/economy-no-mint.test.mjs). */
function revisionOneCareer(merit, extra = {}) {
  const { claimedQuarters, curveRevision, levelFloor, keptRoster, modesUsed, ...old } = fresh(5);
  const totals = revisionOne.meritTotals;
  const claimedLevels = totals.map((total, index) => (merit >= total ? index + 1 : null)).filter(Boolean);
  return { ...old, curveRevision: 1, merit, claimedLevels, ...extra };
}

const accessFor = (state, everything = false) => {
  const facts = { level: economy.levelOf(state), used: new Set(state?.modesUsed ?? []), everything, unlockLevel: economy.modeUnlockLevel };
  return (id) => modeAccess(modeById(id), facts);
};

// ---- Mode gates ---------------------------------------------------------------------------

test("the owner's unlock table: four modes from the start, the rest by Clearance Level, all as data", () => {
  // The menu (lane 38): Today opens at the Daily Bout's Level 4; its Job Board and Quarterly Review desks keep their own
  // levels (pacing unchanged), and Boss Blitz keeps its Level 10 with the Case Files inside it.
  const expected = {
    "quick-duel": 1, "story-mode": 1, "corporate-ladder": 1, fundamentals: 1,
    "card-library": 2, collection: 2, personnel: 3, today: 4, replays: 5, kata: 6, forge: 7, "job-board": 8,
    "boss-blitz": 10, "friend-duels": 10, "quarterly-review": 15,
  };
  assert.deepEqual(Object.fromEntries(MODES.map((mode) => [mode.id, modeOpensAt(mode, economy.modeUnlockLevel)])), expected);
  for (const mode of MODES) assert.ok(mode.name && mode.pitch, `${mode.id} has a name and a pitch for its gate page`);
});

test("a brand-new player has exactly the four starting modes; each other mode opens on its level, not before", () => {
  const access = accessFor(fresh());
  assert.deepEqual(MODES.filter((mode) => access(mode.id).open).map((mode) => mode.id), ["quick-duel", "story-mode", "corporate-ladder", "fundamentals"]);
  for (const mode of MODES) {
    const level = modeOpensAt(mode, economy.modeUnlockLevel);
    if (level <= 1) continue;
    const before = accessFor({ ...fresh(), merit: meritFor(level) - 1 })(mode.id);
    const at = accessFor({ ...fresh(), merit: meritFor(level) })(mode.id);
    assert.deepEqual([before.open, before.reason, before.level], [false, "locked", level], `${mode.id} before Level ${level}`);
    assert.deepEqual([at.open, at.reason], [true, "level"], `${mode.id} at Level ${level}`);
  }
});

test("Open Dojo, unlock-everything and no career open every mode", () => {
  const access = accessFor(fresh(), true);
  assert.ok(MODES.every((mode) => access(mode.id).open && access(mode.id).reason === "everything"));
});

test("reference pages and a single card's page never lock", () => {
  for (const hash of ["#rules", "#rules/8-combat/reversal", "#glossary", "#rulings", "#search", "#settings", "#save", "#story", "#home", `#cards/${cards[0].catalogId}`]) {
    assert.equal(modeOfRoute(parseRoute(hash)), null, hash);
  }
  assert.equal(modeOfRoute(parseRoute("#cards"))?.id, "card-library", "the Library browser is a mode");
});

test("an invite link from a friend always opens, even for a brand-new player; the bare page still gates", () => {
  for (const [hash, mode] of [["#duel/PFD1-abc", "friend-duels"], ["#replay/PFR1-abc", "replays"], ["#forge/c/abc123", "forge"]]) {
    assert.equal(modeOfRoute(parseRoute(hash)), null, `${hash} opens without a gate`);
    const bare = modeOfRoute(parseRoute(hash.split("/")[0]));
    assert.equal(bare?.id, mode);
    assert.equal(accessFor(fresh())(bare.id).open, false, `${hash.split("/")[0]} is gated for a new player`);
  }
});

// ---- Grandfathering ---------------------------------------------------------------------------

test("a mode the saves show was played stays open for good, from records and from the career itself", () => {
  const state = { ...fresh(), packHistory: [{ serial: 1, series: "x", cards: [], at: null }], stats: { wins: 1, losses: 0, byMode: { "boss-blitz": { wins: 1, losses: 0 } } } };
  const has = (name) => name === "paper-fu-job-board-v1" || name === "paper-fu-forge-v3";
  assert.deepEqual(modesEvidenced(state, has).sort(), ["boss-blitz", "card-library", "collection", "forge", "job-board", "today"]);
  assert.deepEqual(modesEvidenced(fresh(), () => false), [], "a new career has no history");
  const access = accessFor({ ...fresh(), modesUsed: ["job-board"] });
  assert.deepEqual([access("job-board").mode.id, access("job-board").open, access("job-board").reason], ["job-board", true, "played"]);
});

test("an older career moving to this track keeps open every mode its saves show it played", () => {
  const storage = memoryStorage();
  saveCareer(storage, revisionOneCareer(200));
  storage.setItem(`${SAVE_PREFIX}paper-fu-quarterly-review-v1`, "{}");
  storage.setItem(`${SAVE_PREFIX}paper-fu-kata-v1`, "{}");
  const state = storeOn(storage).get().state;
  assert.deepEqual(state.modesUsed, ["kata", "quarterly-review", "today"]);
  assert.equal(accessFor(state)("quarterly-review").open, true, "Level 15 desk, played before: open at a low level");
  assert.equal(accessFor(state)("case-files").open, false, "a mode never played still waits for its level");
  assert.deepEqual(storeOn(storage).get().state.modesUsed, ["kata", "quarterly-review", "today"], "written back once, kept after a reload");
});

test("the menu (lane 38): a veteran save re-seals nothing; every retired mode id still opens the mode that absorbed it", () => {
  const retired = { "daily-bout": "today", "case-files": "boss-blitz" };
  for (const [old, into] of Object.entries(retired)) {
    assert.ok(isAbsorbedMode(old), old);
    // A Level 1 career whose saved modesUsed names only the retired id (written before the menu changed).
    const access = accessFor({ ...fresh(), modesUsed: [old] })(into);
    assert.deepEqual([access.mode.id, access.open, access.reason], [into, true, "played"], `${old} -> ${into}`);
  }
  // A veteran fixture: every old record on disk, no modesUsed yet; the grandfathering keeps every mode it had open.
  const storage = memoryStorage();
  saveCareer(storage, revisionOneCareer(0));
  for (const record of ["paper-fu-daily-v1", "paper-fu-job-board-v1", "paper-fu-quarterly-review-v1", "paper-fu-cases-v1"]) storage.setItem(`${SAVE_PREFIX}${record}`, "{}");
  const state = storeOn(storage).get().state;
  assert.deepEqual(state.modesUsed, ["boss-blitz", "job-board", "quarterly-review", "today"]);
  for (const id of [...Object.keys(retired), "job-board", "quarterly-review"]) assert.equal(accessFor(state)(id).open, true, `${id} stays open at Level ${economy.levelOf(state)}`);
  assert.equal(MODES.filter((mode) => !mode.within).length, 11, "16 modes before the menu, 13 after it, 11 after the modes merge (docs/design/enhancements-and-consolidation.md M1, M2)");
  assert.deepEqual(MODES.filter((mode) => mode.within).map((mode) => [mode.id, mode.within]), [["job-board", "today"], ["quarterly-review", "today"], ["kata", "fundamentals"], ["friend-duels", "quick-duel"]]);
  for (const mode of MODES) assert.ok(mode.desk, `${mode.id} has a Desk line`);
});

test("opening a mode notes it as played, so a later, steeper table never takes it away", () => {
  const storage = memoryStorage();
  const store = storeOn(storage);
  store.get();
  store.noteModesUsed(["kata"]);
  store.noteModesUsed(["kata"]);
  assert.deepEqual(storeOn(storage).get().state.modesUsed, ["kata"]);
});

// ---- No demotion and the curve migration --------------------------------------------------------

test("nobody is demoted, the share of the way is kept, and the move mints no Merit: what Merit only cannot pay for is level credit", () => {
  const old = revisionOne;
  const lifetime = (state) => economy.lifetimeMerit(state);
  for (const oldLevel of [2, 8, 15, 22, 29]) {
    const halfway = Math.round((old.meritTotals[oldLevel - 1] + old.meritTotals[oldLevel]) / 2);
    const moved = economy.settle(revisionOneCareer(halfway)).state;
    assert.ok(economy.levelOf(moved) >= oldLevel, `old Level ${oldLevel} is at least Level ${oldLevel}`);
    assert.equal(moved.levelFloor >= oldLevel, true);
    assert.equal(lifetime(moved), halfway, `old Level ${oldLevel}: lifetime Merit (Petty Cash) unchanged`);
    // With Merit only banked, the costlier track's share of the way is bought from it; without, it is level credit.
    const banked = economy.settle(revisionOneCareer(halfway, { meritOnly: 200_000 })).state;
    assert.equal(lifetime(banked), halfway + 200_000);
    for (const [said, career] of [["banked", banked], ["unbanked", moved]]) {
      const progress = economy.progressOf(career);
      assert.equal(progress.level, oldLevel, `${said}: old Level ${oldLevel} is Level ${oldLevel}`);
      assert.ok(Math.abs(progress.into / progress.span - 0.5) < 0.02, `${said}: halfway stays halfway at Level ${oldLevel}`);
    }
  }
  const maxed = economy.settle(revisionOneCareer(old.meritTotals.at(-1) + 500)).state;
  assert.equal(economy.levelOf(maxed), 30);
});

test("the level floor holds whatever the Merit says, and merges keep the higher floor", () => {
  const floored = { ...fresh(), merit: 0, levelFloor: 9 };
  assert.equal(economy.levelOf(floored), 9);
  assert.equal(economy.progressOf(floored).level, 9);
  assert.equal(accessFor(floored)("job-board").open, true, "the floor opens modes too");
  const merged = economy.mergeCareers({ ...fresh(), levelFloor: 3 }, { ...fresh(), levelFloor: 12 });
  assert.equal(economy.levelOf(merged), 12);
  const paid = economy.applyMatchResult({ ...fresh(), merit: meritFor(6) }, receipt()).state;
  assert.ok(paid.levelFloor >= 6, "every level reached raises the floor");
});

test("an older career keeps every fighter and Boss it had unlocked, even ones the new table moved later", () => {
  const old = revisionOne;
  const moved = economy.settle(revisionOneCareer(old.meritTotals[9])).state; // old Level 10
  const roster = economy.unlockedRoster(moved);
  const earlier = [...old.startingCharacters, ...Object.entries(old.characterLevels).filter(([, level]) => level <= 10).map(([id]) => id)];
  for (const id of earlier) assert.ok(roster.characters.has(id), `${id} kept`);
  for (const [id, level] of Object.entries(old.bossLevels)) if (level <= 10) assert.ok(roster.bosses.has(id), `${id} kept`);
});

test("the move to the new track happens once: a reload or a second settle pays nothing more", () => {
  const storage = memoryStorage();
  saveCareer(storage, revisionOneCareer(1737));
  const first = storeOn(storage).get().state;
  assert.equal(first.curveRevision, track.curveRevision);
  const again = storeOn(storage).get().state;
  assert.deepEqual(again.wallet, first.wallet);
  assert.deepEqual(again.claimedQuarters, first.claimedQuarters);
  assert.deepEqual(economy.settle(again).state.wallet, again.wallet);
});

test("unspent foil-order progress converts to Foil Sheets: one per three stamped, non-foil cards of finished series", () => {
  const conversion = revisionOne.foilOrderConversion;
  const series = economy.boosters[0];
  const ids = series.cards.map((card) => card.catalogId);
  const usage = Object.fromEntries(ids.slice(0, 7).map((id) => [id, { plays: 3, wins: 1 }]));
  const base = revisionOneCareer(0, { opened: ids, usage, foils: [ids[0]] });
  const stamped = ids.slice(1, 7).length; // the first is already foil
  const migrated = economy.migrateCurve(base);
  assert.equal((migrated.wallet[SHEET] ?? 0) - (base.wallet[SHEET] ?? 0), Math.ceil(stamped / conversion.cardsPerSheet));
  assert.deepEqual(migrated.foils, [ids[0]], "no foil is taken back");
});

// ---- Quarter milestones ---------------------------------------------------------------------------

test("every level up to 29 has rewards at 25, 50 and 75 per cent, and the thresholds sit at those shares", () => {
  for (const entry of economy.levels.slice(0, -1)) {
    for (const quarter of [25, 50, 75]) {
      assert.ok(entry.quarters?.[quarter]?.length, `Level ${entry.level} pays at ${quarter}%`);
      const span = levelEntry(entry.level + 1).meritTotal - entry.meritTotal;
      assert.equal(economy.quarterThreshold(entry.level, quarter), entry.meritTotal + Math.ceil((span * quarter) / 100));
    }
  }
});

test("each quarter pays exactly once, in Merit order, and settling again pays nothing", () => {
  const at = (merit) => ({ ...fresh(), merit });
  const before = economy.settle(at(economy.quarterThreshold(3, 25) - 1)).state;
  const sheets = before.wallet[SHEET] ?? 0;
  const crossed = economy.applyMatchResult(before, receipt());
  assert.deepEqual(crossed.payroll.levels.filter((entry) => entry.quarter).map((entry) => `${entry.level}:${entry.quarter}`), ["3:25"]);
  const paid = levelEntry(3).quarters["25"].filter((reward) => reward.kind === SHEET).reduce((sum, reward) => sum + (reward.count ?? 1), 0);
  assert.equal(crossed.state.wallet[SHEET], sheets + paid);
  assert.ok(crossed.state.claimedQuarters.includes("3:25"));
  assert.deepEqual(economy.settle(crossed.state).state.wallet, crossed.state.wallet);
  const next = economy.applyMatchResult(crossed.state, receipt());
  assert.equal(next.payroll.levels.filter((entry) => entry.level === 3 && entry.quarter === 25).length, 0, "never twice");
});

test("a quarter paid stays paid after a reload, an export and an import of the same career", async () => {
  const storage = memoryStorage();
  const store = storeOn(storage);
  const start = store.get().state;
  saveCareer(storage, { ...start, merit: economy.quarterThreshold(2, 25) - 1 });
  const reloaded = storeOn(storage);
  reloaded.recordMatch(receipt());
  const afterMatch = reloaded.get().state;
  assert.ok(afterMatch.claimedQuarters.includes("2:25"));
  const again = storeOn(storage);
  assert.deepEqual(again.get().state.wallet, afterMatch.wallet, "a reload pays nothing");
  const code = await exportCode(afterMatch);
  assert.deepEqual((await parseCode(code)).claimedQuarters, afterMatch.claimedQuarters, "the save code carries the quarters");
  const { after } = await again.importCode(code);
  assert.deepEqual(after.wallet, afterMatch.wallet, "importing the same career pays nothing");
  again.importState(afterMatch);
  assert.deepEqual(again.get().state.wallet, afterMatch.wallet);
});

test("the meter shows the level's quarter markers, which are paid, and the next reward", () => {
  const state = economy.settle({ ...fresh(), merit: economy.quarterThreshold(4, 50) }).state;
  const progress = economy.progressOf(state);
  assert.deepEqual(progress.quarters.map((mark) => [mark.quarter, mark.claimed]), [[25, true], [50, true], [75, false]]);
  const [next] = economy.upcomingMilestones(state, 1);
  assert.deepEqual([next.level, next.quarter], [4, 75]);
  const later = economy.upcomingMilestones(state, 2)[1];
  assert.deepEqual([later.level, later.quarter], [5, null], "then the level-up");
});

// ---- The reward table ---------------------------------------------------------------------------

test("fighters are the chase: all 41 reachable, spread over the track, the four examiners reserved for Level 30", () => {
  const deck = packs.unlockables.characters.deck;
  const fighters = cards.filter((card) => card.deck === deck).map((card) => card.catalogId);
  // The 41 of the base catalog, plus any fighter dropped in content/additions/fighters/ (an examiner takes its reserved ID).
  const base = readJson("../../content/cards.json").cards.filter((card) => card.deck === deck).map((card) => card.catalogId);
  assert.equal(base.length, 41);
  assert.ok(base.every((id) => fighters.includes(id)) && fighters.length >= 41, `${fighters.length} fighters`);
  const roster = economy.unlockedRoster({ ...fresh(), merit: meritFor(30), opened: economy.boosters.flatMap((pack) => pack.cards.map((card) => card.catalogId)) });
  assert.deepEqual([...roster.characters].sort(), [...fighters].sort(), "Level 30 with every series finished has every fighter");
  // Four fighters reserved beyond the base 41: "coming soon" until their card arrives (a fighter dropped in
  // content/additions/fighters/ takes its reserved ID, and the reward becomes an ordinary unlock).
  const examiners = levelEntry(30).rewards.filter((reward) => reward.kind === "unlock-character" && !base.includes(reward.catalogId));
  assert.equal(examiners.length, 4);
  for (const reward of examiners) assert.equal(Boolean(reward.comingSoon), !fighters.includes(reward.catalogId), `${reward.catalogId} is coming soon exactly until its card exists`);
  // A reserved ID is free, or taken by a dropped-in fighter (never by a base card).
  for (const reward of examiners) assert.equal(base.includes(reward.catalogId), false, `${reward.catalogId} is reserved, not taken`);
  assert.doesNotThrow(() => economy.unlockedRoster({ ...fresh(), merit: meritFor(30) }), "a missing examiner never breaks the roster");
});

test("no dead stretch: every level from 2 to 30 pays something that matters at its level-up", () => {
  const matters = new Set(["unlock-mode", "unlock-character", "unlock-boss", "forge-slot", "gold-star", "unlock-edition", "unlock-booster"]);
  for (const entry of economy.levels.slice(1)) {
    const big = entry.rewards.filter((reward) => matters.has(reward.kind) || (reward.kind === "cosmetic" && reward.id?.startsWith("card-back:level")));
    assert.ok(big.length > 0, `Level ${entry.level} has a big moment`);
    assert.ok(entry.rewards.some((reward) => reward.kind === SHEET), `Level ${entry.level} pays Foil Sheets`);
  }
});

test("Forge slots 2, 3 and 4 open at 12, 17 and 22; Gold Stars are on the table", () => {
  const slots = economy.levels.flatMap((entry) => entry.rewards.filter((reward) => reward.kind === "forge-slot").map((reward) => [reward.slot, entry.level]));
  assert.deepEqual(slots.slice(0, 4), [[1, 7], [2, 12], [3, 17], [4, 22]]);
  const stars = economy.earnedTrackRewards({ ...fresh(), merit: meritFor(30) }).filter((reward) => reward.kind === "gold-star");
  assert.ok(stars.length >= 6);
});

test("every cosmetic placed on the track is earned at its quarter, and every quarter keepsake exists", () => {
  const cosmetics = readJson("../../content/cosmetics.json");
  const all = Object.values(cosmetics).filter(Array.isArray).flat();
  const byId = new Map(all.map((item) => [item.id, item]));
  let placed = 0;
  for (const entry of economy.levels) for (const [quarter, rewards] of Object.entries(entry.quarters ?? {})) {
    for (const reward of rewards.filter((candidate) => candidate.kind === "title" || candidate.kind === "cosmetic")) {
      const item = byId.get(reward.id);
      assert.ok(item, `${reward.id} exists`);
      assert.equal(item.level, entry.level + Number(quarter) / 100, `${reward.id} unlocks at Level ${entry.level}, ${quarter}%`);
      placed += 1;
    }
  }
  assert.ok(placed > 0, "the track places titles or cosmetics at quarters, so the check above read some");
  const state = economy.settle({ ...fresh(), merit: economy.quarterThreshold(3, 75) }).state;
  assert.equal(economy.trackPosition(state), 3.75);
});

// ---- Foil Sheets ---------------------------------------------------------------------------

test("a Foil Sheet draws one foil from the whole catalog: seeded, never a repeat, one sheet each", () => {
  let state = { ...fresh(), wallet: { ...fresh().wallet, [SHEET]: 5 } };
  assert.equal(economy.foilRules.chance, 0.02, "the surprise booster foil is about one in fifty cards");
  const first = economy.drawFoil(state, null);
  assert.equal(first.error, null);
  assert.deepEqual(economy.drawFoil(state, null).foils, first.foils, "same save, same draw");
  const seen = new Set();
  for (let index = 0; index < 5; index += 1) {
    const drawn = economy.drawFoil(state, null);
    assert.equal(seen.has(drawn.foils[0]), false);
    seen.add(drawn.foils[0]);
    state = drawn.state;
  }
  assert.equal(state.wallet[SHEET], 0);
  assert.equal(economy.foilDrawBlocker(state), "no-sheet");
  assert.equal(state.packHistory.at(-1).kind, "foil-draw");
  assert.equal(economy.ticketUse({ ...state, wallet: { ...state.wallet, [TICKET]: 3 } }) === "foils", false, "tickets never buy foils");
});

test("the draw leans toward cards the player owns or has played", () => {
  const owned = [...economy.ownedCards(fresh())];
  const ownedShare = owned.length / economy.foilPool(fresh()).length;
  let hits = 0;
  const draws = 200;
  for (let seed = 1; seed <= draws; seed += 1) {
    const state = { ...fresh(seed), wallet: { [SHEET]: 1 } };
    if (owned.includes(economy.drawFoil(state, null).foils[0])) hits += 1;
  }
  assert.ok(hits / draws > ownedShare * 1.5, `owned cards come up more often (${hits}/${draws} against a ${ownedShare.toFixed(2)} share)`);
});

test("event rewards (Story Mode, the Ladder) grant Foil Sheets through data, once per receipt", () => {
  const state = fresh();
  const grant = { receiptId: "story:act-1", mode: "story-mode", rewards: [{ kind: SHEET, count: 2 }, { kind: TICKET, count: 1 }] };
  const paid = economy.grantRewards(state, grant);
  assert.equal(paid.state.wallet[SHEET], (state.wallet[SHEET] ?? 0) + 2);
  assert.equal(paid.state.wallet[TICKET], state.wallet[TICKET] + 1);
  assert.equal(economy.grantRewards(paid.state, grant).payroll.reason, "already-paid");
});

// ---- The curve ---------------------------------------------------------------------------

test("the curve: typical play with time away reaches each anchor level near the owner's targets and never slower", () => {
  // The targets hold for the 60-minutes-a-day player (the decided session, Dec 18) with Paid Time Off and sparring reports on.
  const hours = typicalHoursToLevels(economy, { away: FIT_AWAY });
  for (const level of [2, 5, 10, 20, 30]) {
    const reached = hours.find((entry) => entry.level === level).hours;
    assert.ok(reached !== null && reached <= targetHours(level) * 1.05, `Level ${level}: ${reached?.toFixed(1)} h against ${targetHours(level).toFixed(1)} h`);
    assert.ok(reached >= targetHours(level) * 0.6, `Level ${level} is not much faster than its target`);
  }
  for (let index = 2; index < economy.levels.length; index += 1) {
    const step = economy.levels[index].meritTotal - economy.levels[index - 1].meritTotal;
    const before = economy.levels[index - 1].meritTotal - economy.levels[index - 2].meritTotal;
    assert.ok(step >= before, `Level ${index + 1} costs at least as much as the one before`);
  }
});

test("a player below a mode's level is never offered a plain link into it after a match, in the Field Agent menu or on Home", () => {
  const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.match(source("../../app/career/career-payroll.tsx"), /modeIsOpen\("collection"\) && <button[^>]*>[^]*?See your Collection/, "the payroll slip hides a sealed Collection");
  // The Field Agent menu became the ID card (docs/design/nav-shell/plan.md, M5): while the Collection is closed it has
  // no Packs button at all (the owner, Dec 12: closed modes are never shown; they arrive with the unlock reveal).
  assert.match(source("../../app/platform/agent-card.tsx"), /\{packs && <button type="button" onClick=\{props\.onPacks\}>/, "the ID card shows Packs only when open");
  assert.match(shellAppSource(), /packsOpen=\{packsLockedAt\(\) === null\}/, "from the Collection's lock");
  const shell = shellAppSource();
  // Replays and Personnel Files moved from the Field Agent menu to the Desk (docs/design/nav-shell/plan.md, M4): the
  // menu no longer links to them, and the Desk leaves a closed mode out altogether.
  for (const page of ["replay", "personnel"]) assert.doesNotMatch(shell, new RegExp(`goTo\\("${page}"\\)`), `the Field Agent menu has no plain link to ${page}`);
  assert.match(shell, /const sealOf = useCallback\(\(place: Place\) => \{ const lock = place\.mode \? modeAccessNow\.forMode\(place\.mode\) : null; return lock && hidden\(lock\)/, "the Desk reads each place's seal (closed, or waiting for its reveal)");
  assert.match(shell, /Boolean\(lock && \(!lock\.open \|\| awaitingReveal\(revealRecord, lock\)\)\)/);
  assert.match(source("../../app/shell/desk.tsx"), /content\.open\.map\(\(place\) => tile\(/, "the Desk links only to open places");
  assert.match(shell, /\{access\.forPage\("duel"\)\?\.open !== false && <button type="button" className="button ghost" onClick=\{\(\) => navigate\(\{ page: "duel" \}\)\}>Fight a friend<\/button>\}/, "Home's Fight a friend appears only once it is open");
  assert.match(source("../../app/home/home-card-of-the-day.tsx"), /\{libraryOpen && onBrowse && <button type="button" className="button ghost" onClick=\{onBrowse\}>Browse the Card Library<\/button>\}/, "the Card of the Day's Library link appears only once it is open");
});
