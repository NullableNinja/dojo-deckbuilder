/**
 * The career's schema and its level track: the Clearance Levels and their milestones, settling a career after any
 * change, and a brand-new career. Part of createEconomy (collection.mjs); every function here reads the economy context `e`.
 */
import { STARTER_SOURCE, STUB, TICKET, addWallet, bookWallet, creditMerit, milestoneSource, openLedger, STUB_EXCHANGE_SOURCE } from "./wallet.mjs";

/**
 * The career's schema. 3: the wallet ledger. A build from before it (schema 2) reads a ledger career as newer, so its
 * guard stops it from storing or syncing a copy without the ledger. A schema-2 career opens its ledger on the way in
 * (what it holds is the baseline), so nothing about reading older careers changes.
 * 4: each milestone's rewards on their own ledger source (wallet.mjs milestoneSource). A schema-3 build books them
 * under the device, so a copy from each merged would pay every milestone twice: the schema-3 guard stops that build
 * from syncing a schema-4 career, and a schema-3 career moves its milestone rewards once on the way in
 * (migrations.mjs migrateMilestoneLedger), never adding to the balance.
 * 5: each receipt's wallet items on their own ledger source, the oldest folded into an archive with its last day
 * (receipt-ledger.mjs). A schema-4 build would merge an archive by the larger total and drop its day, and book receipts
 * under the device: its guard stops it from merging or syncing a schema-5 career (it keeps the newer copy untouched).
 * A schema-4 career needs nothing on the way in: what it booked under its devices stays there.
 */
export const CAREER_SCHEMA = 5;
/** The version of the one-collection migration (cut-over M10), kept on the career as `collectionMigration.version`. */
export const COLLECTION_MIGRATION = 1;
const QUARTERS = [25, 50, 75];

/** Older saves used the date of any win to track the daily bonus. */
export const firstWinBonusDay = (streak) => streak.lastFirstWinBonusDay === undefined ? streak.lastWinDay : streak.lastFirstWinBonusDay;

export function streakWithWinDays(current, best, lastWinDay, lastFirstWinBonusDay, lastResult) {
  return { current, best, lastWinDay, ...(lastFirstWinBonusDay !== lastWinDay ? { lastFirstWinBonusDay } : {}), ...(typeof lastResult === "string" ? { lastResult } : {}) };
}

const SEQ_DIGITS = 9;
/** The stamp of a streak no result has set yet: sequence 0. A record saved before stamps existed reads as this. */
export const STREAK_BASELINE = `${"0".repeat(SEQ_DIGITS)}||`;
/** A stamp's sequence number: the count of stamped results in this career's history, as far as this copy has seen. */
const stampSeq = (stamp) => (typeof stamp === "string" ? Number.parseInt(stamp.split("|")[0], 10) || 0 : 0);

/**
 * The stamp of the paid result that set a streak: `<seq>|<receipt at>|<match id>`. `seq` is one more than the stamp it
 * replaces (Lamport style), so a copy that has merged in a later stamp always writes a greater one, whatever its clock
 * says. A receipt with no time writes no new stamp. Written by applyMatchResult (the reward door, careerStore.fileResult), and
 * only for a result that can change the streak.
 */
export function streakStamp(receipt, previous) {
  if (!receipt.at) return previous;
  return `${String(stampSeq(previous) + 1).padStart(SEQ_DIGITS, "0")}|${receipt.at}|${receipt.matchId}`;
}

/** The order of two streaks: the later stamp, then the smaller streak, then the earlier win day. */
function laterStreak(left, right) {
  const bySeq = stampSeq(left.lastResult) - stampSeq(right.lastResult);
  if (bySeq) return bySeq > 0 ? left : right;
  if (left.lastResult !== right.lastResult) return left.lastResult > right.lastResult ? left : right;
  if (left.current !== right.current) return left.current < right.current ? left : right;
  return String(left.lastWinDay ?? "") <= String(right.lastWinDay ?? "") ? left : right;
}

