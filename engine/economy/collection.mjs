/**
 * Collections and careers (docs/packs-and-progression-plan.md): what a profile owns, how a booster
 * is opened, what a finished match pays, and which cards a table plays with.
 *
 * Pure and deterministic: every function takes a career state and returns a new one, and every
 * random result comes from the engine's seeded Rng. All numbers, packs, unlocks and rewards are
 * read from content/packs.json, so nothing here knows a card, a Character or a Boss by name or id.
 * Storage, clocks and the browser live in app/career/career.ts.
 *
 * This file is the facade: createEconomy builds the economy context `e` once (the catalog, the rules and the track,
 * precomputed) and binds the functions of its parts to it:
 *   - career-schema.mjs: the career's schema, the level track, settling a career, a new career;
 *   - wallet.mjs: currencies, the wallet ledger, the one place Merit is credited, one-off grants;
 *   - packs.mjs: ownership, series, roster, boosters, Foil Sheets, the reveal, a table's card pool;
 *   - payroll.mjs: what a match, a Field Test run or a sparring sheet pays (Timesheet, Paid Time Off, Clearance);
 *   - stamps.mjs: card stamps a paid match earns, and foil-order progress a retuned track converts;
 *   - migrations.mjs: a retuned track, one collection, merging two copies of a career;
 *   - full-pay.mjs: which of two contexts pays a match Auto played (the base, or its hand-rate view: earnRules.fullPay).
 */
import { stampLadder } from "./card-stamps.mjs";
import { validateTimesheetRules } from "./timesheet.mjs";
import { validatePaidTimeOffRules } from "./paid-time-off.mjs";
import { CAREER_SCHEMA, COLLECTION_MIGRATION, careerSchemaOps, trackMilestones } from "./career-schema.mjs";
import { FOIL_SHEET, STUB, bookWallet, lifetimeMerit, walletOps } from "./wallet.mjs";
import { ownedFoils, packsOps } from "./packs.mjs";
import { payrollOps, shareOut } from "./payroll.mjs";
import { migrationsOps } from "./migrations.mjs";
import { stampsOps } from "./stamps.mjs";
import { fullPayEarnRules, fullPayStatus, payRouted } from "./full-pay.mjs";

export { CAREER_SCHEMA, COLLECTION_MIGRATION, shareOut };

/**
 * Every reason a Clearance rules block (packs.json earnRules.clearance) cannot be used. Each weight is the share of a
 * source's Merit that counts toward the Clearance Level, in [0, 1]; "hand" and "watched" are required, and so is every
 * Timesheet source, so a new way to earn without the player must say how much it counts before it pays.
 */
export function validateClearanceRules(rules, timesheetRules = null) {
  if (!rules || typeof rules !== "object") return ["clearance: not an object"];
  const errors = [];
  const weights = rules.weights && typeof rules.weights === "object" ? rules.weights : {};
  for (const [id, weight] of Object.entries(weights)) if (!(typeof weight === "number" && weight >= 0 && weight <= 1)) errors.push(`clearance weight ${id}: must be in [0, 1]`);
  const required = ["hand", "watched", ...Object.keys(timesheetRules?.sources ?? {})];
  for (const id of required) if (weights[id] === undefined) errors.push(`clearance: no weight for ${id}`);
  const bySpeed = rules.watchedBySpeed ?? {};
  for (const [speed, weight] of Object.entries(bySpeed)) {
    if (!(Number(speed) >= 1)) errors.push(`clearance watchedBySpeed ${speed}: speed must be a number from 1`);
    if (!(typeof weight === "number" && weight >= 0 && weight <= (weights.watched ?? 1))) errors.push(`clearance watchedBySpeed ${speed}: must be in [0, watched]`);
  }
  const speeds = Object.keys(bySpeed).map(Number).sort((a, b) => a - b);
  if (speeds.some((speed, index) => index > 0 && bySpeed[speed] > bySpeed[speeds[index - 1]])) errors.push("clearance watchedBySpeed: a faster speed must not count more");
  if (rules.handOffFullCreditShare !== undefined && !(rules.handOffFullCreditShare >= 0 && rules.handOffFullCreditShare <= 1)) errors.push("clearance: handOffFullCreditShare must be in [0, 1]");
  return errors;
}

