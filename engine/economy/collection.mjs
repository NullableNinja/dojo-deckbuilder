/**
 * Collections and careers (docs/packs-and-progression-plan.md): what a profile owns, how a booster
 * is opened, what a finished match pays, and which cards a table plays with.
 *
 * Pure and deterministic: every function takes a career state and returns a new one, and every
 * random result comes from the engine's seeded Rng. All numbers, packs, unlocks and rewards are
 * read from content/packs.json, so nothing here knows a card, a Character or a Boss by name or id.
 * Storage, clocks and the browser live in app/career/career.ts.
 */
import { Rng } from "../rng.mjs";

/**
 * The career's schema. 3: the wallet ledger. A build from before it (schema 2) reads a ledger career as newer, so its
 * guard stops it from storing or syncing a copy without the ledger. A schema-2 career opens its ledger on the way in
 * (what it holds is the baseline), so nothing about reading older careers changes.
 */
export const CAREER_SCHEMA = 3;
/** The version of the one-collection migration (cut-over M10), kept on the career as `collectionMigration.version`. */
export const COLLECTION_MIGRATION = 1;
import { mergeUsage, recordPlays, stampLadder, stampsOf } from "./card-stamps.mjs";
import { chargeTimesheet, mergeTimesheets, readTimesheet, timesheetExempt, timesheetStatus, validateTimesheetRules } from "./timesheet.mjs";
import { creditPaidTimeOff, mergePaidTimeOff, readPaidTimeOff, spendPaidTimeOff, validatePaidTimeOffRules } from "./paid-time-off.mjs";
const TICKET = "booster-ticket";
const STUB = "ticket-stub";
/** The Foil Sheet wallet kind (the platform team's foil economy; app/collection/foil-sheet-adapter.ts reads it). */
const FOIL_SHEET = "foil-sheet";
/** Series rewards paid into the wallet once, when the series completes; the other kinds are derived from completion. */
const WALLET_REWARDS = new Set([TICKET, STUB, FOIL_SHEET]);
const QUARTERS = [25, 50, 75];
/** The wallet ledger source of the starter grant: the same for every career, so it is never counted twice. */
const STARTER_SOURCE = "starter";
const ZONES = ["High", "Mid", "Low"];

const cardZones = (card) => (String(card.zone ?? "").trim() === "Any" ? ZONES : String(card.zone ?? "").split(/,\s*/).filter((zone) => ZONES.includes(zone)));
const sortedUnique = (values) => [...new Set(values)].sort();
const wholeMerit = (value) => Math.round(value);
/** `total` split over `weights` in proportion, in whole numbers that add up to it (largest remainder, ties to the earlier). */
export function shareOut(total, weights) {
  const sum = weights.reduce((acc, weight) => acc + weight, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (total * weight) / sum);
  const parts = exact.map(Math.floor);
  let left = total - parts.reduce((acc, part) => acc + part, 0);
  const order = exact.map((value, index) => [value - Math.floor(value), index]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, index] of order) { if (left <= 0) break; parts[index] += 1; left -= 1; }
  return parts;
}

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
const BOSS_PROFILE_SUBTYPE = "Boss Profile";

/**
 * The card catalog createEconomy needs, from the shared fighters and the Second Printing: the fighters (cards in
 * packs.json's Character deck, kept from content/cards.json), the Boss Profiles (the printing's cards of subtype "Boss
 * Profile", filed under packs.json's Boss Profile deck) and the collectible cards. Any other card passed is ignored.
 */