/**
 * Two copies' streaks, merged. The streak (`current`, `lastWinDay`, its stamp) comes from the copy with the later stamp,
 * so a sync never forgives the losses the copy that is behind has not seen. A streak with no stamp (saved before stamps
 * existed) reads as STREAK_BASELINE, sequence 0, so it loses to any stamped result; two of them fall to the rest of the
 * order (the smaller streak, then the earlier win day), which can pay less than the old larger-streak rule, never more.
 * Either order gives the same streak. `best` and the first-win bonus day merge by maximum. The merged streak is always one
 * whole copy's, never longer than the larger.
 */
export function mergeStreaks(left, right) {
  const best = Math.max(left.best, right.best);
  const bonusDay = [firstWinBonusDay(left), firstWinBonusDay(right)].filter(Boolean).sort().pop() ?? null;
  const stamped = (streak) => ({ ...streak, lastResult: typeof streak.lastResult === "string" ? streak.lastResult : STREAK_BASELINE });
  const later = laterStreak(stamped(left), stamped(right));
  return streakWithWinDays(later.current, best, later.lastWinDay ?? null, bonusDay, later.lastResult);
}

// ---- Levels -------------------------------------------------------------------------------
/** Clearance Level for a Merit total. */
export function levelFor(e, merit) {
  const { levels } = e;
  return levels.reduce((reached, entry) => (merit >= entry.meritTotal ? entry.level : reached), levels[0].level);
}

/**
 * A career's Clearance Level: the level its Merit reaches, never below the highest level it has held (`levelFloor`).
 * Nobody is ever demoted: a retuned curve or a Merit total that goes down keeps the level the player had.
 */
export function levelOf(e, state) {
  const { finalLevel, levelFor, levels } = e;
  if (!state) return levels[0].level;
  return Math.max(levelFor(state.merit), Math.min(finalLevel.level, Number(state.levelFloor) || levels[0].level));
}

/** The Merit at which a level's quarter milestone pays (25, 50 or 75 per cent of the way to the next level). */
export function quarterThreshold(e, level, quarter) {
  const { levelByNumber } = e;
  const entry = levelByNumber.get(level);
  const next = levelByNumber.get(level + 1);
  if (!entry || !next) return null;
  return entry.meritTotal + Math.ceil(((next.meritTotal - entry.meritTotal) * quarter) / 100);
}

/** Every milestone on the track in Merit order: each level-up, and each quarter that has rewards. */
export function trackMilestones(e) {
  const { levels, levelByNumber, quarterThreshold } = e;
  return levels.flatMap((entry) => [
    { key: `level:${entry.level}`, level: entry.level, quarter: null, merit: entry.meritTotal, rewards: entry.rewards },
    ...QUARTERS.filter((quarter) => entry.quarters?.[quarter]?.length && levelByNumber.has(entry.level + 1))
      .map((quarter) => ({ key: `${entry.level}:${quarter}`, level: entry.level, quarter, merit: quarterThreshold(entry.level, quarter), rewards: entry.quarters[quarter] })),
  ]).sort((left, right) => left.merit - right.merit || (left.quarter ?? 0) - (right.quarter ?? 0));
}

/**
 * Where a career stands on the track for collectibles: its level plus the quarters of that level it has claimed
 * (7.75 = Level 7 and its 75% milestone). Cosmetics on a quarter carry that position as their `level`.
 */
export function trackPosition(e, state) {
  const { levelOf, quarterReached, unlockEverything } = e;
  if (unlockEverything) return Infinity;
  const level = levelOf(state);
  const reached = QUARTERS.filter((quarter) => quarterReached(state, level, quarter));
  return level + Math.max(0, ...reached) / 100;
}

/** A quarter milestone is held once claimed, or once the Merit reaches it (derived, like a level: a career past it has it). */
export function quarterReached(e, state, level, quarter) {
  const { levelOf, quarterThreshold } = e;
  if (!state) return false;
  if ((state.claimedQuarters ?? []).includes(`${level}:${quarter}`)) return true;
  const threshold = quarterThreshold(level, quarter);
  return threshold !== null && (state.merit >= threshold || levelOf(state) > level);
}