/** The subtype a Boss Profile card carries in the printing's card list (content/editions/second-printing/runtime.json). */
export const BOSS_PROFILE_SUBTYPE = "Boss Profile";

/**
 * The card catalog createEconomy needs, from the shared fighters and the Second Printing: the fighters (cards in
 * packs.json's Character deck, kept from content/cards.json), the Boss Profiles (the printing's cards of subtype "Boss
 * Profile", filed under packs.json's Boss Profile deck) and the collectible cards. Any other card passed is ignored.
 * A Boss Profile written for a later Boss rules revision (`bossRevision`, docs/boss-encounter-v2.md) is not in the
 * collection yet: only the Boss preview deals it, until the owner signs it off and gives it an unlock.
 */
export function economyCards(packs, { fighters = [], printed = [], collectible = [] }) {
  const { characters, bosses } = packs.unlockables;
  return [
    ...fighters.filter((card) => card.deck === characters.deck),
    ...printed.filter((card) => card.subtype === BOSS_PROFILE_SUBTYPE && !card.bossRevision).map((card) => ({ ...card, deck: bosses.deck })),
    ...collectible,
  ];
}

/** The catalog part of the economy context: the series, packs, levels and collectible cards, by id. */
function catalogContext(packs, cards, stamps, { secondPrintingSeries, migration, reprints }) {
  const ladder = stamps ? stampLadder(stamps) : null;
  const cardsById = new Map(cards.map((card) => [card.catalogId, card]));
  const printing = packs.secondPrinting ?? {};
  const keyPrefix = printing.keyPrefix ?? "SP:";
  // Only cards the catalog holds are dealt, so a series follows the collectible list.
  const boosterSeries = (secondPrintingSeries?.series ?? []).map((entry) => ({
    id: entry.id, kind: "booster", edition: "second-printing", name: entry.name, tagline: entry.tagline, description: entry.description,
    themeBuildPaths: entry.themeBuildPaths ?? [], completionRewards: entry.completionRewards ?? printing.mirrorCompletionRewards ?? [],
    ...(entry.unlockLevel !== undefined ? { unlockLevel: entry.unlockLevel } : {}), ...(entry.boosterRules ? { boosterRules: entry.boosterRules } : {}), ...(entry.look ? { look: entry.look } : {}),
    cards: (entry.cards ?? []).filter((card) => cardsById.has(card.catalogId)),
  })).filter((pack) => pack.cards.length);
  // Starter Kits are retired (cut-over M12): none is offered any more, and a kit an older career chose (its
  // `starterKits`) owns nothing by itself. Their card lists are migration data, read by one reader: the one-collection
  // migration, which files each kit card's twin for a career saved before it ran.
  const retiredKits = new Map((migration?.retiredKits ?? []).map((kit) => [kit.id, kit.cards]));
  const renames = reprints?.cards ?? {};
  const allPacks = [...packs.packs, ...boosterSeries];
  const packById = new Map(allPacks.map((pack) => [pack.id, pack]));
  // The retired First Printing boosters (migration data): closed records, never opened again, each with the series it
  // became and the plain catalog IDs it held. A career that completed one before the switch keeps what completing it
  // earned (its fighter, Gold Stars, title), which is what the series it became pays; nobody else sees them.
  const retired = packs.unlockEverything ? [] : (migration?.retiredSeries ?? []).filter((entry) => packById.has(entry.series))
    .map((entry) => ({ id: entry.id, name: entry.name, successor: entry.series, ids: entry.cards ?? [] }));
  /** The series each retired First Printing booster became, by the booster's id. */
  const retiredSeries = new Map(retired.map((entry) => [entry.id, entry.successor]));
  const packIds = (pack) => pack.cards.map((entry) => entry.catalogId);
  const boosters = allPacks.filter((pack) => pack.kind === "booster");
  const everyProfile = packs.packs.filter((pack) => pack.grant === "every-profile");
  // A fighter reserved on the track before its card is written carries `comingSoon`; once the card exists it is an
  // ordinary unlock, so the flag is dropped here and every screen shows the real fighter.
  const arrived = (reward) => (reward.comingSoon && cardsById.has(reward.catalogId) ? (({ comingSoon, ...rest }) => rest)(reward) : reward);
  const levels = [...packs.levelTrack.levels].sort((left, right) => left.level - right.level).map((entry) => ({ ...entry, rewards: entry.rewards.map(arrived) }));
  const finalLevel = levels[levels.length - 1];
  const unlockEverything = Boolean(packs.unlockEverything);
  const { characters, bosses } = packs.unlockables;
  const collectibleDecks = new Set(packs.collection.collectibleDecks);
  const collectibleIds = cards.filter((card) => collectibleDecks.has(card.deck)).map((card) => card.catalogId);
  const collectibleSet = new Set(collectibleIds);
  const boosterIds = boosters.flatMap(packIds);
  return { packs, cards, ladder, cardsById, printing, keyPrefix, boosterSeries, retiredKits, renames, allPacks, packById, retired, retiredSeries, packIds, boosters, everyProfile, arrived, levels, finalLevel, unlockEverything, characters, bosses, collectibleDecks, collectibleIds, collectibleSet, boosterIds };
}

