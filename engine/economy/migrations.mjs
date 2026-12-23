/**
 * Migrations: moving a career saved under an earlier level track, moving it to one collection (cut-over M10), and
 * merging two copies of a career. Part of createEconomy (collection.mjs); every function here reads the economy context `e`.
 */
import { mergePaidIds } from "./paid-ids.mjs";
import { mergeUsage } from "./card-stamps.mjs";
import { mergePaidTimeOff } from "./paid-time-off.mjs";
import { mergeTimesheets } from "./timesheet.mjs";
import { STARTER_SOURCE, addWallet, bookWallet, lifetimeMerit, mergeCounts, mergeLedgers, milestoneSource, openLedger, sortedUnique, walletOfLedger } from "./wallet.mjs";
import { COLLECTION_MIGRATION, mergeStreaks } from "./career-schema.mjs";
import { ledgerOf } from "./payroll.mjs";

/**
 * What a career saved before the migration owned: ownedCards, every key it opened (First Printing IDs included, which
 * the catalog no longer holds) and the cards of the retired Starter Kits it chose.
 */
export function ownedBeforeMigration(e, state) {
  const { ownedCards, retiredKits } = e;
  return new Set([...ownedCards(state), ...state.opened, ...(state.starterKits ?? []).flatMap((id) => retiredKits.get(id) ?? [])]);
}

// ---- A retuned track: move a career saved under an earlier one --------------------------------
/**
 * Every milestone a career already holds counts as claimed, with nothing paid: each level up to `levelFloor`, each
 * quarter of a level below it or whose threshold `merit` already passes, and each bonus after the last level that
 * `merit` already reaches. A career arriving from another track (or from before the track had a revision) never
 * collects, as new, rewards for ground it had already covered.
 */
function claimHeldMilestones(e, state, levelFloor, merit) {
  const { finalLevel, levels, milestones, packs } = e;
  const claimedQuarters = sortedUnique([...(state.claimedQuarters ?? []), ...milestones.filter((entry) => entry.quarter !== null && (entry.level < levelFloor || entry.merit <= merit)).map((entry) => entry.key)]);
  const claimedLevels = sortedUnique([...(state.claimedLevels ?? []), ...levels.filter((entry) => entry.level <= levelFloor).map((entry) => entry.level)].map(Number)).sort((left, right) => left - right);
  const span = packs.levelTrack.afterFinalLevel?.meritPerReward ?? 0;
  const reachedBonuses = span && merit >= finalLevel.meritTotal ? Math.floor((merit - finalLevel.meritTotal) / span) : 0;
  return { ...state, claimedLevels, claimedQuarters, levelFloor, bonusRewards: Math.max(Number(state.bonusRewards) || 0, reachedBonuses) };
}

/**
 * A career saved under an earlier revision of the track (content/packs.json levelTrack.previousRevisions) moves to
 * this one once: the same level (held by `levelFloor`, so nobody is demoted), every fighter and Boss it had unlocked
 * kept, and its foil-order progress (cards stamped to the cheap order price, in completed series, not yet foil)
 * converted into Foil Sheets. The move never mints anything: lifetime Merit (Merit plus Spare Merit, which fills Petty
 * Cash) stays the same, and no reward is paid for a level or quarter the career already held.
 * A record with no revision is read as this track's, with no move; it may come from before the track had quarters,
 * so the milestones it already holds (by its Merit, its floor and the levels it claimed) are marked claimed unpaid.
 * A revision the data does not describe keeps its Merit as it is.
 */