/** Every track reward this career has earned: the level-ups it holds and the quarter milestones it has reached. */
export function earnedTrackRewards(e, state) {
  const { levelOf, milestones, quarterReached, unlockEverything } = e;
  const level = unlockEverything ? Infinity : levelOf(state);
  return milestones.filter((entry) => (entry.quarter === null ? entry.level <= level : unlockEverything || quarterReached(state, entry.level, entry.quarter)))
    .flatMap((entry) => entry.rewards.map((reward) => ({ ...reward, level: entry.level, quarter: entry.quarter })));
}

/** The milestones still ahead of a career, nearest first (for "next reward" lines). */
export function upcomingMilestones(e, state, count = 3) {
  const { levelOf, milestones } = e;
  const quarters = new Set(state?.claimedQuarters ?? []);
  const level = levelOf(state);
  return milestones.filter((entry) => (entry.quarter === null ? entry.level > level : !quarters.has(entry.key) && entry.level >= level)).slice(0, count);
}

/** The Clearance Level a mode opens at (1: from the start), or null for a mode the track does not gate. */
export function modeUnlockLevel(e, mode) {
  const { modeLevel } = e;
  return modeLevel.get(mode) ?? null;
}

/** Progress inside the current level, for meters. After the last level it counts toward the next bonus reward. */
export function levelProgress(e, merit) {
  const { finalLevel, levelFor, levels, packs } = e;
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
export function progressOf(e, state) {
  const { levelByNumber, levelOf, levelProgress, quarterThreshold } = e;
  const level = levelOf(state);
  const merit = Math.max(state?.merit ?? 0, levelByNumber.get(level)?.meritTotal ?? 0);
  const progress = levelProgress(merit);
  const claimed = new Set(state?.claimedQuarters ?? []);
  const entry = levelByNumber.get(progress.level);
  const quarters = progress.maxed || !entry ? [] : QUARTERS.filter((quarter) => entry.quarters?.[quarter]?.length).map((quarter) => ({ quarter, merit: quarterThreshold(progress.level, quarter), claimed: claimed.has(`${progress.level}:${quarter}`), rewards: entry.quarters[quarter] }));
  return { ...progress, quarters };
}

/** The diploma for a level (diplomas borrow the Belt colours). */
export function diplomaFor(e, level) {
  const { packs } = e;
  return [...packs.levelTrack.diplomas].filter((diploma) => diploma.fromLevel <= level).pop() ?? packs.levelTrack.diplomas[0];
}

/** A reward's wallet effect: every earn-rule currency (Booster Tickets, Ticket Stubs, Foil Sheets) adds its count. */
export function payRewards(e, wallet, rewards) {
  const { walletCurrencies } = e;
  return rewards.reduce((next, reward) => (walletCurrencies.has(reward.kind) ? addWallet(next, reward.kind, reward.count ?? 1) : next), wallet);
}

/**
 * Claim every milestone the Merit total has reached, once each, in Merit order: each level-up and each quarter
 * milestone (25, 50 and 75 per cent of the way to the next level), plus bonus rewards after the last level.
 */
export function claimLevels(e, state) {
  const { finalLevel, levelFor, levels, milestones, packs, payRewards } = e;
  // The device's own changes are booked to it first; each milestone's rewards then go to that milestone's source.
  let next = bookWallet(state);
  const claimed = [];
  for (const milestone of milestones) {
    if (milestone.merit > next.merit) break;
    if (milestone.quarter === null) {
      if (next.claimedLevels.includes(milestone.level)) continue;
      next = bookWallet({ ...next, wallet: payRewards(next.wallet, milestone.rewards), claimedLevels: [...next.claimedLevels, milestone.level].sort((left, right) => left - right) }, milestoneSource(milestone.key));
      claimed.push({ level: milestone.level, rewards: milestone.rewards });
    } else {
      if ((next.claimedQuarters ?? []).includes(milestone.key)) continue;
      next = bookWallet({ ...next, wallet: payRewards(next.wallet, milestone.rewards), claimedQuarters: [...(next.claimedQuarters ?? []), milestone.key] }, milestoneSource(milestone.key));
      claimed.push({ level: milestone.level, quarter: milestone.quarter, rewards: milestone.rewards });
    }
  }
  const after = packs.levelTrack.afterFinalLevel;
  if (after?.meritPerReward && next.merit >= finalLevel.meritTotal) {
    const earned = Math.floor((next.merit - finalLevel.meritTotal) / after.meritPerReward);
    for (let bonus = next.bonusRewards; bonus < earned; bonus += 1) {
      next = bookWallet({ ...next, wallet: payRewards(next.wallet, after.rewards), bonusRewards: bonus + 1 }, milestoneSource(`bonus:${bonus + 1}`));
      claimed.push({ level: finalLevel.level, bonus: bonus + 1, rewards: after.rewards });
    }
  }
  const floor = Math.max(Number(next.levelFloor) || levels[0].level, levelFor(next.merit));
  if (floor !== next.levelFloor) next = { ...next, levelFloor: floor };
  return { state: next, claimed };
}

/** Exchange `count` lots of `rate` Ticket Stubs for a Booster Ticket each, booked to the one exchange source. */
function exchangeStubs(state, count, rate) {
  const wallet = addWallet(addWallet(state.wallet, STUB, -rate * count), TICKET, count);
  return bookWallet({ ...bookWallet(state), wallet }, STUB_EXCHANGE_SOURCE);
}

/**
 * Bring a state to rest: stubs exchange for tickets, newly reached levels pay out, and once the
 * whole collection is owned every ticket turns into Merit (which can reach a level, and so on).
 */
export function settle(e, state) {
  const { claimLevels, claimSeries, migrateCurve, migrateMilestoneLedger, nothingLeftToCollect, packs, stubRate, unlockEverything } = e;
  let next = migrateCurve(migrateMilestoneLedger(openLedger(state)));
  const report = { stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, levels: [], series: [] };
  for (let guard = 0; guard < 1000; guard += 1) {
    if (!unlockEverything) { const paid = claimSeries(next); next = paid.state; report.series.push(...paid.claimed); }
    const exchanged = Math.floor((next.wallet[STUB] ?? 0) / stubRate);
    if (exchanged) { next = exchangeStubs(next, exchanged, stubRate); report.stubsExchanged += exchanged; }
    const claimed = claimLevels(next);
    next = claimed.state; report.levels.push(...claimed.claimed);
    const tickets = next.wallet[TICKET] ?? 0;
    if (unlockEverything || !tickets || !nothingLeftToCollect(next)) break;
    const merit = tickets * packs.boosterRules.completedCollection.ticketConvertsToMerit;
    next = { ...next, ...creditMerit(next, { counted: merit }), wallet: addWallet(next.wallet, TICKET, -tickets) };
    report.ticketsConverted += tickets; report.meritFromTickets += merit;
  }
  return { state: bookWallet(next), report };
}

// ---- Profiles -----------------------------------------------------------------------------
/** A brand-new profile: the every-profile packs, the starting roster and the level-1 rewards. */
export function newCareer(e, { profileId, createdAt, rngSeed }) {
  const { curveRevision, levels, packs, settle } = e;
  const blank = {
    ledger: {}, ledgerSource: STARTER_SOURCE, milestoneLedger: true,
    schema: CAREER_SCHEMA, profileId, createdAt, packsRevision: packs.packsRevision, rngSeed: Number(rngSeed) >>> 0 || 1,
    packSerial: 0, starterKits: [], opened: [], packHistory: [], wallet: { [TICKET]: 0, [STUB]: 0 }, merit: 0, meritOnly: 0,
    claimedLevels: [], claimedQuarters: [], curveRevision, levelFloor: levels[0].level, keptRoster: [], modesUsed: [], claimedSeries: [], purchases: [], bonusRewards: 0, streak: { current: 0, best: 0, lastWinDay: null, lastResult: STREAK_BASELINE },
    stats: { wins: 0, losses: 0, byMode: {} }, receipts: [], openDojo: false,
  };
  // The level-1 rewards are the starter grant, booked to the source every career shares.
  const { ledgerSource: _starter, ...career } = settle(blank).state;
  return career;
}

/** The functions here that read the economy context, for createEconomy to bind. */
export const careerSchemaOps = { levelFor, levelOf, quarterThreshold, trackPosition, quarterReached, earnedTrackRewards, upcomingMilestones, modeUnlockLevel, levelProgress, progressOf, diplomaFor, payRewards, claimLevels, settle, newCareer };