/** The rules part of the economy context (packs.json earnRules and boosterRules), validated once. */
function rulesContext(packs, { levels }) {
  const cardsPerPack = packs.boosterRules.cardsPerPack;
  const earn = packs.earnRules;
  const timesheetRules = earn.timesheet ?? null;
  if (timesheetRules) { const errors = validateTimesheetRules(timesheetRules); if (errors.length) throw new Error(errors.join("; ")); }
  const ptoRules = earn.paidTimeOff ?? null;
  if (ptoRules) { const errors = validatePaidTimeOffRules(ptoRules); if (errors.length) throw new Error(errors.join("; ")); }
  const clearanceRules = earn.clearance ?? null;
  if (clearanceRules) { const errors = validateClearanceRules(clearanceRules, timesheetRules); if (errors.length) throw new Error(errors.join("; ")); }
  const stubRate = earn.currencies.find((currency) => currency.id === STUB)?.exchangeRate ?? 3;
  const foilRules = packs.boosterRules.foil ?? null;
  /** What finishing a series pays: its list, or the single reward older packs.json files carry. */
  const seriesRewards = (pack) => pack.completionRewards ?? (pack.completionReward ? [pack.completionReward] : []);
  const foilDraw = foilRules?.draw ?? null;
  // Every earn-rule currency is a wallet balance: a track reward of that kind adds its count to the wallet.
  const walletCurrencies = new Set(earn.currencies.map((currency) => currency.id).filter((id) => id !== packs.levelTrack.currency));
  const levelByNumber = new Map(levels.map((entry) => [entry.level, entry]));
  const curveRevision = packs.levelTrack.curveRevision ?? 1;
  const previousRevisions = new Map((packs.levelTrack.previousRevisions ?? []).map((entry) => [entry.revision, entry]));
  const foilCurrency = foilDraw?.currency ?? null;
  const revealRules = packs.boosterRules.reveal ?? { teasers: [], maxTeased: 0, flipMs: {} };
  const firstPackRules = packs.boosterRules.firstPack ?? null;
  return { firstPackRules, cardsPerPack, earn, timesheetRules, ptoRules, clearanceRules, stubRate, foilRules, seriesRewards, foilDraw, walletCurrencies, levelByNumber, curveRevision, previousRevisions, foilCurrency, revealRules };
}