export function migrateCurve(e, state) {
  const { curveRevision, finalLevel, foilDraw, foilOrderSheets, ladder, levelByNumber, levelFor, packs, previousRevisions } = e;
  if (state.curveRevision === undefined || state.curveRevision === null) {
    const levelFloor = Math.max(Number(state.levelFloor) || 1, levelFor(Math.max(0, Number(state.merit) || 0)), ...(state.claimedLevels ?? []).map(Number).filter(Number.isFinite));
    return claimHeldMilestones(e, { ...state, curveRevision, keptRoster: state.keptRoster ?? [] }, levelFloor, Math.max(0, Number(state.merit) || 0));
  }
  const from = Number(state.curveRevision) || curveRevision;
  if (from >= curveRevision) return state.claimedQuarters ? state : { ...state, claimedQuarters: [] };
  const old = previousRevisions.get(from);
  const base = { ...openLedger(state), curveRevision, claimedQuarters: state.claimedQuarters ?? [], keptRoster: state.keptRoster ?? [] };
  if (!old) return base;
  const totals = old.meritTotals;
  const oldLevel = totals.reduce((reached, total, index) => (state.merit >= total ? index + 1 : reached), 1);
  let merit;
  if (oldLevel >= totals.length) {
    const span = packs.levelTrack.afterFinalLevel?.meritPerReward ?? 0;
    merit = finalLevel.meritTotal + Math.floor(((state.merit - totals.at(-1)) * span) / Math.max(1, old.afterFinalMeritPerReward ?? span));
  } else {
    const share = (state.merit - totals[oldLevel - 1]) / Math.max(1, totals[oldLevel] - totals[oldLevel - 1]);
    const low = levelByNumber.get(oldLevel)?.meritTotal ?? 0;
    const high = levelByNumber.get(oldLevel + 1)?.meritTotal ?? low;
    merit = Math.floor(low + share * (high - low));
  }
  const kept = [
    ...(old.startingCharacters ?? []),
    ...Object.entries(old.characterLevels ?? {}).filter(([, level]) => level <= oldLevel).map(([id]) => id),
    ...Object.entries(old.bossLevels ?? {}).filter(([, level]) => level <= oldLevel).map(([id]) => id),
  ];
  let wallet = state.wallet;
  // Foil-order progress (cards stamped to the cheap order price) becomes Foil Sheets (stamps.mjs).
  if (old.foilOrderConversion && foilDraw && ladder) wallet = addWallet(wallet, foilDraw.currency, foilOrderSheets(state, old.foilOrderConversion));
  // The career keeps its level and its share of the way through it: its level progress is set to that place on this
  // track. Level progress is a measure, not spendable Merit, so lifetime Merit (Petty Cash) stays the same: a track that
  // needs less keeps the rest as Spare Merit, and one that needs more takes the rise out of Spare Merit, then books what
  // is still short as trackCredit, level progress that pays nothing (wallet.mjs lifetimeMerit).
  const total = Math.max(0, lifetimeMerit(state));
  const spare = Math.max(0, total - merit);
  const levelFloor = Math.max(Number(state.levelFloor) || 1, oldLevel);
  const moved = claimHeldMilestones(e, { ...base, merit, meritOnly: spare, ...(merit + spare > total ? { trackCredit: merit + spare - total } : {}), wallet, keptRoster: [...new Set([...base.keptRoster, ...kept])].sort() }, levelFloor, merit);
  // The conversion is booked once per career, whatever revision it moved to, so two copies of the same career that
  // moved by different routes (one step or two) merge to one back pay.
  return bookWallet(moved, curveBackPaySource(state.profileId));
}

/** The one ledger source a career's curve back pay is booked under. */
export const curveBackPaySource = (profileId) => `curve-backpay:${profileId}`;
const REVISION_SOURCE = /^curve:\d+:(.+)$/;

/**
 * An older build booked curve back pay under `curve:<revision>:<profile>`, one source per revision, so a copy that
 * moved twice and a copy that moved once held it twice. Those sources fold into curveBackPaySource, the larger count
 * of each currency kept: one move, paid once.
 */
export function foldCurveSources(state) {
  const ledger = state.ledger ?? {};
  const legacy = Object.keys(ledger).filter((source) => REVISION_SOURCE.test(source));
  if (!legacy.length) return state;
  const folded = Object.fromEntries(Object.entries(ledger).filter(([source]) => !REVISION_SOURCE.test(source)));
  for (const source of legacy) {
    const into = curveBackPaySource(source.match(REVISION_SOURCE)[1]);
    const held = folded[into] ?? { earned: {}, spent: {} };
    folded[into] = { earned: mergeCounts(held.earned, ledger[source].earned), spent: mergeCounts(held.spent, ledger[source].spent) };
  }
  return { ...state, ledger: folded, wallet: walletOfLedger(folded, state.wallet) };
}