export function economyCards(packs, { fighters = [], printed = [], collectible = [] }) {
  const { characters, bosses } = packs.unlockables;
  return [
    ...fighters.filter((card) => card.deck === characters.deck),
    ...printed.filter((card) => card.subtype === BOSS_PROFILE_SUBTYPE).map((card) => ({ ...card, deck: bosses.deck })),
    ...collectible,
  ];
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

  // ---- Levels -------------------------------------------------------------------------------
  /** Clearance Level for a Merit total. */
  function levelFor(merit) {
    return levels.reduce((reached, entry) => (merit >= entry.meritTotal ? entry.level : reached), levels[0].level);
  }

  /**
   * A career's Clearance Level: the level its Merit reaches, never below the highest level it has held (`levelFloor`).
   * Nobody is ever demoted: a retuned curve or a Merit total that goes down keeps the level the player had.
   */
  function levelOf(state) {
    if (!state) return levels[0].level;
    return Math.max(levelFor(state.merit), Math.min(finalLevel.level, Number(state.levelFloor) || levels[0].level));
  }

  /** The Merit at which a level's quarter milestone pays (25, 50 or 75 per cent of the way to the next level). */
  function quarterThreshold(level, quarter) {
    const entry = levelByNumber.get(level);
    const next = levelByNumber.get(level + 1);
    if (!entry || !next) return null;
    return entry.meritTotal + Math.ceil(((next.meritTotal - entry.meritTotal) * quarter) / 100);
  }

  /** Every milestone on the track in Merit order: each level-up, and each quarter that has rewards. */
  const milestones = levels.flatMap((entry) => [
    { key: `level:${entry.level}`, level: entry.level, quarter: null, merit: entry.meritTotal, rewards: entry.rewards },
    ...QUARTERS.filter((quarter) => entry.quarters?.[quarter]?.length && levelByNumber.has(entry.level + 1))
      .map((quarter) => ({ key: `${entry.level}:${quarter}`, level: entry.level, quarter, merit: quarterThreshold(entry.level, quarter), rewards: entry.quarters[quarter] })),
  ]).sort((left, right) => left.merit - right.merit || (left.quarter ?? 0) - (right.quarter ?? 0));

  /**
   * Where a career stands on the track for collectibles: its level plus the quarters of that level it has claimed
   * (7.75 = Level 7 and its 75% milestone). Cosmetics on a quarter carry that position as their `level`.
   */
  function trackPosition(state) {
    if (unlockEverything) return Infinity;
    const level = levelOf(state);
    const reached = QUARTERS.filter((quarter) => quarterReached(state, level, quarter));
    return level + Math.max(0, ...reached) / 100;
  }

  /** A quarter milestone is held once claimed, or once the Merit reaches it (derived, like a level: a career past it has it). */
  function quarterReached(state, level, quarter) {
    if (!state) return false;
    if ((state.claimedQuarters ?? []).includes(`${level}:${quarter}`)) return true;
    const threshold = quarterThreshold(level, quarter);
    return threshold !== null && (state.merit >= threshold || levelOf(state) > level);
  }

  /** Every track reward this career has earned: the level-ups it holds and the quarter milestones it has reached. */
  function earnedTrackRewards(state) {
    const level = unlockEverything ? Infinity : levelOf(state);
    return milestones.filter((entry) => (entry.quarter === null ? entry.level <= level : unlockEverything || quarterReached(state, entry.level, entry.quarter)))
      .flatMap((entry) => entry.rewards.map((reward) => ({ ...reward, level: entry.level, quarter: entry.quarter })));
  }

  /** The milestones still ahead of a career, nearest first (for "next reward" lines). */
  function upcomingMilestones(state, count = 3) {
    const quarters = new Set(state?.claimedQuarters ?? []);
    const level = levelOf(state);
    return milestones.filter((entry) => (entry.quarter === null ? entry.level > level : !quarters.has(entry.key) && entry.level >= level)).slice(0, count);
  }

  /** The Clearance Level a mode opens at (1: from the start), or null for a mode the track does not gate. */
  const modeUnlockLevel = (mode) => modeLevel.get(mode) ?? null;

  /** Progress inside the current level, for meters. After the last level it counts toward the next bonus reward. */
  function levelProgress(merit) {
    const level = levelFor(merit);
    const next = levels.find((entry) => entry.level === level + 1);
    if (next) {
      const floor = levels.find((entry) => entry.level === level).meritTotal;
      return { level, maxed: false, floor, next: next.meritTotal, into: merit - floor, span: next.meritTotal - floor };
    }
    const span = packs.levelTrack.afterFinalLevel?.meritPerReward ?? 0;
    const into = span ? (merit - finalLevel.meritTotal) % span : 0;
    return { level, maxed: true, floor: merit - into, next: span ? merit - into + span : null, into, span };
  }

  /**
   * levelProgress for a career, with its quarter milestones: a level held by the floor (above what its Merit reaches)
   * shows that level with nothing into it yet.
   */
  function progressOf(state) {
    const level = levelOf(state);
    const merit = Math.max(state?.merit ?? 0, levelByNumber.get(level)?.meritTotal ?? 0);
    const progress = levelProgress(merit);
    const claimed = new Set(state?.claimedQuarters ?? []);
    const entry = levelByNumber.get(progress.level);
    const quarters = progress.maxed || !entry ? [] : QUARTERS.filter((quarter) => entry.quarters?.[quarter]?.length).map((quarter) => ({ quarter, merit: quarterThreshold(progress.level, quarter), claimed: claimed.has(`${progress.level}:${quarter}`), rewards: entry.quarters[quarter] }));
    return { ...progress, quarters };
  }

  /** The diploma for a level (diplomas borrow the Belt colours). */
  function diplomaFor(level) {
    return [...packs.levelTrack.diplomas].filter((diploma) => diploma.fromLevel <= level).pop() ?? packs.levelTrack.diplomas[0];
  }

  // ---- Ownership ----------------------------------------------------------------------------
  /** Every collectible card the profile owns: every-profile packs and opened cards (booster pulls, migrated twins). */
  function ownedCards(state) {
    if (unlockEverything) return new Set(collectibleIds);
    return new Set([...everyProfile.flatMap(packIds), ...state.opened.filter((id) => cardsById.has(id))]);
  }

  /**
   * What a career saved before the migration owned: ownedCards, every key it opened (First Printing IDs included, which
   * the catalog no longer holds) and the cards of the retired Starter Kits it chose.
   */
  const ownedBeforeMigration = (state) => new Set([...ownedCards(state), ...state.opened, ...(state.starterKits ?? []).flatMap((id) => retiredKits.get(id) ?? [])]);

  /**
   * Every series' standing for a career: each retired First Printing booster first (closed: never unlocked, complete
   * only for a career that collected it before the switch, counted from the plain IDs it opened), then each booster series.
   */
  function seriesStatus(state, owned = ownedCards(state)) {
    const level = levelOf(state);
    const foils = new Set(state.foils ?? []);
    const standing = (ids, holds) => {
      const have = ids.filter(holds).length;
      const foiled = ids.filter((id) => foils.has(id)).length;
      return { foils: foiled, gilded: Boolean(foilRules) && ids.length > 0 && foiled === ids.length, owned: have, total: ids.length, complete: have === ids.length };
    };
    const paid = (rewards) => ({ rewards, completionReward: rewards.find((reward) => reward.kind === "unlock-character") ?? null });
    const open = boosters.map((pack) => ({
      id: pack.id, name: pack.name, edition: pack.edition ?? "first-printing", ...standing(packIds(pack), (id) => owned.has(id)),
      unlockLevel: seriesLevel.get(pack.id) ?? null, unlocked: unlockEverything || (seriesLevel.has(pack.id) && level >= seriesLevel.get(pack.id)),
      ...paid(seriesRewards(pack)), cardsPerPack: pack.boosterRules?.cardsPerPack ?? cardsPerPack, look: pack.look ?? null,
    }));
    const opened = new Set(state.opened ?? []);
    const closed = retired.map((entry) => ({
      id: entry.id, name: entry.name, edition: "first-printing", retired: true, successor: entry.successor, ...standing(entry.ids, (id) => opened.has(id)),
      unlockLevel: null, unlocked: false, ...paid(seriesRewards(packById.get(entry.successor))), cardsPerPack, look: null,
    }));
    return [...closed, ...open];
  }

  function unlockedRoster(state, owned = ownedCards(state)) {
    const all = (deck) => cards.filter((card) => card.deck === deck).map((card) => card.catalogId);
    if (unlockEverything) return { characters: new Set(all(characters.deck)), bosses: new Set(all(bosses.deck)) };
    const level = levelOf(state);
    // A claimed series was completed once: when its list later grows (the retired kits' cards joined three series in
    // M12), the fighter it unlocked stays unlocked while the career collects the new cards.
    const completed = new Set([...seriesStatus(state, owned).filter((series) => series.complete).map((series) => series.id), ...(state.claimedSeries ?? [])]);
    // Fighters and Bosses a career held under an earlier track stay unlocked (a retuned table never takes one away).
    const kept = new Set(state.keptRoster ?? []);
    const unlocked = (catalogId) => {
      const source = rosterSource.get(catalogId);
      return kept.has(catalogId) || source?.kind === "starting" || (source?.kind === "level" && level >= source.level) || (source?.kind === "series" && source.anyOf.some((id) => completed.has(id)));
    };
    return { characters: new Set(all(characters.deck).filter(unlocked)), bosses: new Set(all(bosses.deck).filter(unlocked)) };
  }

  /** The Clearance Level that clears a printing for play, or null when it needs no clearing. */
  const editionUnlockLevel = (edition) => editionLevel.get(edition) ?? null;

  /** Whether this profile has cleared a printing for play. Derived from Merit, so a career past the level has it at once. */
  function editionUnlocked(state, edition) {
    if (unlockEverything || !editionLevel.has(edition)) return true;
    return levelOf(state) >= editionLevel.get(edition);
  }

  /**
   * The Forge Five slots this profile has opened: one for each "forge-slot" reward at or below its Clearance Level
   * (every one when everything is unlocked). Derived from Merit, like a cleared printing. No profile (null): Level 1's.
   */
  function forgeSlotsOpen(state) {
    if (unlockEverything) return forgeSlotLevels.length;
    const level = levelOf(state);
    return forgeSlotLevels.filter((opensAt) => opensAt <= level).length;
  }

  /** How a card, Character or Boss is obtained, for sealed envelopes and the Dossier. */
  function unlockSource(catalogId) {
    const roster = rosterSource.get(catalogId);
    if (roster?.kind === "series") { const { anyOf: _either, ...source } = roster; return { ...source, seriesName: packById.get(roster.series)?.name ?? roster.series }; }
    if (roster) return roster;
    const pack = packOfCard.get(catalogId);
    if (!pack) return { kind: "standard" };
    if (pack.kind === "booster") return { kind: "booster", series: pack.id, seriesName: pack.name, level: seriesLevel.get(pack.id) ?? null };
    return { kind: pack.grant === "every-profile" ? "every-profile" : "starter-kit", pack: pack.id, packName: pack.name };
  }

  const collectionComplete = (state) => {
    const owned = ownedCards(state);
    return boosterIds.every((id) => owned.has(id));
  };

  // ---- Foils ----------------------------------------------------------------------------------
  /** Cards this profile holds in foil (a foil copy is owned on top of the plain one). */
  const ownedFoils = (state) => new Set(state.foils ?? []);
  /** Every booster card is held in foil (always true when the packs have no foil rules). */
  const foilsComplete = (state) => { if (!foilRules) return true; const foils = ownedFoils(state); return boosterIds.every((id) => foils.has(id)); };
  /** Done collecting: every booster card owned. Tickets then turn into Merit (foils come from Foil Sheets, not tickets). */
  const nothingLeftToCollect = (state) => collectionComplete(state);

  // ---- Rewards ------------------------------------------------------------------------------
  const addWallet = (wallet, currency, amount) => ({ ...wallet, [currency]: Math.max(0, (wallet[currency] ?? 0) + amount) });

  /** A reward's wallet effect: every earn-rule currency (Booster Tickets, Ticket Stubs, Foil Sheets) adds its count. */
  const payRewards = (wallet, rewards) => rewards.reduce((next, reward) => (walletCurrencies.has(reward.kind) ? addWallet(next, reward.kind, reward.count ?? 1) : next), wallet);

  // ---- The wallet ledger --------------------------------------------------------------------
  // The wallet is a balance derived from a ledger: per source, the totals of each currency earned and spent
  // (`{ [source]: { earned: { currency: n }, spent: { currency: n } } }`). A source is a device (the career store stamps
  // `ledgerSource`, which never travels in a record), the starter grant every new career shares, or a career saved
  // before the ledger. Totals only grow, so copies merge by the larger total of each source and currency (a PN
  // counter): a spend is never undone, the same copy merged twice adds nothing, and two devices' earnings add up.
  /** The source a career's own wallet changes are booked to: its device, or (engine callers with none) its profile. */
  const sourceOf = (state) => state.ledgerSource ?? `profile:${state.profileId}`;
  const sortedObject = (object) => Object.fromEntries(Object.entries(object).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)));
  const currenciesOf = (...wallets) => [...new Set(wallets.flatMap((wallet) => Object.keys(wallet ?? {})))];

  const LEGACY_PREFIX = "legacy:";
  /**
   * The sources a balance counts. A career saved before the ledger already holds its starter grant inside its
   * `legacy:` baseline, so once any such baseline is in the ledger the shared starter grant is not counted again: a
   * fresh device signing in to an old career adds nothing, and two old careers still add up in full.
   */
  const countedEntries = (ledger) => {
    const hasLegacy = Object.keys(ledger).some((source) => source.startsWith(LEGACY_PREFIX));
    return Object.entries(ledger).filter(([source]) => !(hasLegacy && source === STARTER_SOURCE)).map(([, entry]) => entry);
  };

  /** Each currency's balance: everything earned less everything spent, over every counted source. */
  function ledgerBalance(ledger) {
    const balance = {};
    for (const { earned = {}, spent = {} } of countedEntries(ledger)) {
      for (const [currency, amount] of Object.entries(earned)) balance[currency] = (balance[currency] ?? 0) + amount;
      for (const [currency, amount] of Object.entries(spent)) balance[currency] = (balance[currency] ?? 0) - amount;
    }
    return balance;
  }

  /** A `wallet` difference as one source's earned and spent totals. */
  function asEntry(difference) {
    const entry = { earned: {}, spent: {} };
    for (const [currency, amount] of Object.entries(difference)) if (amount) entry[amount > 0 ? "earned" : "spent"][currency] = Math.abs(amount);
    return entry;
  }

  /**
   * A career saved before the ledger: what it holds today is its baseline, earned under `legacy:<profileId>` with
   * nothing spent, so nothing is clawed back. Two copies of the same old career merge to the same balance (never twice
   * it), and two different old careers add up as they always did.
   */
  function openLedger(state) {
    if (state.ledger) return state;
    return { ...state, ledger: { [`${LEGACY_PREFIX}${state.profileId}`]: asEntry(state.wallet ?? {}) } };
  }

  /**
   * Book the wallet's change since the ledger last saw it to `source` (earned when it grew, spent when it shrank). A
   * ledger below zero (two devices spent the same tickets before they met) shows an empty wallet and keeps the debt:
   * what is earned next pays it off first, so a merge never forgives a spend by minting it back.
   */
  function bookWallet(state, source = sourceOf(state)) {
    const opened = openLedger(state);
    const held = walletOfLedger(opened.ledger);
    const change = asEntry(Object.fromEntries(currenciesOf(opened.wallet, held).map((currency) => [currency, (opened.wallet[currency] ?? 0) - (held[currency] ?? 0)])));
    if (!Object.keys(change.earned).length && !Object.keys(change.spent).length) return opened;
    const entry = opened.ledger[source] ?? { earned: {}, spent: {} };
    const add = (totals, more) => sortedObject(Object.fromEntries(currenciesOf(totals, more).map((currency) => [currency, (totals[currency] ?? 0) + (more[currency] ?? 0)])));
    const ledger = sortedObject({ ...opened.ledger, [source]: { earned: add(entry.earned, change.earned), spent: add(entry.spent, change.spent) } });
    return { ...opened, ledger, wallet: walletOfLedger(ledger, opened.wallet) };
  }

  /** Two ledgers: the larger total of each source and currency. */
  function mergeLedgers(left, right) {
    const sources = currenciesOf(left, right).sort();
    return Object.fromEntries(sources.map((source) => [source, {
      earned: sortedObject(mergeCounts(left[source]?.earned, right[source]?.earned)),
      spent: sortedObject(mergeCounts(left[source]?.spent, right[source]?.spent)),
    }]));
  }

  /** The wallet a ledger holds, with every currency either side named (never below zero). */
  const walletOfLedger = (ledger, ...wallets) => { const balance = ledgerBalance(ledger); return Object.fromEntries(currenciesOf(...wallets, balance).map((currency) => [currency, Math.max(0, balance[currency] ?? 0)])); };

  /**
   * Claim every milestone the Merit total has reached, once each, in Merit order: each level-up and each quarter
   * milestone (25, 50 and 75 per cent of the way to the next level), plus bonus rewards after the last level.
   */
  function claimLevels(state) {
    let next = state;
    const claimed = [];
    for (const milestone of milestones) {
      if (milestone.merit > next.merit) break;
      if (milestone.quarter === null) {
        if (next.claimedLevels.includes(milestone.level)) continue;
        next = { ...next, wallet: payRewards(next.wallet, milestone.rewards), claimedLevels: [...next.claimedLevels, milestone.level].sort((left, right) => left - right) };
        claimed.push({ level: milestone.level, rewards: milestone.rewards });
      } else {
        if ((next.claimedQuarters ?? []).includes(milestone.key)) continue;
        next = { ...next, wallet: payRewards(next.wallet, milestone.rewards), claimedQuarters: [...(next.claimedQuarters ?? []), milestone.key] };
        claimed.push({ level: milestone.level, quarter: milestone.quarter, rewards: milestone.rewards });
      }
    }
    const after = packs.levelTrack.afterFinalLevel;
    if (after?.meritPerReward && next.merit >= finalLevel.meritTotal) {
      const earned = Math.floor((next.merit - finalLevel.meritTotal) / after.meritPerReward);
      for (let bonus = next.bonusRewards; bonus < earned; bonus += 1) {
        next = { ...next, wallet: payRewards(next.wallet, after.rewards), bonusRewards: bonus + 1 };
        claimed.push({ level: finalLevel.level, bonus: bonus + 1, rewards: after.rewards });
      }
    }
    const floor = Math.max(Number(next.levelFloor) || levels[0].level, levelFor(next.merit));
    if (floor !== next.levelFloor) next = { ...next, levelFloor: floor };
    return { state: next, claimed };
  }

  // ---- A retuned track: move a career saved under an earlier one --------------------------------
  /**
   * A career saved under an earlier revision of the track (content/packs.json levelTrack.previousRevisions) moves to
   * this one once: the same level and the same share of the way to the next (so nobody is demoted and nobody loses
   * progress), every fighter and Boss it had unlocked kept, the new table's `backPay` rewards paid for the levels it
   * already held, and its foil-order progress (cards stamped to the cheap order price, in completed series, not yet
   * foil) converted into Foil Sheets. A revision the data does not describe keeps its Merit as it is.
   */
  function migrateCurve(state) {
    const from = Number(state.curveRevision) || 1;
    if (from >= curveRevision) return state.claimedQuarters ? state : { ...state, claimedQuarters: [] };
    const old = previousRevisions.get(from);
    const base = { ...openLedger(state), curveRevision, claimedQuarters: state.claimedQuarters ?? [], keptRoster: state.keptRoster ?? [] };
    if (!old) return base;
    const totals = old.meritTotals;
    const oldLevel = totals.reduce((reached, total, index) => (state.merit >= total ? index + 1 : reached), 1);
    let merit;
    if (oldLevel >= totals.length) {
      const span = packs.levelTrack.afterFinalLevel?.meritPerReward ?? 0;
      merit = finalLevel.meritTotal + Math.round(((state.merit - totals.at(-1)) * span) / Math.max(1, old.afterFinalMeritPerReward ?? span));
    } else {
      const share = (state.merit - totals[oldLevel - 1]) / Math.max(1, totals[oldLevel] - totals[oldLevel - 1]);
      const low = levelByNumber.get(oldLevel)?.meritTotal ?? 0;
      const high = levelByNumber.get(oldLevel + 1)?.meritTotal ?? low;
      merit = Math.round(low + share * (high - low));
    }
    const kept = [
      ...(old.startingCharacters ?? []),
      ...Object.entries(old.characterLevels ?? {}).filter(([, level]) => level <= oldLevel).map(([id]) => id),
      ...Object.entries(old.bossLevels ?? {}).filter(([, level]) => level <= oldLevel).map(([id]) => id),
    ];
    let wallet = state.wallet;
    for (const level of state.claimedLevels ?? []) {
      const rewards = (levelByNumber.get(level)?.rewards ?? []).filter((reward) => (old.backPay ?? []).includes(reward.kind));
      wallet = payRewards(wallet, rewards);
    }
    const conversion = old.foilOrderConversion;
    if (conversion && foilDraw && ladder) {
      const foils = ownedFoils(state);
      const complete = new Set(seriesStatus(state).filter((series) => series.complete).map((series) => series.id));
      // Every finished series counts, a retired First Printing booster included (its cards by their plain IDs).
      const seriesIds = [...retired.map((entry) => [entry.id, entry.ids]), ...boosters.map((pack) => [pack.id, packIds(pack)])];
      const progressed = seriesIds.filter(([id]) => complete.has(id)).flatMap(([, ids]) => ids)
        .filter((key) => !foils.has(key) && stampsOf(state.usage?.[key], ladder).some((rung) => rung.id === conversion.stampedFrom)).length;
      wallet = addWallet(wallet, foilDraw.currency, Math.ceil(progressed / Math.max(1, conversion.cardsPerSheet ?? 1)));
    }
    // The level and the share of the way to the next are kept. A track that needs more Merit for that raises it; one
    // that needs less keeps the rest as Merit only, so lifetime Merit (and Petty Cash) never drops.
    const meritOnly = (Number(state.meritOnly) || 0) + Math.max(0, state.merit - merit);
    // The back pay is booked once per career and revision, so two copies of the same career moving merge to one.
    return bookWallet({ ...base, merit: Math.max(0, merit), meritOnly, wallet, levelFloor: Math.max(Number(state.levelFloor) || 1, oldLevel), keptRoster: [...new Set([...base.keptRoster, ...kept])].sort() }, `curve:${curveRevision}:${state.profileId}`);
  }

  /**
   * Pay the one-time part of every completed series' rewards (wallet kinds such as Foil Sheets) and record the series in
   * `claimedSeries`, so a reload, an import or a merge never pays it again. Fighters, Gold Stars and titles are derived
   * from completion itself and need no claim.
   */
  function claimSeries(state) {
    const claimed = new Set(state.claimedSeries ?? []);
    const fresh = seriesStatus(state).filter((series) => series.complete && !claimed.has(series.id));
    if (!fresh.length) return { state, claimed: [] };
    let wallet = state.wallet;
    for (const series of fresh) for (const reward of series.rewards) if (WALLET_REWARDS.has(reward.kind)) wallet = addWallet(wallet, reward.kind, reward.count ?? 1);
    const next = { ...state, wallet, claimedSeries: sortedUnique([...claimed, ...fresh.map((series) => series.id)]) };
    return { state: next, claimed: fresh.map((series) => ({ series: series.id, rewards: series.rewards })) };
  }

  /**
   * Bring a state to rest: stubs exchange for tickets, newly reached levels pay out, and once the
   * whole collection is owned every ticket turns into Merit (which can reach a level, and so on).
   */
  function settle(state) {
    let next = migrateCurve(openLedger(state));
    const report = { stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, levels: [], series: [] };
    for (let guard = 0; guard < 1000; guard += 1) {
      if (!unlockEverything) { const paid = claimSeries(next); next = paid.state; report.series.push(...paid.claimed); }
      const exchanged = Math.floor((next.wallet[STUB] ?? 0) / stubRate);
      if (exchanged) { next = { ...next, wallet: addWallet(addWallet(next.wallet, STUB, -exchanged * stubRate), TICKET, exchanged) }; report.stubsExchanged += exchanged; }
      const claimed = claimLevels(next);
      next = claimed.state; report.levels.push(...claimed.claimed);
      const tickets = next.wallet[TICKET] ?? 0;
      if (unlockEverything || !tickets || !nothingLeftToCollect(next)) break;
      const merit = tickets * packs.boosterRules.completedCollection.ticketConvertsToMerit;
      next = { ...next, merit: next.merit + merit, wallet: addWallet(next.wallet, TICKET, -tickets) };
      report.ticketsConverted += tickets; report.meritFromTickets += merit;
    }
    return { state: bookWallet(next), report };
  }

  // ---- Profiles -----------------------------------------------------------------------------
  /** A brand-new profile: the every-profile packs, the starting roster and the level-1 rewards. */
  function newCareer({ profileId, createdAt, rngSeed }) {
    const blank = {
      ledger: {}, ledgerSource: STARTER_SOURCE,
      schema: CAREER_SCHEMA, profileId, createdAt, packsRevision: packs.packsRevision, rngSeed: Number(rngSeed) >>> 0 || 1,
      packSerial: 0, starterKits: [], opened: [], packHistory: [], wallet: { [TICKET]: 0, [STUB]: 0 }, merit: 0, meritOnly: 0,
      claimedLevels: [], claimedQuarters: [], curveRevision, levelFloor: levels[0].level, keptRoster: [], modesUsed: [], claimedSeries: [], purchases: [], bonusRewards: 0, streak: { current: 0, best: 0, lastWinDay: null },
      stats: { wins: 0, losses: 0, byMode: {} }, receipts: [], openDojo: false,
    };
    // The level-1 rewards are the starter grant, booked to the source every career shares.
    const { ledgerSource: _starter, ...career } = settle(blank).state;
    return career;
  }

  // ---- Boosters -----------------------------------------------------------------------------
  /** The Rng for pack number `serial` of a profile: same seed and serial, same pack. */
  function packRng(seed, serial) {
    const rng = new Rng(((Number(seed) >>> 0) ^ Math.imul(serial + 1, 0x9e3779b1)) >>> 0 || 1);
    for (let warm = 0; warm < 4; warm += 1) rng.next();
    return rng;
  }

  /** Why a series cannot be opened right now, or null when it can. */
  function boosterBlocker(state, seriesId) {
    const series = seriesStatus(state).find((entry) => entry.id === seriesId);
    if (!series) return "unknown-series";
    if (!series.unlocked) return "locked";
    if (series.complete) return "complete";
    if ((state.wallet[TICKET] ?? 0) < 1) return "no-ticket";
    return null;
  }

  /**
   * Spend one Booster Ticket on a series. The pack holds only cards the profile does not own,
   * at most cardsPerPack of them (a series' last pack holds what is left), rolled from
   * (profile seed, pack serial), and is saved into the state before anyone sees it.
   */
  function openBooster(state, seriesId, at = null) {
    const blocker = boosterBlocker(state, seriesId);
    if (blocker) return { state, cards: [], error: blocker };
    const owned = ownedCards(state);
    const series = packIds(packById.get(seriesId));
    const sealed = series.filter((id) => !owned.has(id));
    const rng = packRng(state.rngSeed, state.packSerial);
    // A series' own boosterRules (content/editions/second-printing/series.json) override packs.json's for its packs.
    const own = packById.get(seriesId).boosterRules ?? {};
    const drawn = new Set(rng.shuffle([...sealed]).slice(0, own.cardsPerPack ?? cardsPerPack));
    const pack = series.filter((id) => drawn.has(id));
    // Foil rolls come after the shuffle from the same pack seed, so a pack's cards never depend on foils.
    const foilChance = own.foil?.chance ?? foilRules?.chance;
    // Every card is rolled, so the draws stay the same; a card already held in foil is not filed or shown again.
    const held = ownedFoils(state);
    const foils = foilRules ? pack.filter(() => rng.next() < foilChance).filter((id) => !held.has(id)) : [];
    const serial = state.packSerial + 1;
    const opened = { ...state, packSerial: serial, opened: [...state.opened, ...pack], ...(foils.length ? { foils: [...(state.foils ?? []), ...foils] } : {}), wallet: addWallet(state.wallet, TICKET, -1), packHistory: [...state.packHistory, { serial, series: seriesId, cards: pack, ...(foils.length ? { foils } : {}), at }] };
    const settled = settle(opened);
    return { state: settled.state, cards: pack, foils, error: null, report: settled.report };
  }

  // ---- Foil Sheets: one sheet draws one foil (content/packs.json boosterRules.foil.draw) ---------
  const foilCurrency = foilDraw?.currency ?? null;
  /** Every collectible card of both printings this career does not hold in foil yet: the one pool foils are drawn from. */
  // On one collection (cut-over M11) a card is foiled as its Second Printing twin, so a key that has one is not drawn.
  const hasTwin = (key) => !key.startsWith(keyPrefix) && cardsById.has(`${keyPrefix}${key}`);
  const foilPool = (state) => { const foils = ownedFoils(state); return collectibleIds.filter((key) => !foils.has(key) && !(state.collectionMigration && hasTwin(key))); };
  /** How likely each card is to be drawn: more for cards the career owns, more again for cards it has played. */
  function foilWeight(state, owned, key) {
    const weights = foilDraw?.weights ?? {};
    return (weights.base ?? 1) + (owned.has(key) ? weights.owned ?? 0 : 0) + ((state.usage?.[key]?.plays ?? 0) > 0 ? weights.played ?? 0 : 0);
  }
  /** Why a foil cannot be drawn right now, or null when it can. */
  function foilDrawBlocker(state) {
    if (!foilDraw) return "no-foils";
    if ((state.wallet[foilCurrency] ?? 0) < (foilDraw.cost ?? 1)) return "no-sheet";
    if (!foilPool(state).length) return "all-foil";
    return null;
  }
  /**
   * Spend a Foil Sheet on one foil: a card from the whole catalog not yet held in foil, weighted toward the cards the
   * career owns or has played, rolled from (profile seed, pack serial) so it is never a repeat and the same save always
   * draws the same card. Recorded in the pack history so merges keep it.
   */
  function drawFoil(state, at = null) {
    const blocker = foilDrawBlocker(state);
    if (blocker) return { state, cards: [], foils: [], error: blocker };
    const owned = ownedCards(state);
    const pool = foilPool(state);
    const weights = pool.map((key) => foilWeight(state, owned, key));
    let roll = packRng(state.rngSeed, state.packSerial).next() * weights.reduce((sum, weight) => sum + weight, 0);
    const index = Math.max(0, weights.findIndex((weight) => (roll -= weight) < 0));
    const key = pool[index === -1 ? pool.length - 1 : index];
    const serial = state.packSerial + 1;
    const next = { ...state, packSerial: serial, foils: [...(state.foils ?? []), key], wallet: addWallet(state.wallet, foilCurrency, -(foilDraw.cost ?? 1)), packHistory: [...state.packHistory, { serial, series: packOfCard.get(key)?.id ?? "catalog", cards: [key], foils: [key], kind: "foil-draw", at }] };
    const settled = settle(next);
    return { state: settled.state, cards: [key], foils: [key], error: null, report: settled.report };
  }

  /** What a Booster Ticket does now: open a pack, wait for the next series, or file as Merit. */
  function ticketUse(state) {
    if (nothingLeftToCollect(state)) return "merit";
    return seriesStatus(state).some((entry) => entry.unlocked && !entry.complete) ? "packs" : "wait";
  }
  /** Foils held against every booster card, and how many of the series still collected are gilded. */
  function foilTally(state) {
    const series = seriesStatus(state).filter((entry) => !entry.retired);
    return { held: boosterIds.filter((id) => ownedFoils(state).has(id)).length, total: boosterIds.length, gilded: series.filter((entry) => entry.gilded).length, series: series.length };
  }

  /**
   * File one card outside a booster (the Card of the Day): any collectible card the profile does not
   * own yet. No ticket is spent; the card joins the collection like an opened one and may complete a series.
   */
  function claimCard(state, catalogId) {
    if (!collectibleSet.has(catalogId)) return { state, cards: [], error: "not-collectible" };
    if (ownedCards(state).has(catalogId)) return { state, cards: [], error: "owned" };
    const settled = settle({ ...state, opened: [...state.opened, catalogId] });
    return { state: settled.state, cards: [catalogId], error: null, report: settled.report };
  }

  // ---- The reveal (packs.json boosterRules.reveal) ----------------------------------------------
  const revealRules = packs.boosterRules.reveal ?? { teasers: [], maxTeased: 0, flipMs: {} };
  const subtypeOf = (key) => cardsById.get(key)?.subtype ?? null;
  /** Each teaser's test, by the reveal rules' `when` vocabulary. `before` is what the profile owned before this pack. */
  const TEASER_TESTS = {
    foil: (key, { foils }) => foils.has(key),
    "completes-series": (key, { completesSeries, lastKey }) => completesSeries && key === lastKey,
    "first-of-subtype-in-collection": (key, { before, cards }) => {
      const subtype = subtypeOf(key);
      if (!subtype || [...before].some((owned) => subtypeOf(owned) === subtype)) return false;
      return cards.find((other) => subtypeOf(other) === subtype) === key;
    },
  };

  /**
   * How an opened pack is revealed: every card face down, plain cards first and teased cards last (ties in the pack's
   * catalog order), at most `maxTeased` teased by the rules' order. Pure: the same state and pack always reveal the same
   * way. `state` is the career after the pack was filed; `pack` is { series, cards, foils }.
   */
  function revealPlan(state, pack) {
    const cards = pack.cards ?? [];
    const owned = ownedCards(state);
    const context = {
      cards, foils: new Set(pack.foils ?? []), lastKey: cards[cards.length - 1],
      before: new Set([...owned].filter((key) => !cards.includes(key))),
      completesSeries: Boolean(pack.series) && seriesStatus(state, owned).find((series) => series.id === pack.series)?.complete === true,
    };
    const teaserFor = (key) => revealRules.teasers.find((teaser) => TEASER_TESTS[teaser.when]?.(key, context)) ?? null;
    const rank = (teaser) => revealRules.teasers.indexOf(teaser);
    const candidates = cards.map((key, index) => ({ key, index, teaser: teaserFor(key) }));
    const chosen = new Set(candidates.filter((entry) => entry.teaser).sort((left, right) => rank(left.teaser) - rank(right.teaser) || left.index - right.index).slice(0, revealRules.maxTeased).map((entry) => entry.key));
    const order = candidates.map((entry) => ({ key: entry.key, index: entry.index, teaser: chosen.has(entry.key) ? entry.teaser : null }))
      .sort((left, right) => Number(Boolean(left.teaser)) - Number(Boolean(right.teaser)) || left.index - right.index)
      .map(({ key, teaser }) => ({ key, teaser }));
    return { order, completesSeries: context.completesSeries, flipMs: revealRules.flipMs ?? {} };
  }

  // ---- The collection score (packs.json collectionScore) ---------------------------------------
  /** One personal number from data: points per card, foil, completed and gilded series, and fighter cleared for duty. */
  function collectionScore(state) {
    const weights = packs.collectionScore ?? {};
    const series = seriesStatus(state);
    const parts = {
      card: ownedCards(state).size,
      foil: ownedFoils(state).size,
      seriesComplete: series.filter((entry) => entry.complete).length,
      seriesGilded: series.filter((entry) => entry.gilded).length,
      fighter: unlockedRoster(state).characters.size,
    };
    const total = Object.entries(parts).reduce((sum, [part, count]) => sum + count * (weights[part] ?? 0), 0);
    return { total, parts };
  }

  /** Every Merit a career has been paid: what counted toward its level plus Merit only. Petty Cash reads this. */
  const lifetimeMerit = (state) => (state ? state.merit + (Number(state.meritOnly) || 0) : 0);

  // ---- Matches ------------------------------------------------------------------------------
  const tableRule = (table) => earn.tables.find((entry) => entry.id === table)?.rewards ?? "none";
  /** The share of Merit a table pays (an auto-battled bout pays part of what fighting it yourself pays). */
  const tableEntry = (table) => earn.tables.find((entry) => entry.id === table) ?? {};
  const tableShare = (table) => Math.min(1, Math.max(0, earn.tables.find((entry) => entry.id === table)?.meritShare ?? 1));
  // ---- The Timesheet (engine/economy/timesheet.mjs): one daily allowance for Merit earned without the player -----------------
  /** The career's ledger; a record from before the Timesheet reads its old auto-battle cap as today's use, with no carry. */
  const ledgerOf = (state) => readTimesheet(state.timesheet, state.capped);
  /** The brass meter's numbers on `day` (null without Timesheet rules). */
  const timesheet = (state, day) => (timesheetRules ? timesheetStatus(ledgerOf(state), timesheetRules, day) : null);
  /**
   * Charge the unattended part of each line to the Timesheet. `parts[i]` is how much of `lines[i].merit` was earned
   * without the player; what does not fit is taken off that line, in line order. Returns the payroll's "timesheet" line
   * (null when nothing was charged) and the career fields to write.
   */
  function chargeLines(state, lines, parts, { day, source, unpaid = false }) {
    const asked = parts.reduce((sum, part) => sum + part, 0);
    if (!timesheetRules || (asked <= 0 && !unpaid)) return { line: null, fields: {}, paid: 0 };
    const charge = chargeTimesheet(ledgerOf(state), timesheetRules, { day, source, merit: asked, unpaid });
    let room = charge.paid;
    lines.forEach((line, index) => { const kept = Math.min(parts[index], room); room -= kept; line.merit -= parts[index] - kept; });
    const status = timesheetStatus(charge.sheet, timesheetRules, charge.sheet.day);
    const line = { id: "timesheet", merit: 0, tickets: 0, stubs: 0, source, charged: charge.paid, asked, short: charge.short, ...(unpaid ? { unpaid: true } : {}), used: status.used, allowance: status.allowance, carried: status.carried };
    return { line, fields: { timesheet: charge.sheet }, paid: charge.paid };
  }
  /** The payroll's "timesheet-exempt" line for an exempt match with Merit earned without the player (null when none was). */
  function exemptLine(parts, source) {
    const asked = parts.reduce((sum, part) => sum + part, 0);
    return { line: asked > 0 ? { id: "timesheet-exempt", merit: 0, tickets: 0, stubs: 0, source, asked } : null, fields: {}, paid: asked };
  }
  const modeRule = (mode) => earn.modes.find((entry) => entry.mode === mode) ?? {};

  /** Bonuses a receipt qualifies for, by the earn rules' `when` vocabulary. */
  function qualifyingBonuses(state, receipt, streak) {
    const won = receipt.result === "win";
    const checks = {
      "first-win-local-day": () => won && state.streak.lastWinDay !== receipt.day,
      "every-third-consecutive-win": () => won && streak > 0 && streak % 3 === 0,
      "each-in-match-belt-promotion": () => Math.max(0, Number(receipt.promotions) || 0),
      "win-against-master-difficulty": () => won && receipt.difficulty === "master" && !modeRule(receipt.mode).stageMeritMultipliers,
    };
    return earn.bonuses.map((bonus) => ({ bonus, times: Number(checks[bonus.when]?.() ?? 0) })).filter((entry) => entry.times > 0);
  }

  /**
   * What a finished match pays, applied to the state. A receipt is
   * { matchId, mode, table, result: "win" | "loss", rounds, difficulty, promotions, opponents, bossStage, day, at }.
   * Ineligible matches (Open Dojo, too short, already paid) return the state unchanged with a reason.
   */
  /**
   * The Merit rate of a match its player partly handed to Auto (packs.json earnRules.autoPlay): allAutoMeritShare for
   * every turn on Auto, 100% for none, a straight line between; tickets only with at least ticketsNeedSelfShare of the
   * turns played yourself. The payroll's "auto-share" line carries the split. A receipt without `control` pays in full.
   */
  function autoPlayShare(control) {
    const turns = Math.max(0, Math.floor(Number(control?.turns) || 0));
    const autoTurns = Math.min(turns, Math.max(0, Math.floor(Number(control?.autoTurns) || 0)));
    if (!earn.autoPlay || !turns || !autoTurns) return { rate: 1, ticketsPaid: true, line: null };
    const unwatchedTurns = Math.min(autoTurns, Math.max(0, Math.floor(Number(control?.unwatchedTurns) || 0)));
    const watchedSpeeds = readWatchedSpeeds(control?.watchedSpeeds, autoTurns - unwatchedTurns);
    const self = (turns - autoTurns) / turns;
    const floor = Math.min(1, Math.max(0, earn.autoPlay.allAutoMeritShare));
    const rate = floor + (1 - floor) * self;
    return { rate, floor, ticketsPaid: self >= (earn.autoPlay.ticketsNeedSelfShare ?? 0), line: { id: "auto-share", merit: 0, tickets: 0, stubs: 0, turns, autoTurns, rate, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(watchedSpeeds ? { watchedSpeeds } : {}) } };
  }

  /**
   * Who earned what share of a match's paid Merit: of a match paid at `rate`, each hand-played turn earned `1 / turns`
   * of the full Merit and each Auto turn `floor / turns`, so a share is that turn count's part divided by the rate.
   * A bout finished unwatched after fewer than handOffFullCreditShare of its turns were played by hand (packs.json
   * earnRules.clearance) counts those hand turns as unwatched too: tapping one turn and skipping the rest is a hand-off,
   * so it is charged to the Timesheet and counts toward the level like the rest of the bout (decision 257's option a).
   */
  function controlShares(autoShare) {
    if (!autoShare.line) return { hand: 1, watched: 0, unwatched: 0 };
    const { turns, autoTurns, unwatchedTurns = 0 } = autoShare.line;
    const handTurns = turns - autoTurns;
    const hand = handTurns / turns / autoShare.rate;
    const watched = (autoShare.floor * (autoTurns - unwatchedTurns)) / turns / autoShare.rate;
    const unwatched = (autoShare.floor * unwatchedTurns) / turns / autoShare.rate;
    const handedOff = unwatchedTurns > 0 && handTurns / turns < (clearanceRules?.handOffFullCreditShare ?? 0);
    const watchedWeight = watchedTurnsWeight(autoTurns - unwatchedTurns, autoShare.line.watchedSpeeds);
    return handedOff ? { hand: 0, watched, unwatched: unwatched + hand, watchedWeight } : { hand, watched, unwatched, watchedWeight };
  }

  /** How much of each line was earned without the player watching, by a match's control shares. */
  const unwatchedParts = (lines, shares) => lines.map((line) => Math.min(line.merit, wholeMerit(line.merit * shares.unwatched)));

  // ---- Clearance (packs.json earnRules.clearance): what counts toward the level -------------------------------------
  /** The share of a source's Merit that counts toward the Clearance Level (1 for everything without rules). */
  const clearanceWeight = (source) => (clearanceRules ? clearanceRules.weights[source] ?? 1 : 1);
  /**
   * The share of watched Auto's Merit that counts at `speed` (packs.json earnRules.clearance.watchedBySpeed): the
   * listed speed at or below it, else `weights.watched`. Faster watching counts less, so watching never out-levels
   * playing per minute.
   */
  function watchedWeightAt(speed) {
    const table = clearanceRules?.watchedBySpeed ?? {};
    const listed = Object.keys(table).map(Number).filter((listedSpeed) => listedSpeed <= speed).sort((a, b) => b - a)[0];
    return listed !== undefined ? table[listed] : clearanceWeight("watched");
  }
  /** The average weight of `watched` Auto turns, `speeds` of them ({ [speed]: turns }) watched faster than 1x. */
  function watchedTurnsWeight(watched, speeds) {
    if (watched <= 0) return watchedWeightAt(1);
    const fast = Object.entries(speeds ?? {}).map(([speed, turns]) => [Number(speed), Math.min(watched, turns)]);
    const fastTurns = fast.reduce((sum, [, turns]) => sum + turns, 0);
    return (Math.max(0, watched - fastTurns) * watchedWeightAt(1) + fast.reduce((sum, [speed, turns]) => sum + turns * watchedWeightAt(speed), 0)) / Math.max(watched, fastTurns);
  }
  /**
   * Set each line's `counted`: the Merit of it that counts toward the Clearance Level. `before[i]` is the line's Merit
   * before the Timesheet trimmed it and `parts[i]` the part of that earned without the player (charged to `source`);
   * what the Timesheet paid of that part counts at the source's weight, the attended rest at the hand and watched
   * weights in the proportion of `shares`. A line never counts more than it paid.
   */
  function countLines(lines, before, parts, shares, source) {
    const attendedShares = shares.hand + shares.watched;
    const watchedWeight = shares.watchedWeight ?? watchedWeightAt(1);
    const attendedWeight = attendedShares > 0 ? (shares.hand * clearanceWeight("hand") + shares.watched * watchedWeight) / attendedShares : clearanceWeight("hand");
    lines.forEach((line, index) => {
      const unattendedPaid = Math.max(0, parts[index] - (before[index] - line.merit));
      const attended = Math.max(0, line.merit - unattendedPaid);
      line.counted = Math.min(line.merit, wholeMerit(attended * attendedWeight + unattendedPaid * clearanceWeight(source)));
    });
  }
  /** A payroll's totals: Merit paid, the part of it counted toward the level, Merit only, tickets and stubs. */
  function tally(lines) {
    const sum = (key) => lines.reduce((total, line) => total + (line[key] ?? 0), 0);
    const merit = sum("merit");
    const counted = lines.reduce((total, line) => total + (line.counted ?? line.merit ?? 0), 0);
    return { merit, counted, meritOnly: merit - counted, tickets: sum("tickets"), stubs: sum("stubs") };
  }
  /** A career paid `totals`: the counted part moves the level, the rest is kept as Merit only (lifetime Merit, Petty Cash). */
  const credit = (state, totals) => ({ merit: state.merit + totals.counted, meritOnly: (Number(state.meritOnly) || 0) + totals.meritOnly });

  /** The split a receipt keeps: turns, Auto turns, and the unwatched and fast-watched ones when there were any. */
  const receiptControl = ({ turns, autoTurns, unwatchedTurns, watchedSpeeds }) => ({ turns, autoTurns, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(watchedSpeeds ? { watchedSpeeds } : {}) });

  /**
   * A receipt's { [speed]: turns } for Auto turns watched faster than 1x (data: whole speeds above 1, whole counts), at
   * most `watched` turns in all, fastest first. Null when there are none.
   */
  function readWatchedSpeeds(raw, watched) {
    if (!raw || typeof raw !== "object") return null;
    let room = Math.max(0, watched);
    const kept = {};
    for (const [speed, count] of Object.entries(raw).filter(([speed]) => Number(speed) > 1).sort((a, b) => Number(b[0]) - Number(a[0]))) {
      const turns = Math.min(room, Math.max(0, Math.floor(Number(count) || 0)));
      if (turns > 0) { kept[String(Number(speed))] = turns; room -= turns; }
    }
    return Object.keys(kept).length ? kept : null;
  }

  // ---- Paid Time Off (engine/economy/paid-time-off.mjs): banked while away, spent only by hand play -------------------------
  /** The bank and its rules, for Home and the "While you were out" slip (null without Paid Time Off rules). */
  const paidTimeOff = (state) => (ptoRules ? { bank: readPaidTimeOff(state.pto).bank, cap: ptoRules.bank, perHour: ptoRules.perHour, bonus: ptoRules.bonus } : null);
  /** Bank `hours` whole hours away. Returns { state, credited }. */
  function applyPaidTimeOffHours(state, hours) {
    if (!ptoRules || unlockEverything) return { state, credited: 0 };
    const { pto, credited } = creditPaidTimeOff(state.pto, ptoRules, hours);
    return { state: credited ? { ...state, pto } : state, credited };
  }
  /** The payroll's "paid-time-off" line for a hand-played match, and the bank after it (null when nothing is spent). */
  function paidTimeOffLine(state, lines, autoShare) {
    if (!ptoRules) return null;
    const turns = autoShare.line?.turns ?? 0;
    const selfShare = turns ? (turns - autoShare.line.autoTurns) / turns : 1;
    const merit = lines.reduce((sum, line) => sum + line.merit, 0);
    const { pto, spent } = spendPaidTimeOff(state.pto, ptoRules, { merit, selfShare });
    return spent > 0 ? { pto, line: { id: "paid-time-off", merit: spent, counted: Math.min(spent, wholeMerit(spent * clearanceWeight("paid-time-off"))), tickets: 0, stubs: 0, bank: pto.bank } } : null;
  }

  /** The Timesheet source of a match played wholly without its player: the receipt's own (auto-continue, a sparring report), else its table's (a Ladder auto-battle). */
  const unattendedSource = (receipt) => receipt.timesheet?.source ?? tableEntry(receipt.table).timesheet ?? null;

  /**
   * The Merit share of a story chapter's bout (earnRules.storyReplay): `meritShares[finishes so far]`, the last share
   * beyond the list. `key` is the chapter (the receipt's `chapter`, under its event kind); null for any other match.
   */
  function replayShare(state, receipt) {
    const rules = earn.storyReplay;
    if (!rules?.events?.includes(receipt.event) || typeof receipt.chapter !== "string" || !receipt.chapter) return { key: null, finishes: 0, share: 1 };
    const key = `${receipt.event}:${receipt.chapter}`;
    // A chapter won before the career counted finishes is known to its mode: the receipt says so (`finishedBefore`).
    const finishes = Math.max(0, Math.floor(Number(state.storyFinishes?.[key]) || 0), Math.floor(Number(receipt.finishedBefore) || 0));
    const shares = rules.meritShares ?? [1];
    return { key, finishes, share: shares[Math.min(finishes, shares.length - 1)] ?? 1 };
  }

  /** What a story chapter's bouts pay now, as a share of their Merit (1 for a chapter never finished). */
  function chapterReplayShare(state, event, chapter, finishedBefore = 0) {
    return replayShare(state, { event, chapter, finishedBefore }).share;
  }

  function applyMatchResult(state, receipt) {
    const tableRewards = tableRule(receipt.table);
    const none = (reason) => ({ state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: levelOf(state), levelAfter: levelOf(state), levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } });
    if (unlockEverything) return none("unlock-everything");
    if (tableRewards === "none") return none("open-dojo");
    if ((Number(receipt.rounds) || 0) < earn.eligibility.minimumCompletedRounds) return none("too-short");
    if (alreadyPaid(state, receipt.matchId)) return none("already-paid");

    const won = receipt.result === "win";
    const mode = modeRule(receipt.mode);
    const unattended = unattendedSource(receipt);
    const lines = [];
    const base = earn.matchResults[won ? "win" : "loss"];
    let multiplier = 1;
    let multiplierLabel = null;
    if (mode.stageMeritMultipliers) {
      multiplier = mode.stageMeritMultipliers[receipt.bossStage] ?? 1;
      multiplierLabel = receipt.bossStage ? { kind: "stage", key: receipt.bossStage, value: multiplier } : null;
    } else if (receipt.difficulty && earn.difficultyMeritMultipliers[receipt.difficulty] !== undefined) {
      multiplier = earn.difficultyMeritMultipliers[receipt.difficulty];
      multiplierLabel = { kind: "difficulty", key: receipt.difficulty, value: multiplier };
    }
    lines.push({ id: won ? "win" : "loss", merit: wholeMerit((base.merit ?? 0) * multiplier), tickets: base[TICKET] ?? 0, stubs: base[STUB] ?? 0, multiplier: multiplierLabel });
    // Effort: longer modes and special events pay more (packs.json effortMeritMultiplier, eventMeritMultipliers), as
    // their own line, on top of the result's own Merit. Never below 1, so nothing pays less than Quick Duel.
    // A table without bonuses (auto-battles: the computer played your seat) pays the result alone.
    // A match played wholly without its player pays the same way, whatever table it names: no bonuses, Merit only.
    const extras = tableEntry(receipt.table).bonuses !== false && !unattended;
    const effort = extras ? Math.max(1, mode.effortMeritMultiplier ?? 1) * Math.max(1, earn.eventMeritMultipliers?.[receipt.event] ?? 1) : 1;
    if (effort > 1) lines.push({ id: "effort", merit: wholeMerit(lines[0].merit * (effort - 1)), tickets: 0, stubs: 0, multiplier: { kind: "effort", key: receipt.event && earn.eventMeritMultipliers?.[receipt.event] ? receipt.event : receipt.mode, value: effort } });
    if (extras && (!won || mode.extraMeritOnWin) && mode.extraMeritPerOpponent && Number(receipt.opponents) > 1) lines.push({ id: "extra-opponents", merit: mode.extraMeritPerOpponent * (Number(receipt.opponents) - 1), tickets: 0, stubs: 0, times: Number(receipt.opponents) - 1 });

    const streakCurrent = !extras ? state.streak.current : won ? state.streak.current + 1 : 0;
    for (const { bonus, times } of extras ? qualifyingBonuses(state, receipt, streakCurrent) : []) {
      lines.push({ id: bonus.id, merit: (bonus.grants.merit ?? 0) * times, tickets: (bonus.grants[TICKET] ?? 0) * times, stubs: (bonus.grants[STUB] ?? 0) * times, times });
    }
    const autoShare = autoPlayShare(receipt.control);
    const meritOnly = tableRewards === "merit-only" || !autoShare.ticketsPaid || Boolean(unattended);
    if (meritOnly) for (const line of lines) { line.tickets = 0; line.stubs = 0; }
    const share = tableShare(receipt.table) * autoShare.rate;
    if (share < 1) for (const line of lines) line.merit = wholeMerit(line.merit * share);
    // A story chapter replayed (earnRules.storyReplay): Merit at the share its finishes so far allow, the first finish
    // in full, the first replay at half, later replays at nothing. A line notes it, so the payroll can say why.
    const replay = replayShare(state, receipt);
    if (replay.share < 1) {
      for (const line of lines) line.merit = wholeMerit(line.merit * replay.share);
      lines.push({ id: "story-replay", merit: 0, tickets: 0, stubs: 0, finishes: replay.finishes, share: replay.share });
    }
    // The Timesheet: a match played wholly without its player (a Ladder auto-battle, auto-continue, a sparring report)
    // charges all of its Merit to its source; a match on the mat charges the share earned by Auto turns finished
    // unwatched. Turns Auto played while you watched are never charged.
    const day = receipt.day ?? null;
    const shares = unattended ? { hand: 0, watched: 0, unwatched: 1 } : controlShares(autoShare);
    const parts = unwatchedParts(lines, shares);
    const before = lines.map((line) => line.merit);
    const source = unattended ?? "unwatched";
    // An exempt event (earnRules.timesheet.exempt, Story Mode) pays every line in full and leaves the Timesheet alone;
    // what was earned without the player still counts toward the level at its source's weight (countLines).
    const exempt = timesheetExempt(timesheetRules, receipt.event);
    const charged = exempt ? exemptLine(parts, source) : chargeLines(state, lines, parts, { day, source, unpaid: Boolean(unattended && receipt.timesheet?.unpaid) });
    countLines(lines, before, parts, shares, source);
    // Paid Time Off (engine/economy/paid-time-off.mjs): a match played by hand draws its bonus from the bank, scaled by the
    // share of turns played by hand. A match played wholly without its player never touches it.
    const pto = unattended ? null : paidTimeOffLine(state, lines, autoShare);
    if (pto) lines.push(pto.line);
    if (autoShare.line) lines.push(autoShare.line);
    if (charged.line) lines.push(charged.line);

    const totals = tally(lines);
    const { merit, tickets, stubs } = totals;
    const byMode = state.stats.byMode[receipt.mode] ?? { wins: 0, losses: 0 };
    const rosterBefore = unlockedRoster(state);
    const paid = {
      ...state,
      ...credit(state, totals),
      wallet: addWallet(addWallet(state.wallet, TICKET, tickets), STUB, stubs),
      streak: { current: streakCurrent, best: Math.max(state.streak.best, streakCurrent), lastWinDay: won ? receipt.day ?? state.streak.lastWinDay : state.streak.lastWinDay },
      stats: { wins: state.stats.wins + (won ? 1 : 0), losses: state.stats.losses + (won ? 0 : 1), byMode: { ...state.stats.byMode, [receipt.mode]: { wins: byMode.wins + (won ? 1 : 0), losses: byMode.losses + (won ? 0 : 1) } } },
      receipts: [...state.receipts, { matchId: receipt.matchId, mode: receipt.mode, result: receipt.result, merit, tickets, stubs, at: receipt.at ?? null, ...(autoShare.line ? { control: receiptControl(autoShare.line) } : {}), ...(charged.line ? { source: charged.line.source } : {}) }].slice(-100),
      ...charged.fields,
      ...(pto ? { pto: pto.pto } : {}),
      ...(replay.key && won && receipt.finishes ? { storyFinishes: { ...(state.storyFinishes ?? {}), [replay.key]: replay.finishes + 1 } } : {}),
    };
    // Card stamps (content/card-stamps.json): the cards played in a match that pays climb their ladders; a Gold
    // Seal files that card's foil printing. A match played without its player stamps nothing.
    const stamped = ladder && receipt.played && !unattended ? recordPlays(state.usage ?? {}, receipt.played, won, ladder) : { usage: state.usage, earned: [] };
    if (stamped.usage) paid.usage = stamped.usage;
    const goldFoils = stamped.earned.filter((entry) => entry.unlocks === "foil").map((entry) => entry.key).filter((key) => !(state.foils ?? []).includes(key));
    if (goldFoils.length) paid.foils = [...(state.foils ?? []), ...goldFoils];
    const settled = settle(paid);
    const after = unlockedRoster(settled.state);
    const fresh = (key) => [...after[key]].filter((id) => !rosterBefore[key].has(id));
    return {
      state: settled.state,
      payroll: { eligible: true, reason: null, stamps: stamped.earned, lines, merit, counted: totals.counted, meritOnly: totals.meritOnly, tickets, stubs, levelBefore: levelOf(state), levelAfter: levelOf(settled.state), levels: settled.report.levels, stubsExchanged: settled.report.stubsExchanged, ticketsConverted: settled.report.ticketsConverted, meritFromTickets: settled.report.meritFromTickets, unlocked: { characters: fresh("characters"), bosses: fresh("bosses") } },
    };
  }

  /**
   * A finished Field Test run files one commendation (packs.json earnRules.fieldTestRun): Merit per floor cleared, a
   * bonus for passing, and a first-pass bonus the first time a fighter passes (the caller knows the fighter's record).
   * Paid once per run id, like a match. The bouts themselves are paid as matches.
   */
  function applyFieldTestRun(state, { runId, floorsCleared, passed, firstPassWithFighter = false, foughtShare = 1, day = null, at = null, timesheetSource = "ladder-auto", unpaid = false }) {
    const rules = earn.fieldTestRun;
    const level = levelOf(state);
    const none = (reason) => ({ state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: level, levelAfter: level, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } });
    if (unlockEverything) return none("unlock-everything");
    const matchId = `field-run:${runId}`;
    if (!rules || alreadyPaid(state, matchId)) return none("already-paid");
    // The commendation scales with the bouts you fought yourself. The auto-battled share pays at the auto-battle
    // table's rate and is charged to the Timesheet, so auto-played runs cannot farm Merit past it.
    const fought = Math.min(1, Math.max(0, Number(foughtShare) || 0));
    const autoRate = (1 - fought) * tableShare("auto-battle");
    const ticketsEarned = fought >= (rules.ticketsNeedFoughtShare ?? 0);
    const autoParts = [];
    const grant = (id, amounts, times) => {
      const base = (amounts.merit ?? 0) * times;
      const auto = wholeMerit(base * autoRate);
      autoParts.push(auto);
      return { id, merit: wholeMerit(base * fought) + auto, tickets: ticketsEarned ? (amounts[TICKET] ?? 0) * times : 0, stubs: ticketsEarned ? (amounts[STUB] ?? 0) * times : 0, times };
    };
    const floors = Math.max(0, Math.floor(Number(floorsCleared) || 0));
    const lines = [
      ...(floors ? [grant("field-floors", { merit: rules.meritPerFloorCleared }, floors)] : []),
      ...(passed ? [grant("field-pass", rules.pass, 1)] : []),
      ...(passed && firstPassWithFighter ? [grant("field-first-pass", rules.firstPassWithFighter, 1)] : []),
    ];
    if (!lines.length) return none("too-short");
    const paidBefore = lines.map((line) => line.merit);
    const charged = chargeLines(state, lines, autoParts, { day, source: timesheetSource, unpaid });
    countLines(lines, paidBefore, autoParts, { hand: 1, watched: 0, unwatched: 0 }, timesheetSource);
    if (charged.line) lines.push(charged.line);
    const totals = tally(lines);
    const { merit, tickets, stubs } = totals;
    const before = unlockedRoster(state);
    const settled = settle({
      ...state,
      ...credit(state, totals),
      wallet: addWallet(addWallet(state.wallet, TICKET, tickets), STUB, stubs),
      receipts: [...state.receipts, { matchId, mode: "field-test", result: passed ? "win" : "loss", merit, tickets, stubs, at, ...(charged.line ? { source: charged.line.source } : {}) }].slice(-100),
      ...charged.fields,
    });
    const after = unlockedRoster(settled.state);
    const fresh = (key) => [...after[key]].filter((id) => !before[key].has(id));
    return {
      state: settled.state,
      payroll: { eligible: true, reason: null, stamps: [], lines, merit, counted: totals.counted, meritOnly: totals.meritOnly, tickets, stubs, levelBefore: level, levelAfter: levelOf(settled.state), levels: settled.report.levels, stubsExchanged: settled.report.stubsExchanged, ticketsConverted: settled.report.ticketsConverted, meritFromTickets: settled.report.meritFromTickets, unlocked: { characters: fresh("characters"), bosses: fresh("bosses") } },
    };
  }

  /**
   * A sheet of offline sparring reports (docs/proposals/progression-plan.md §3.2, engine/economy/away.mjs), filed once as
   * `away:<sheetId>`. Each report pays its result at the auto-battle table's rate and difficulty, with no bonuses, and
   * the sheet is charged to the Timesheet's "offline" source, so time away never pays past that source's share of the
   * day. Merit only: no Booster Tickets, Ticket Stubs, card stamps, streak or match record. `perReport` spreads what was
   * paid over the reports in proportion to what each earned (largest remainder), for the "While you were out" sheet.
   */
  function applySparringSheet(state, { sheetId, reports, difficulty = "certified", day = null, at = null }) {
    const receiptId = `away:${sheetId}`;
    const none = (reason) => ({ ...noGrant(state, reason), perReport: reports.map(() => 0) });
    if (unlockEverything) return none("unlock-everything");
    if (!reports.length) return none("too-short");
    if (alreadyPaid(state, receiptId)) return none("already-paid");
    const rate = (earn.difficultyMeritMultipliers[difficulty] ?? 1) * tableShare("auto-battle");
    const earned = reports.map((report) => wholeMerit((earn.matchResults[report.won ? "win" : "loss"].merit ?? 0) * rate));
    const wins = reports.filter((report) => report.won).length;
    const lines = [{ id: "sparring-reports", merit: earned.reduce((sum, merit) => sum + merit, 0), tickets: 0, stubs: 0, times: reports.length, wins }];
    const asked = [lines[0].merit];
    const charged = chargeLines(state, lines, asked, { day, source: "offline" });
    countLines(lines, asked, asked, { hand: 0, watched: 0, unwatched: 1 }, "offline");
    if (charged.line) lines.push(charged.line);
    const totals = tally(lines);
    const merit = totals.merit;
    const before = unlockedRoster(state);
    const settled = settle({
      ...state,
      ...credit(state, totals),
      receipts: [...state.receipts, { matchId: receiptId, mode: "sparring", result: `${wins}-${reports.length - wins}`, merit, tickets: 0, stubs: 0, at, ...(charged.line ? { source: "offline" } : {}) }].slice(-100),
      ...charged.fields,
    });
    const after = unlockedRoster(settled.state);
    const fresh = (key) => [...after[key]].filter((id) => !before[key].has(id));
    return {
      state: settled.state,
      perReport: shareOut(merit, earned),
      payroll: { eligible: true, reason: null, stamps: [], lines, merit, counted: totals.counted, meritOnly: totals.meritOnly, tickets: 0, stubs: 0, levelBefore: levelOf(state), levelAfter: levelOf(settled.state), levels: settled.report.levels, stubsExchanged: settled.report.stubsExchanged, ticketsConverted: settled.report.ticketsConverted, meritFromTickets: settled.report.meritFromTickets, unlocked: { characters: fresh("characters"), bosses: fresh("bosses") } },
    };
  }

  // Receipts are a display list of the last 100 payouts. Grants whose id can come round again (a week's milestones,
  // Orientation, a day's contract, a punch card, an event) are also kept in `claimedGrants`, which is never trimmed.
  const alreadyPaid = (state, id) => (state.claimedGrants ?? []).includes(id) || state.receipts.some((entry) => entry.matchId === id);
  const withGrants = (state, ids) => sortedUnique([...(state.claimedGrants ?? []), ...ids]);

  /**
   * The Quarterly Review (packs.json earnRules.weeklyBoss): every milestone this week's best damage reaches pays once.
   * Each milestone is its own receipt, `weekly:<week>:<damage>`, so a second attempt pays only milestones it newly
   * reaches.
   */
  function applyWeeklyBoss(state, { week, damage, at = null }) {
    const level = levelOf(state);
    const none = (reason) => ({ state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: level, levelAfter: level, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } });
    if (unlockEverything) return none("unlock-everything");
    const milestones = earn.weeklyBoss?.milestones ?? [];
    const receiptId = (milestone) => `weekly:${week}:${milestone.damage}`;
    const reached = milestones.filter((milestone) => Number(damage) >= milestone.damage && !alreadyPaid(state, receiptId(milestone)));
    if (!reached.length) return none("already-paid");
    const lines = reached.map((milestone) => ({ id: "weekly-milestone", merit: milestone.merit ?? 0, tickets: milestone[TICKET] ?? 0, stubs: milestone[STUB] ?? 0, times: milestone.damage }));
    const totals = tally(lines);
    const { merit, tickets, stubs } = totals;
    const before = unlockedRoster(state);
    const settled = settle({
      ...state,
      ...credit(state, totals),
      wallet: addWallet(addWallet(state.wallet, TICKET, tickets), STUB, stubs),
      receipts: [...state.receipts, ...reached.map((milestone, index) => ({ matchId: receiptId(milestone), mode: "weekly-boss", result: "win", merit: lines[index].merit, tickets: lines[index].tickets, stubs: lines[index].stubs, at }))].slice(-100),
      claimedGrants: withGrants(state, reached.map(receiptId)),
    });
    const after = unlockedRoster(settled.state);
    const fresh = (key) => [...after[key]].filter((id) => !before[key].has(id));
    return {
      state: settled.state,
      payroll: { eligible: true, reason: null, stamps: [], lines, merit, counted: totals.counted, meritOnly: totals.meritOnly, tickets, stubs, levelBefore: level, levelAfter: levelOf(settled.state), levels: settled.report.levels, stubsExchanged: settled.report.stubsExchanged, ticketsConverted: settled.report.ticketsConverted, meritFromTickets: settled.report.meritFromTickets, unlocked: { characters: fresh("characters"), bosses: fresh("bosses") } },
    };
  }

  /**
   * Pays one grant once: `receiptId` names it, so filing it again pays nothing ("already-paid").
   * `line` is the payroll line (its merit, tickets and stubs are what is paid).
   */
  function noGrant(state, reason) {
    const level = levelOf(state);
    return { state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: level, levelAfter: level, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } };
  }
  function grantOnce(state, { receiptId, mode, line, at = null }) {
    const level = levelOf(state);
    if (unlockEverything) return noGrant(state, "unlock-everything");
    if (alreadyPaid(state, receiptId)) return noGrant(state, "already-paid");
    const before = unlockedRoster(state);
    const totals = tally([line]);
    const settled = settle({
      ...state,
      ...credit(state, totals),
      wallet: addWallet(addWallet(state.wallet, TICKET, line.tickets), STUB, line.stubs),
      receipts: [...state.receipts, { matchId: receiptId, mode, result: "win", merit: line.merit, tickets: line.tickets, stubs: line.stubs, at }].slice(-100),
      claimedGrants: withGrants(state, [receiptId]),
    });
    const after = unlockedRoster(settled.state);
    const fresh = (key) => [...after[key]].filter((id) => !before[key].has(id));
    return {
      state: settled.state,
      payroll: { eligible: true, reason: null, stamps: [], lines: [line], merit: line.merit, counted: totals.counted, meritOnly: totals.meritOnly, tickets: line.tickets, stubs: line.stubs, levelBefore: level, levelAfter: levelOf(settled.state), levels: settled.report.levels, stubsExchanged: settled.report.stubsExchanged, ticketsConverted: settled.report.ticketsConverted, meritFromTickets: settled.report.meritFromTickets, unlocked: { characters: fresh("characters"), bosses: fresh("bosses") } },
    };
  }
  const grantLine = (id, grant, extra = {}) => ({ id, merit: grant.merit ?? 0, tickets: grant[TICKET] ?? 0, stubs: grant[STUB] ?? 0, ...extra });

  /**
   * An event's rewards, paid once (Story Mode, the Ladder and other modes grant through their own data): `rewards` are
   * track-style rewards ({ kind: "foil-sheet", count }, a Booster Ticket, Merit as { kind: "merit", count }). Wallet
   * currencies are added; anything else is ignored here (the granting mode keeps its own record of it).
   */
  function grantRewards(state, { receiptId, mode, rewards, at = null }) {
    if (unlockEverything) return noGrant(state, "unlock-everything");
    if (alreadyPaid(state, receiptId)) return noGrant(state, "already-paid");
    const merit = rewards.filter((reward) => reward.kind === packs.levelTrack.currency).reduce((sum, reward) => sum + (reward.count ?? 0), 0);
    const paid = grantOnce({ ...state, wallet: payRewards(state.wallet, rewards.filter((reward) => ![TICKET, STUB].includes(reward.kind))) }, { receiptId, mode, at, line: { id: "event-grant", merit, tickets: rewards.filter((reward) => reward.kind === TICKET).reduce((sum, reward) => sum + (reward.count ?? 1), 0), stubs: rewards.filter((reward) => reward.kind === STUB).reduce((sum, reward) => sum + (reward.count ?? 1), 0) } });
    return paid;
  }

  /**
   * The Job Board (packs.json earnRules.jobBoard): a contract won pays its tier's fee once per contract per day, as the
   * receipt `contract:<day>:<contractId>`. The fee is one more line of the bout's own pay: the bout's `control` split
   * (as its match receipt carries it) sets the fee's Auto share, its tickets and what of it counts toward the Clearance
   * Level, like any match line (decision 268). `dispatched` only marks a crew's fee settled from an old save. The bout
   * itself is paid as a match on top.
   */
  function applyJobBoard(state, { day, contractId, tier, control = null, dispatched = false, at = null }) {
    const fee = earn.jobBoard?.fees?.[tier];
    if (!fee) return noGrant(state, "no-fee");
    const autoShare = autoPlayShare(control);
    const paid = { merit: wholeMerit((fee.merit ?? 0) * autoShare.rate), [TICKET]: autoShare.ticketsPaid ? fee[TICKET] ?? 0 : 0, [STUB]: autoShare.ticketsPaid ? fee[STUB] ?? 0 : 0 };
    const line = grantLine("contract-fee", paid, { tier, ...(dispatched ? { dispatched } : {}) });
    const shares = controlShares(autoShare);
    countLines([line], [line.merit], unwatchedParts([line], shares), shares, "unwatched");
    return grantOnce(state, { receiptId: `contract:${day}:${contractId}`, mode: "job-board", line, at });
  }

  /** A filled Job Board punch card (packs.json earnRules.jobBoard.punchCard) pays once, as `punch-card:<number>`. */
  function applyPunchCard(state, { card, at = null }) {
    const prize = earn.jobBoard?.punchCard;
    if (!prize) return noGrant(state, "no-prize");
    return grantOnce(state, { receiptId: `punch-card:${card}`, mode: "job-board", line: grantLine("punch-card", prize, { times: card }), at });
  }

  // ---- Tables -------------------------------------------------------------------------------
  /** What one profile brings to a table: its owned collectible cards and unlocked Boss Profiles. */
  function manifest(state) {
    const owned = ownedCards(state);
    return { cards: [...owned].sort(), bosses: [...unlockedRoster(state, owned).bosses].sort() };
  }

  /**
   * True when a set of cards meets packs.json minimumStarterPool (every subtype, every zone). A card's subtype is its
   * `subtype`, or its `designType` (a collectible card's family, collectible.json).
   */
  function poolIsPlayable(catalogIds) {
    const minimum = packs.collection.minimumStarterPool;
    const pool = catalogIds.map((id) => cardsById.get(id)).filter(Boolean);
    const familyOf = (card) => card.subtype ?? card.designType;
    const count = (subtype) => pool.filter((card) => familyOf(card) === subtype).length;
    const zones = (subtype) => new Set(pool.filter((card) => familyOf(card) === subtype).flatMap(cardZones));
    return Object.entries(minimum.subtypes).every(([subtype, needed]) => count(subtype) >= needed)
      && minimum.attackZones.every((zone) => zones("Attack").has(zone))
      && minimum.defenseZones.every((zone) => zones("Defense").has(zone));
  }

  /**
   * The shared card pool for a table: the union of every seated human's manifest, sorted, so the
   * order players arrive in never matters. A pool too thin to play gets the every-profile packs
   * and the starting Bosses added, so every table can fill its Market, Combo and Location decks
   * and its Boss ladder. Null means the full catalog (Open Dojo, or unlockEverything).
   */
  function resolveMatchPool(manifests) {
    if (unlockEverything || !manifests.length) return null;
    let pool = sortedUnique(manifests.flatMap((entry) => [...entry.cards, ...entry.bosses]));
    if (!poolIsPlayable(pool)) pool = sortedUnique([...pool, ...everyProfile.flatMap(packIds)]);
    return sortedUnique([...pool, ...bosses.starting.map((entry) => entry.catalogId)]);
  }

  // ---- Import -------------------------------------------------------------------------------
  /**
   * Merge an imported career into this one. Nothing is ever lost: opened cards and kits are
   * unioned, the higher Merit wins, and the wallet ledgers merge source by source (see "The wallet ledger"), so a
   * spend stays spent, the same copy adds nothing twice and each device's earnings count once. `source`: the device
   * the merged career is booked to from here on (default: the local copy's).
   */
  /** Shop receipts: the union by receipt id, oldest first, so two devices' purchases are both kept and none twice. */
  function mergePurchases(local = [], imported = []) {
    const byId = new Map([...local, ...imported].map((receipt) => [receipt.id, receipt]));
    return [...byId.values()].sort((left, right) => String(left.at ?? "").localeCompare(String(right.at ?? "")) || String(left.id).localeCompare(String(right.id)));
  }

  /** Two { key: count } records: the larger count of each key. */
  function mergeCounts(left = {}, right = {}) {
    const keys = new Set([...Object.keys(left ?? {}), ...Object.keys(right ?? {})]);
    return Object.fromEntries([...keys].map((key) => [key, Math.max(Number(left?.[key]) || 0, Number(right?.[key]) || 0)]));
  }

  function mergeCareers(localState, importedState, { source = localState.ledgerSource } = {}) {
    // Both copies move to this track first, so Merit is compared on one curve, each with its wallet booked first.
    // Once either copy holds one collection, both do, so an older import never arrives half-moved.
    const oneCollection = [localState, importedState].some((state) => state.collectionMigration?.version >= COLLECTION_MIGRATION);
    const ready = (state) => { const booked = bookWallet(state); return migrateCurve(oneCollection ? migrateToOneCollection(booked).state : booked); };
    const local = ready(localState);
    const imported = ready(importedState);
    const ledger = mergeLedgers(local.ledger, imported.ledger);
    const modes = new Set([...Object.keys(local.stats.byMode), ...Object.keys(imported.stats.byMode)]);
    const maxStats = (left = { wins: 0, losses: 0 }, right = { wins: 0, losses: 0 }) => ({ wins: Math.max(left.wins, right.wins), losses: Math.max(left.losses, right.losses) });
    const histories = [...local.packHistory, ...imported.packHistory.filter((entry) => !local.packHistory.some((mine) => mine.serial === entry.serial && mine.series === entry.series))];
    const receipts = [...local.receipts, ...imported.receipts.filter((entry) => !local.receipts.some((mine) => mine.matchId === entry.matchId))].slice(-100);
    const merged = {
      ...local,
      packSerial: Math.max(local.packSerial, imported.packSerial),
      starterKits: [...new Set([...local.starterKits, ...imported.starterKits])],
      opened: [...new Set([...local.opened, ...imported.opened])],
      foils: [...new Set([...(local.foils ?? []), ...(imported.foils ?? [])])],
      usage: mergeUsage(local.usage, imported.usage),
      packHistory: histories,
      ledger,
      wallet: walletOfLedger(ledger, local.wallet, imported.wallet),
      ...(source ? { ledgerSource: source } : {}),
      merit: Math.max(local.merit, imported.merit),
      meritOnly: Math.max(Number(local.meritOnly) || 0, Number(imported.meritOnly) || 0),
      claimedLevels: [...new Set([...local.claimedLevels, ...imported.claimedLevels].map(Number))].sort((left, right) => left - right),
      claimedSeries: sortedUnique([...(local.claimedSeries ?? []), ...(imported.claimedSeries ?? [])]),
      purchases: mergePurchases(local.purchases, imported.purchases),
      claimedQuarters: [...new Set([...(local.claimedQuarters ?? []), ...(imported.claimedQuarters ?? [])])],
      levelFloor: Math.max(Number(local.levelFloor) || 1, Number(imported.levelFloor) || 1),
      keptRoster: [...new Set([...(local.keptRoster ?? []), ...(imported.keptRoster ?? [])])].sort(),
      modesUsed: [...new Set([...(local.modesUsed ?? []), ...(imported.modesUsed ?? [])])].sort(),
      ...(oneCollection ? { collectionMigration: [local.collectionMigration, imported.collectionMigration].filter(Boolean).sort((left, right) => right.version - left.version)[0] } : {}),
      bonusRewards: Math.max(local.bonusRewards, imported.bonusRewards),
      streak: { current: Math.max(local.streak.current, imported.streak.current), best: Math.max(local.streak.best, imported.streak.best), lastWinDay: [local.streak.lastWinDay, imported.streak.lastWinDay].filter(Boolean).sort().pop() ?? null },
      stats: { wins: Math.max(local.stats.wins, imported.stats.wins), losses: Math.max(local.stats.losses, imported.stats.losses), byMode: Object.fromEntries([...modes].map((mode) => [mode, maxStats(local.stats.byMode[mode], imported.stats.byMode[mode])])) },
      receipts,
      claimedGrants: sortedUnique([...(local.claimedGrants ?? []), ...(imported.claimedGrants ?? [])]),
      // Two devices' Timesheets: the later day, the larger use and the smaller bank (engine/economy/timesheet.mjs).
      timesheet: mergeTimesheets(ledgerOf(local), ledgerOf(imported)),
      capped: undefined,
      // Paid Time Off: the smaller bank, so merging never mints it (engine/economy/paid-time-off.mjs).
      pto: mergePaidTimeOff(local.pto, imported.pto),
      // Story chapter finishes: the larger count per chapter (a replay on either device counts).
      storyFinishes: mergeCounts(local.storyFinishes, imported.storyFinishes),
    };
    return settle(merged).state;
  }

  // ---- One collection (cut-over M10; run by the switch, M11) ---------------------------------
  /**
   * Moves a career to one collection: every First Printing card it owns (a plain catalog ID, or a card of a retired
   * Starter Kit it chose) also becomes its Second Printing card of the same catalog ID ("SP:" key), a First Printing
   * foil becomes that card's Second Printing foil, and First Printing card stamps (plays and wins) are added into the
   * Second Printing key so no card loses a rung. A twin is any key the catalog holds, so no First Printing card is read.
   * Nothing is removed: the career owns the union. A series whose retired First Printing booster was already claimed
   * counts as claimed (its Foil Sheets are not paid twice), and every fighter and Boss unlocked now, by either, is kept.
   * Versioned and idempotent (`collectionMigration`, which the career store keeps through every reload), so a second run
   * changes nothing; merging an older career into a migrated one migrates it first. Returns the new state and a
   * summary: the cards added, the foils carried, the stamps merged, the series counted as claimed and the cards whose
   * name changed (from the frozen reprints list).
   */
  function migrateToOneCollection(state) {
    if (state.collectionMigration?.version >= COLLECTION_MIGRATION) return { state, summary: { already: true, added: [], foils: [], stamps: [], series: [], renamed: [] } };
    const twin = (id) => (id.startsWith(keyPrefix) ? null : cardsById.has(`${keyPrefix}${id}`) ? `${keyPrefix}${id}` : null);
    const owned = ownedBeforeMigration(state);
    const added = [...owned].map(twin).filter((key) => key && !owned.has(key));
    const foilsHeld = new Set(state.foils ?? []);
    const foils = [...foilsHeld].map(twin).filter((key) => key && !foilsHeld.has(key));
    const usage = { ...(state.usage ?? {}) };
    const stamps = [];
    for (const [key, entry] of Object.entries(state.usage ?? {})) {
      const to = twin(key);
      if (!to || !(entry.plays || entry.wins)) continue;
      const into = usage[to] ?? { plays: 0, wins: 0 };
      usage[to] = { ...into, plays: (into.plays ?? 0) + (entry.plays ?? 0), wins: (into.wins ?? 0) + (entry.wins ?? 0) };
      stamps.push(to);
    }
    const renamed = added.map((key) => ({ catalogId: key.slice(keyPrefix.length), ...renames[key.slice(keyPrefix.length)] }))
      .filter((entry) => entry.from && entry.to && entry.from !== entry.to);
    // A series whose retired First Printing booster was already claimed is recorded as claimed, so the cards this adds
    // never pay its Foil Sheets a second time; every fighter and Boss unlocked now is kept, the fighter of a claimed
    // retired booster included, whatever happens to the series later.
    const claimed = new Set(state.claimedSeries ?? []);
    const series = [...claimed].map((id) => retiredSeries.get(id)).filter((id) => id && packById.has(id) && !claimed.has(id));
    const claimedSeries = sortedUnique([...claimed, ...series]);
    const roster = unlockedRoster({ ...state, claimedSeries });
    const next = {
      ...state, opened: [...state.opened, ...added], ...(foils.length || state.foils ? { foils: [...(state.foils ?? []), ...foils] } : {}),
      ...(stamps.length || state.usage ? { usage } : {}),
      claimedSeries, keptRoster: sortedUnique([...(state.keptRoster ?? []), ...roster.characters, ...roster.bosses]),
      collectionMigration: { version: COLLECTION_MIGRATION, added: added.length, foils: foils.length, renamed: renamed.length },
    };
    return { state: next, summary: { already: false, added, foils, stamps, series: sortedUnique(series), renamed } };
  }

  return {
    packs, unlockEverything, cardsPerPack, boosters, everyProfile, levels, migrateToOneCollection,
    stampLadder: ladder, levelFor, levelOf, levelProgress, progressOf, quarterThreshold, trackPosition, earnedTrackRewards, upcomingMilestones, modeUnlockLevel, curveRevision, diplomaFor, ownedCards, seriesStatus, unlockedRoster, editionUnlockLevel, editionUnlocked, forgeSlotLevels, forgeSlotsOpen, unlockSource,
    seriesRewards, revealPlan, collectionScore, FOIL_SHEET, bookWallet,
    collectionComplete, foilRules, foilCurrency, ownedFoils, foilsComplete, nothingLeftToCollect, foilPool, foilDrawBlocker, drawFoil, ticketUse, foilTally, settle, migrateCurve, newCareer, boosterBlocker, openBooster, claimCard, isCollectible: (catalogId) => collectibleSet.has(catalogId), applyMatchResult, applyFieldTestRun, applyWeeklyBoss, applyJobBoard, applyPunchCard, grantRewards, timesheet, timesheetRules, paidTimeOff, clearanceRules, clearanceWeight, lifetimeMerit, applyPaidTimeOffHours, applySparringSheet,
    manifest, poolIsPlayable, resolveMatchPool, mergeCareers, chapterReplayShare,
  };
}