/** The track part of the economy context: where each mode, fighter, series, printing and Forge slot opens. */
function trackContext({ levels, finalLevel, characters, bosses, retired, boosters, allPacks, packById, packIds, seriesRewards }) {
  // Modes open by Clearance Level (an "unlock-mode" reward; Level 1 means open from the start). Not in the table: open.
  const modeLevel = new Map();
  for (const { level, rewards } of levels) for (const reward of rewards) if (reward.kind === "unlock-mode" && !modeLevel.has(reward.mode)) modeLevel.set(reward.mode, level);

  // Where each Character or Boss Profile comes from: starting, a Clearance Level, or a series.
  const rosterSource = new Map();
  for (const entry of [...characters.starting, ...bosses.starting]) rosterSource.set(entry.catalogId, { kind: "starting" });
  for (const { level, rewards } of levels) for (const reward of rewards) if (reward.catalogId) rosterSource.set(reward.catalogId, { kind: "level", level });
  // A fighter paid by a series: completing any series that pays it unlocks it, a retired booster a career completed
  // included; `series` names the last one listed (an open series, never a retired one).
  const payers = [...retired.map((entry) => ({ id: entry.id, rewards: seriesRewards(packById.get(entry.successor)) })), ...boosters.map((pack) => ({ id: pack.id, rewards: seriesRewards(pack) }))];
  for (const payer of payers) for (const reward of payer.rewards) if (reward.kind === "unlock-character" && reward.catalogId) {
    const earlier = rosterSource.get(reward.catalogId);
    rosterSource.set(reward.catalogId, { kind: "series", series: payer.id, anyOf: [...(earlier?.kind === "series" ? earlier.anyOf : []), payer.id] });
  }
  // The Clearance Level each series opens at: its own `unlockLevel`, else the level-track reward that announces it.
  const seriesLevel = new Map();
  for (const { level, rewards } of levels) for (const reward of rewards) if (reward.kind === "unlock-booster" && !seriesLevel.has(reward.pack)) seriesLevel.set(reward.pack, level);
  for (const pack of boosters) if (pack.unlockLevel !== undefined) seriesLevel.set(pack.id, Math.min(finalLevel.level, Math.max(levels[0].level, pack.unlockLevel)));
  const packOfCard = new Map(allPacks.flatMap((pack) => packIds(pack).map((catalogId) => [catalogId, pack])));
  // Printings cleared for play on the level track (an "unlock-edition" reward); a printing with no such reward needs none.
  const editionLevel = new Map();
  for (const { level, rewards } of levels) for (const reward of rewards) if (reward.kind === "unlock-edition" && !editionLevel.has(reward.edition)) editionLevel.set(reward.edition, level);
  // Forge Five slots opened on the level track (a "forge-slot" reward), in slot order: the level each slot opens at.
  const forgeSlotLevels = levels.flatMap(({ level, rewards }) => rewards.filter((reward) => reward.kind === "forge-slot").map(() => level));
  return { modeLevel, rosterSource, payers, seriesLevel, packOfCard, editionLevel, forgeSlotLevels };
}

/** Bind every part's functions to the context `e` (each part reads its rules and its sibling functions from it). */
function bindContext(e) {
  for (const ops of [careerSchemaOps, walletOps, packsOps, payrollOps, stampsOps, migrationsOps]) {
    for (const [name, op] of Object.entries(ops)) e[name] = (...args) => op(e, ...args);
  }
  e.milestones = trackMilestones(e);
  return e;
}

/** The share of a match receipt Auto played: all of one played without its player, else its Auto turns' share. */
function receiptAutoShare(e, receipt) {
  if (e.unattendedSource(receipt)) return 1;
  const turns = Number(receipt.control?.turns) || 0;
  return turns > 0 ? Math.min(1, (Number(receipt.control?.autoTurns) || 0) / turns) : 0;
}

/**
 * Pay what Auto played through full pay (full-pay.mjs, earnRules.fullPay): a match and a Ladder run's commendation are
 * routed by their Auto share, mode and the day's allowances (`noTickets`: full pay once its Tickets are used up); a
 * sparring sheet (time away, bounded by its Timesheet room) and a Job Board fee (bounded by its contract) always pay by
 * the hand-rate rules. `fullPay(state, day)` is the meter.
 */