// ---- Schema 4: each milestone on its own ledger source --------------------------------------
/**
 * A career a schema-3 build kept booked its milestone rewards (levels, quarters, series, bonuses) under its device's
 * source. Once, on the way in, those rewards move to each milestone's own source (wallet.mjs milestoneSource), so a
 * copy from each build merges to them once. It is a move, never an addition: what a milestone's source gains is
 * taken from the career's other sources (not the shared starter grant), and only as far as they hold it, so the
 * balance is unchanged. A career on an older track moves its milestones with the track instead (migrateCurve).
 */
export function migrateMilestoneLedger(e, state) {
  const { curveRevision, finalLevel, milestones, packs, payRewards, seriesStatus } = e;
  if (state.milestoneLedger) return state;
  const marked = { ...state, milestoneLedger: true };
  if ((Number(state.curveRevision) || curveRevision) < curveRevision || !state.ledger) return marked;
  const claimedLevels = new Set((state.claimedLevels ?? []).map(Number));
  const claimedQuarters = new Set(state.claimedQuarters ?? []);
  const owed = milestones
    .filter((entry) => (entry.quarter === null ? entry.level !== 1 && claimedLevels.has(entry.level) : claimedQuarters.has(entry.key)))
    .map((entry) => [milestoneSource(entry.key), entry.rewards]);
  const claimedSeries = new Set(state.claimedSeries ?? []);
  for (const series of seriesStatus(state)) if (claimedSeries.has(series.id)) owed.push([milestoneSource(`series:${series.id}`), series.rewards]);
  const after = packs.levelTrack.afterFinalLevel;
  if (after?.meritPerReward && finalLevel) for (let bonus = 1; bonus <= (Number(state.bonusRewards) || 0); bonus += 1) owed.push([milestoneSource(`bonus:${bonus}`), after.rewards]);
  const ledger = Object.fromEntries(Object.entries(state.ledger).map(([source, entry]) => [source, { earned: { ...(entry.earned ?? {}) }, spent: { ...(entry.spent ?? {}) } }]));
  const donors = Object.keys(ledger).filter((source) => source !== STARTER_SOURCE && !source.startsWith("milestone:")).sort();
  for (const [target, rewards] of owed) {
    const due = payRewards({}, rewards);
    for (const [currency, amount] of Object.entries(due)) {
      let need = amount - (ledger[target]?.earned[currency] ?? 0);
      for (const donor of donors) {
        if (need <= 0) break;
        const take = Math.min(need, ledger[donor].earned[currency] ?? 0);
        if (!take) continue;
        ledger[donor].earned[currency] -= take;
        ledger[target] ??= { earned: {}, spent: {} };
        ledger[target].earned[currency] = (ledger[target].earned[currency] ?? 0) + take;
        need -= take;
      }
    }
  }
  return { ...marked, ledger: Object.fromEntries(Object.entries(ledger).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))) };
}

// ---- Import -------------------------------------------------------------------------------
/**
 * Merge an imported career into this one. Nothing is ever lost: opened cards and kits are
 * unioned, the higher Merit wins, and the wallet ledgers merge source by source (see "The wallet ledger"), so a
 * spend stays spent, the same copy adds nothing twice and each device's earnings count once. `source`: the device
 * the merged career is booked to from here on (default: the local copy's).
 */
/** Shop receipts: the union by receipt id, oldest first, so two devices' purchases are both kept and none twice. */
export function mergePurchases(local = [], imported = []) {
  const byId = new Map([...local, ...imported].map((receipt) => [receipt.id, receipt]));
  return [...byId.values()].sort((left, right) => String(left.at ?? "").localeCompare(String(right.at ?? "")) || String(left.id).localeCompare(String(right.id)));
}

/** `{ latestDay }`: the later "YYYY-MM-DD" day the two copies filed, or nothing when neither has one. */
function latestDayOf(local, imported) {
  const days = [local.latestDay, imported.latestDay].filter((day) => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)).sort();
  return days.length ? { latestDay: days.at(-1) } : {};
}

/** `{ merit, meritOnly, trackCredit }` of the copy with the larger lifetime Merit (the larger counted Merit on a tie). */
function lifetimeMeritOf(local, imported) {
  const whole = (value) => Math.max(0, Number(value) || 0);
  // trackCredit always travels with its pair, so the losing copy's credit never survives next to the winner's Merit.
  const pair = (state) => ({ merit: whole(state.merit), meritOnly: whole(state.meritOnly), trackCredit: whole(state.trackCredit) });
  const [left, right] = [pair(local), pair(imported)];
  const total = (entry) => entry.merit + entry.meritOnly - entry.trackCredit;
  return total(right) > total(left) || (total(right) === total(left) && right.merit > left.merit) ? right : left;
}

export function mergeCareers(e, localState, importedState, { source = localState.ledgerSource } = {}) {
  const { migrateCurve, migrateMilestoneLedger, migrateToOneCollection, settle } = e;
  // Both copies move to this track first, so Merit is compared on one curve, each with its wallet booked first.
  // Once either copy holds one collection, both do, so an older import never arrives half-moved.
  const oneCollection = [localState, importedState].some((state) => state.collectionMigration?.version >= COLLECTION_MIGRATION);
  const ready = (state) => { const booked = migrateMilestoneLedger(bookWallet(state)); return foldCurveSources(migrateCurve(oneCollection ? migrateToOneCollection(booked).state : booked)); };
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
    // Merit and Spare Merit travel together, from the copy with the larger lifetime total: taking each one's larger
    // value separately could add up to more than either copy ever earned.
    ...lifetimeMeritOf(local, imported),
    claimedLevels: [...new Set([...local.claimedLevels, ...imported.claimedLevels].map(Number))].sort((left, right) => left - right),
    claimedSeries: sortedUnique([...(local.claimedSeries ?? []), ...(imported.claimedSeries ?? [])]),
    purchases: mergePurchases(local.purchases, imported.purchases),
    claimedQuarters: [...new Set([...(local.claimedQuarters ?? []), ...(imported.claimedQuarters ?? [])])],
    levelFloor: Math.max(Number(local.levelFloor) || 1, Number(imported.levelFloor) || 1),
    keptRoster: [...new Set([...(local.keptRoster ?? []), ...(imported.keptRoster ?? [])])].sort(),
    modesUsed: [...new Set([...(local.modesUsed ?? []), ...(imported.modesUsed ?? [])])].sort(),
    ...(oneCollection ? { collectionMigration: [local.collectionMigration, imported.collectionMigration].filter(Boolean).sort((left, right) => right.version - left.version)[0] } : {}),
    bonusRewards: Math.max(local.bonusRewards, imported.bonusRewards),
    streak: mergeStreaks(local.streak, imported.streak),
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
    // Story fight pays: the larger count per fight (a pay on either device counts); absent while neither has any.
    ...(local.storySlots || imported.storySlots ? { storySlots: mergeCounts(local.storySlots, imported.storySlots) } : {}),
    // The latest day filed: the later of the two, so a merge never reopens a day either copy has filed.
    ...latestDayOf(local, imported),
    // Every receipt id either copy was paid for (engine/economy/paid-ids.mjs), so neither pays it again.
    ...(local.paidIds === undefined && imported.paidIds === undefined ? {} : { paidIds: mergePaidIds(local.paidIds, imported.paidIds) }),
  };
  // A career with no track credit holds no trackCredit field, as normalizeState and migrateCurve write it.
  const { trackCredit, ...withoutCredit } = merged;
  return settle(trackCredit ? merged : withoutCredit).state;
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
export function migrateToOneCollection(e, state) {
  const { cardsById, keyPrefix, ownedBeforeMigration, packById, renames, retiredSeries, unlockedRoster } = e;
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

/** The functions here that read the economy context, for createEconomy to bind. */
export const migrationsOps = { ownedBeforeMigration, migrateCurve, migrateMilestoneLedger, mergeCareers, migrateToOneCollection };