function routeAutoPay(e, full, noTickets) {
  const contexts = { base: { ...e, applyMatchResult: e.applyMatchResult, applyFieldTestRun: e.applyFieldTestRun }, full, noTickets };
  e.applyMatchResult = (state, receipt) => payRouted(contexts, "applyMatchResult", state, receipt, { autoShare: receiptAutoShare(e, receipt), event: receipt.event, day: receipt.day ?? null });
  e.applyFieldTestRun = (state, run) => payRouted(contexts, "applyFieldTestRun", state, run, { autoShare: 1 - Math.min(1, Math.max(0, Number(run.foughtShare ?? 1) || 0)), event: "field-test", day: run.day ?? null });
  e.applySparringSheet = full.applySparringSheet;
  // What the mat's running estimate and Story's words read: Auto on full pay pays as by hand.
  e.autoMeritShare = full.autoMeritShare;
  e.applyJobBoard = full.applyJobBoard;
  e.fullPay = (state, day) => fullPayStatus(e.earn.fullPay, e.timesheetRules, state, day, e.stubRate);
}

/**
 * Bind the economy to one packs.json, one card catalog and the booster series. Everything is precomputed once, so the
 * returned functions are cheap enough to call on every render.
 *
 * `cards` is every card the economy can name: the collectible cards (keys "SP:" + catalog ID, content/editions/
 * second-printing/collectible.json) and the unlockable fighters and Boss Profiles (packs.json unlockables decks). No
 * other card is needed. Options:
 *   - `secondPrintingSeries` (content/editions/second-printing/series.json): the booster series, each with its own card
 *     list and the Clearance Level it opens at (`unlockLevel`), and optionally its own `boosterRules` (cardsPerPack,
 *     foil.chance) over packs.json's and a `look` (its bag's colours) for the app.
 *   - `migration` (content/editions/second-printing/migration.json): the retired Starter Kits' and First Printing
 *     boosters' plain catalog IDs, for careers saved before the switch (the one-collection migration, and what a retired
 *     booster a career completed still earns); `reprints` (…/reprints.json): the renamed cards' names, for the
 *     migration's summary.
 */
export function createEconomy(packs, cards, stamps = null, { secondPrintingSeries = null, migration = null, reprints = null } = {}) {
  const catalog = catalogContext(packs, cards, stamps, { secondPrintingSeries, migration, reprints });
  const rules = rulesContext(packs, catalog);
  const track = trackContext({ ...catalog, ...rules });
  const e = bindContext({ ...catalog, ...rules, ...track });
  const fullEarn = fullPayEarnRules(packs.earnRules);
  const bindRules = (earnRules) => bindContext({ ...catalog, ...rulesContext({ ...packs, earnRules }, catalog), ...track });
  if (fullEarn) routeAutoPay(e, bindRules(fullEarn), bindRules(fullPayEarnRules(packs.earnRules, { ticketsUsedUp: true })));
  const pick = (names) => Object.fromEntries(names.map((name) => [name, e[name]]));
  return {
    ...pick(["packs", "unlockEverything", "cardsPerPack", "boosters", "everyProfile", "levels", "curveRevision", "forgeSlotLevels", "seriesRewards", "foilRules", "foilCurrency", "timesheetRules", "clearanceRules"]),
    stampLadder: e.ladder, FOIL_SHEET, bookWallet, lifetimeMerit, ownedFoils, isCollectible: (catalogId) => e.collectibleSet.has(catalogId),
    ...pick(["migrateToOneCollection", "levelFor", "levelOf", "levelProgress", "progressOf", "quarterThreshold", "trackPosition", "earnedTrackRewards", "upcomingMilestones", "modeUnlockLevel", "diplomaFor",
      "ownedCards", "seriesStatus", "unlockedRoster", "editionUnlockLevel", "editionUnlocked", "forgeSlotsOpen", "unlockSource", "revealPlan", "collectionScore",
      "collectionComplete", "foilsComplete", "nothingLeftToCollect", "foilPool", "foilDrawBlocker", "drawFoil", "ticketUse", "foilTally", "settle", "migrateCurve", "newCareer", "boosterBlocker", "openBooster", "firstPackOffer", "claimCard",
      "applyMatchResult", "applyFieldTestRun", "applyWeeklyBoss", "applyJobBoard", "applyPunchCard", "grantRewards", "timesheet", "fullPay", "paidTimeOff", "clearanceWeight", "autoMeritShare", "applyPaidTimeOffHours", "applySparringSheet",
      "manifest", "poolIsPlayable", "resolveMatchPool", "mergeCareers", "chapterReplayShare"]),
  };
}
