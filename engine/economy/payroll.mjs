/**
 * Payroll: what a finished match, a Field Test run or a sheet of sparring reports pays, with the Timesheet, Paid Time
 * Off and Clearance splits. Part of createEconomy (collection.mjs): a function that takes `e` reads the economy context.
 */
import { chargeTimesheet, readTimesheet, timesheetExempt, timesheetStatus } from "./timesheet.mjs";
import { creditPaidTimeOff, readPaidTimeOff, spendPaidTimeOff } from "./paid-time-off.mjs";
import { firstWinBonusDay, streakStamp, streakWithWinDays } from "./career-schema.mjs";
import { earnGate, ideaPay, ideaRule, stakeBonus } from "./earn-rules.mjs";
import { autoMeritShare, autoPaysAsHand, effortAttendance, effortParts } from "./effort.mjs";
import { ditheredMerit, watchedSourceWeight } from "./watched-source.mjs";
import { chapterReplayShare, countSlotPay, replayShare, storyActScale, storyBoutShare } from "./story-replay.mjs";
import { handsOnLine } from "./hands-on.mjs";
import { STUB, TICKET, addWallet, alreadyPaid, bookReceipt, creditMerit, tally, unwatchedParts, wholeMerit } from "./wallet.mjs";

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

// ---- Matches ------------------------------------------------------------------------------

/**
 * Hit Your Numbers (house rule Quota): a line paying earnRules.ideas "quota" per quarter met (`receipt.quota.met`), at
 * most the rule's unitsPerDay across the local day (counted from the stored receipts' `quotaPaid`). Null when the rule
 * is off, nothing was met or the day's quota pay is spent.
 */
export function quotaLine(earn, state, receipt) {
  const met = Math.max(0, Math.floor(Number(receipt.quota?.met) || 0));
  const rule = ideaRule(earn, "quota");
  if (!met || !rule) return null;
  const day = receipt.day ?? null;
  const unitsToday = (state.receipts ?? []).filter((entry) => entry.quotaPaid && entry.day === day).reduce((sum, entry) => sum + entry.quotaPaid, 0);
  const units = rule.unitsPerDay == null ? met : Math.max(0, Math.min(met, rule.unitsPerDay - unitsToday));
  const merit = ideaPay(earn, "quota", { units: met, unitsToday }).merit ?? 0;
  return units && merit ? { id: "quota", merit, tickets: 0, stubs: 0, times: units } : null;
}
export function tableRule(e, table) {
  const { earn } = e;
  return earn.tables.find((entry) => entry.id === table)?.rewards ?? "none";
}

/** The share of Merit a table pays (an auto-battled bout pays part of what fighting it yourself pays). */
export function tableEntry(e, table) {
  const { earn } = e;
  return earn.tables.find((entry) => entry.id === table) ?? {};
}

export function tableShare(e, table) {
  const { earn } = e;
  return Math.min(1, Math.max(0, earn.tables.find((entry) => entry.id === table)?.meritShare ?? 1));
}

// ---- The Timesheet (engine/economy/timesheet.mjs): one daily allowance for Merit earned without the player -----------------
/** The career's ledger; a record from before the Timesheet reads its old auto-battle cap as today's use, with no carry. */
export function ledgerOf(state) {
  return readTimesheet(state.timesheet, state.capped);
}

/** The brass meter's numbers on `day`, for one source's room when `source` is given (null without Timesheet rules). */
export function timesheet(e, state, day, source = null) {
  const { timesheetRules } = e;
  return (timesheetRules ? timesheetStatus(ledgerOf(state), timesheetRules, day, source) : null);
}

/**
 * Charge the unattended part of each line to the Timesheet. `parts[i]` is how much of `lines[i].merit` was earned
 * without the player; what does not fit is taken off that line, in line order. Returns the payroll's "timesheet" line
 * (null when nothing was charged) and the career fields to write.
 */
export function chargeLines(e, state, lines, parts, { day, source, unpaid = false }) {
  const { timesheetRules } = e;
  const asked = parts.reduce((sum, part) => sum + part, 0);
  if (!timesheetRules || (asked <= 0 && !unpaid)) return { line: null, fields: {}, paid: 0 };
  const charge = chargeTimesheet(ledgerOf(state), timesheetRules, { day, source, merit: asked, unpaid });
  // A free source (a watched Ladder reel) is never charged: nothing to trim, no ledger to write, no "timesheet" line.
  if (charge.free) return { line: null, fields: {}, paid: charge.paid };
  let room = charge.paid;
  lines.forEach((line, index) => { const kept = Math.min(parts[index], room); room -= kept; line.merit -= parts[index] - kept; });
  const status = timesheetStatus(charge.sheet, timesheetRules, charge.sheet.day, source);
  const line = { id: "timesheet", merit: 0, tickets: 0, stubs: 0, source, charged: charge.paid, asked, short: charge.short, ...(unpaid ? { unpaid: true } : {}), used: status.used, allowance: status.allowance, carried: status.carried };
  return { line, fields: { timesheet: charge.sheet }, paid: charge.paid };
}

/** The payroll's "timesheet-exempt" line for an exempt match with Merit earned without the player (null when none was). */
export function exemptLine(parts, source) {
  const asked = parts.reduce((sum, part) => sum + part, 0);
  return { line: asked > 0 ? { id: "timesheet-exempt", merit: 0, tickets: 0, stubs: 0, source, asked } : null, fields: {}, paid: asked };
}

export function modeRule(e, mode) {
  const { earn } = e;
  return earn.modes.find((entry) => entry.mode === mode) ?? {};
}

/** Bonuses a receipt qualifies for, by the earn rules' `when` vocabulary. */
export function qualifyingBonuses(e, state, receipt, streak) {
  const { earn, modeRule } = e;
  const won = receipt.result === "win";
  const checks = {
    "first-win-local-day": () => won && firstWinBonusDay(state.streak) !== receipt.day,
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
 * `asHand` (a handRateEvents match, Story Mode): every line pays in full and Tickets are paid; watching counts toward
 * the level by handRateWatchedBySpeed and skipping by the unwatched weight (earnRules.clearance).
 */
export function autoPlayShare(e, control, { asHand = false } = {}) {
  const { earn } = e;
  const turns = Math.max(0, Math.floor(Number(control?.turns) || 0));
  const autoTurns = Math.min(turns, Math.max(0, Math.floor(Number(control?.autoTurns) || 0)));
  if (!earn.autoPlay || !turns || !autoTurns) return { rate: 1, ticketsPaid: true, line: null };
  const unwatchedTurns = Math.min(autoTurns, Math.max(0, Math.floor(Number(control?.unwatchedTurns) || 0)));
  const watchedSpeeds = readWatchedSpeeds(control?.watchedSpeeds, autoTurns - unwatchedTurns);
  const self = (turns - autoTurns) / turns;
  const floor = asHand ? 1 : Math.min(1, Math.max(0, earn.autoPlay.allAutoMeritShare));
  const rate = floor + (1 - floor) * self;
  // ticketsCountWatched (earnRules.fullPay): the turns Auto played while you watched count as yours for Tickets.
  const ticketShare = earn.autoPlay.ticketsCountWatched ? (turns - unwatchedTurns) / turns : self;
  return { rate, floor, asHand, ticketsPaid: asHand || ticketShare >= (earn.autoPlay.ticketsNeedSelfShare ?? 0), line: { id: "auto-share", merit: 0, tickets: 0, stubs: 0, turns, autoTurns, rate, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(watchedSpeeds ? { watchedSpeeds } : {}), ...(asHand ? { asHand: true } : {}) } };
}

/**
 * Who earned what share of a match's paid Merit: of a match paid at `rate`, each hand-played turn earned `1 / turns`
 * of the full Merit and each Auto turn `floor / turns`, so a share is that turn count's part divided by the rate.
 * A bout finished unwatched after fewer than handOffFullCreditShare of its turns were played by hand (packs.json
 * earnRules.clearance) counts those hand turns as unwatched too: tapping one turn and skipping the rest is a hand-off,
 * so it is charged to the Timesheet and counts toward the level like the rest of the bout (decision 257's option a).
 */
export function controlShares(e, autoShare) {
  const { clearanceRules, watchedTurnsWeight } = e;
  if (!autoShare.line) return { hand: 1, watched: 0, unwatched: 0 };
  const { turns, autoTurns, unwatchedTurns = 0 } = autoShare.line;
  const handTurns = turns - autoTurns;
  const hand = handTurns / turns / autoShare.rate;
  const watched = (autoShare.floor * (autoTurns - unwatchedTurns)) / turns / autoShare.rate;
  const unwatched = (autoShare.floor * unwatchedTurns) / turns / autoShare.rate;
  const handedOff = unwatchedTurns > 0 && handTurns / turns < (clearanceRules?.handOffFullCreditShare ?? 0);
  // Auto that pays as by hand weighs watching by its own speed table (earnRules.autoPlay.handRateWatchedBySpeed).
  const speedTable = autoShare.asHand ? e.earn.autoPlay.handRateWatchedBySpeed : undefined;
  const watchedWeight = watchedTurnsWeight(autoTurns - unwatchedTurns, autoShare.line.watchedSpeeds, speedTable);
  return handedOff ? { hand: 0, watched, unwatched: unwatched + hand, watchedWeight } : { hand, watched, unwatched, watchedWeight };
}

// ---- Clearance (packs.json earnRules.clearance): what counts toward the level -------------------------------------
/** The share of a source's Merit that counts toward the Clearance Level (1 for everything without rules). */
export function clearanceWeight(e, source) {
  const { clearanceRules } = e;
  return (clearanceRules ? clearanceRules.weights[source] ?? 1 : 1);
}

/**
 * The share of watched Auto's Merit that counts at `speed` (packs.json earnRules.clearance.watchedBySpeed): the
 * listed speed at or below it, else `weights.watched`. Faster watching counts less, so watching never out-levels
 * playing per minute.
 */
export function watchedWeightAt(e, speed, table = e.clearanceRules?.watchedBySpeed ?? {}) {
  const { clearanceWeight } = e;
  const listed = Object.keys(table).map(Number).filter((listedSpeed) => listedSpeed <= speed).sort((a, b) => b - a)[0];
  return listed !== undefined ? table[listed] : clearanceWeight("watched");
}

/**
 * The average weight of `watched` Auto turns, `speeds` of them ({ [speed]: turns }) watched faster than 1x. `table`:
 * the speed table to weigh them by (default earnRules.clearance.watchedBySpeed).
 */
export function watchedTurnsWeight(e, watched, speeds, table = undefined) {
  const watchedWeightAt = (speed) => e.watchedWeightAt(speed, table);
  if (watched <= 0) return watchedWeightAt(1);
  const fast = Object.entries(speeds ?? {}).map(([speed, turns]) => [Number(speed), Math.min(watched, turns)]);
  const fastTurns = fast.reduce((sum, [, turns]) => sum + turns, 0);
  return (Math.max(0, watched - fastTurns) * watchedWeightAt(1) + fast.reduce((sum, [speed, turns]) => sum + turns * watchedWeightAt(speed), 0)) / Math.max(watched, fastTurns);
}

/**
 * Set each line's `counted`: the Merit of it that counts toward the Clearance Level. `before[i]` is the line's Merit
 * before the Timesheet trimmed it and `parts[i]` the part of that earned without the player (charged to `source`);
 * what the Timesheet paid of that part counts at the source's weight, the attended rest at the hand and watched
 * weights in the proportion of `shares`. A line never counts more than it paid. With `sourceWeight` (a watched reel)
 * and `ditherKey` (the receipt's id), the whole credit is dithered (ditheredMerit); every other line is rounded.
 */
export function countLines(e, lines, before, parts, shares, source, sourceWeight = null, ditherKey = null) {
  const { clearanceWeight, watchedWeightAt } = e;
  const unattendedWeight = sourceWeight ?? clearanceWeight(source);
  const attendedShares = shares.hand + shares.watched;
  const watchedWeight = shares.watchedWeight ?? watchedWeightAt(1);
  const attendedWeight = attendedShares > 0 ? (shares.hand * clearanceWeight("hand") + shares.watched * watchedWeight) / attendedShares : clearanceWeight("hand");
  lines.forEach((line, index) => {
    const unattendedPaid = Math.max(0, parts[index] - (before[index] - line.merit));
    const attended = Math.max(0, line.merit - unattendedPaid);
    const exact = attended * attendedWeight + unattendedPaid * unattendedWeight;
    line.counted = Math.min(line.merit, sourceWeight !== null && ditherKey !== null ? ditheredMerit(exact, ditherKey, index) : wholeMerit(exact));
  });
  // A watched reel counted by its time on screen (watched-source.mjs) says so, so the payroll can give the reason.
  if (sourceWeight !== null && sourceWeight < clearanceWeight(source)) lines.push({ id: "watched-time", merit: 0, tickets: 0, stubs: 0, counted: 0, source, share: Math.round((100 * sourceWeight) / clearanceWeight(source)) / 100 });
}

/** The split a receipt keeps: turns, Auto turns, and the unwatched and fast-watched ones when there were any. */
export function receiptControl({ turns, autoTurns, unwatchedTurns, watchedSpeeds }) {
  return { turns, autoTurns, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(watchedSpeeds ? { watchedSpeeds } : {}) };
}

/**
 * A receipt's { [speed]: turns } for Auto turns watched faster than 1x (data: whole speeds above 1, whole counts), at
 * most `watched` turns in all, fastest first. Null when there are none.
 */
export function readWatchedSpeeds(raw, watched) {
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
export function paidTimeOff(e, state) {
  const { ptoRules } = e;
  return (ptoRules ? { bank: readPaidTimeOff(state.pto).bank, cap: ptoRules.bank, perHour: ptoRules.perHour, bonus: ptoRules.bonus } : null);
}

/** Bank `hours` whole hours away. Returns { state, credited }. */
export function applyPaidTimeOffHours(e, state, hours) {
  const { ptoRules, unlockEverything } = e;
  if (!ptoRules || unlockEverything) return { state, credited: 0 };
  const { pto, credited } = creditPaidTimeOff(state.pto, ptoRules, hours);
  return { state: credited ? { ...state, pto } : state, credited };
}

/** The payroll's "paid-time-off" line for a hand-played match, and the bank after it (null when nothing is spent). */
export function paidTimeOffLine(e, state, lines, autoShare) {
  const { clearanceWeight, ptoRules } = e;
  if (!ptoRules) return null;
  const turns = autoShare.line?.turns ?? 0;
  const selfShare = turns ? (turns - autoShare.line.autoTurns) / turns : 1;
  const merit = lines.reduce((sum, line) => sum + line.merit, 0);
  const { pto, spent } = spendPaidTimeOff(state.pto, ptoRules, { merit, selfShare });
  return spent > 0 ? { pto, line: { id: "paid-time-off", merit: spent, counted: Math.min(spent, wholeMerit(spent * clearanceWeight("paid-time-off"))), tickets: 0, stubs: 0, bank: pto.bank } } : null;
}

/** The Timesheet source of a match played wholly without its player: the receipt's own (auto-continue, a sparring report), else its table's (a Ladder auto-battle). */
export function unattendedSource(e, receipt) {
  const { tableEntry } = e;
  return receipt.timesheet?.source ?? tableEntry(receipt.table).timesheet ?? null;
}

/**
 * Escalate to HR (engine/table-rules/stakes.mjs; earnRules.ideas "escalate"): a bout won at a raised stake (`receipt.stake`
 * above 1) adds the stake's bonus, capped by the rule; one lost at a raised stake forfeits the result line's Merit. Null
 * when the bout was not escalated or the rule is off. Changes `result` in place for a forfeit.
 */
function stakeLine(earn, receipt, result) {
  const stake = Number(receipt.stake) || 1;
  if (stake <= 1 || !ideaRule(earn, "escalate")) return null;
  const practice = Boolean(receipt.practice);
  if (receipt.result === "win") return { id: "stake", merit: stakeBonus(earn, "escalate", { baseMerit: result.merit, practice }), tickets: 0, stubs: 0, stake };
  const forfeited = practice ? 0 : result.merit;
  result.merit -= forfeited;
  return { id: "stake", merit: 0, tickets: 0, stubs: 0, stake, forfeited };
}

export function applyMatchResult(e, state, receipt) {
  const { autoPlayShare, chargeLines, controlShares, countLines, earn, levelOf, modeRule, paidTimeOffLine, qualifyingBonuses, replayShare, settle, stampPlays, storyActScale, tableEntry, tableRule, tableShare, timesheetRules, unattendedSource, unlockEverything, unlockedRoster } = e;
  const tableRewards = tableRule(receipt.table);
  const none = (reason) => ({ state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: levelOf(state), levelAfter: levelOf(state), levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } });
  if (unlockEverything) return none("unlock-everything");
  // A practice bout (a Redo the Meeting cut, receipt.practice) pays nothing and changes no record: the one earn gate decides.
  if (!earnGate({ practice: receipt.practice === true }).pays) return none("practice");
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
  const stake = stakeLine(earn, receipt, lines[0]);
  if (stake) lines.push(stake);
  // Effort: longer modes and special events pay more (packs.json effortMeritMultiplier, eventMeritMultipliers), as
  // their own line, on top of the result's own Merit. Never below 1, so nothing pays less than Quick Duel.
  // A table without bonuses (auto-battles: the computer played your seat) pays the result alone.
  // A match played wholly without its player pays the same way, whatever table it names: no bonuses, only Merit.
  // Full pay (earnRules.fullPay): a reel watched to its end is attended play, and unattended play keeps its bonuses.
  // "Keep going unpaid" (an unattended bout filed unpaid) pays 0 Merit and carries no extras: no streak, no bonuses.
  const watchedReel = Boolean(unattended && timesheetRules?.watchedIsAttended && timesheetRules.sources?.[unattended]?.free);
  const unpaid = Boolean(unattended && receipt.timesheet?.unpaid);
  const extras = !unpaid && tableEntry(receipt.table).bonuses !== false && (!unattended || watchedReel || Boolean(timesheetRules?.unattendedBonuses));
  const effort = extras ? Math.max(1, mode.effortMeritMultiplier ?? 1) * Math.max(1, earn.eventMeritMultipliers?.[receipt.event] ?? 1) : 1;
  const autoShare = autoPlayShare(receipt.control, { asHand: autoPaysAsHand(e, receipt.event) }), attended = effortAttendance(e, autoShare);
  if (effort > 1) lines.push({ id: "effort", merit: wholeMerit(lines[0].merit * (effort - 1) * attended), tickets: 0, stubs: 0, multiplier: { kind: "effort", key: receipt.event && earn.eventMeritMultipliers?.[receipt.event] ? receipt.event : receipt.mode, value: effort }, ...(attended < 1 ? { rate: attended } : {}) });
  if (extras && (!won || mode.extraMeritOnWin) && mode.extraMeritPerOpponent && Number(receipt.opponents) > 1) lines.push({ id: "extra-opponents", merit: mode.extraMeritPerOpponent * (Number(receipt.opponents) - 1), tickets: 0, stubs: 0, times: Number(receipt.opponents) - 1 });
  const streakCurrent = !extras ? state.streak.current : won ? state.streak.current + 1 : 0;
  for (const { bonus, times } of extras ? qualifyingBonuses(state, receipt, streakCurrent) : []) {
    lines.push({ id: bonus.id, merit: (bonus.grants.merit ?? 0) * times, tickets: (bonus.grants[TICKET] ?? 0) * times, stubs: (bonus.grants[STUB] ?? 0) * times, times });
  }
  const quota = extras ? quotaLine(earn, state, receipt) : null;
  if (quota) lines.push(quota);
  const meritOnly = tableRewards === "merit-only" || !autoShare.ticketsPaid || (Boolean(unattended) && !(watchedReel && timesheetRules.watchedTickets !== false));
  if (meritOnly) for (const line of lines) { line.tickets = 0; line.stubs = 0; }
  // A Story bout is also priced by its act's share of the level curve (earnRules.storyActs; 1 for every act today).
  const share = tableShare(receipt.table) * autoShare.rate * storyActScale(receipt);
  if (share !== 1) for (const line of lines) line.merit = wholeMerit(line.merit * share);
  // A story chapter's bout replayed (earnRules.storyReplay, engine/economy/story-replay.mjs): Merit at the share its
  // chapter's finishes and the fight's own pays so far allow. A line notes it, so the payroll can say why.
  const replay = replayShare(state, receipt);
  if (replay.share < 1) {
    for (const line of lines) Object.assign(line, { merit: wholeMerit(line.merit * replay.share) }, replay.slotShare < 1 ? { tickets: 0, stubs: 0 } : {});
    lines.push({ id: "story-replay", merit: 0, tickets: 0, stubs: 0, finishes: replay.finishes, share: replay.share, ...(replay.slotShare < 1 ? { slotPays: replay.slotPays } : {}) });
  }
  // The Timesheet: a match played wholly without its player (a Ladder auto-battle, auto-continue, a sparring report)
  // charges all of its Merit to its source; a match on the mat charges the share earned by Auto turns finished
  // unwatched. Turns Auto played while you watched are never charged.
  const day = receipt.day ?? null;
  const shares = unattended ? { hand: 0, watched: 0, unwatched: 1 } : controlShares(autoShare);
  const parts = effortParts(earn, lines, unwatchedParts(lines, shares), autoShare);
  const before = lines.map((line) => line.merit);
  const source = unattended ?? "unwatched";
  // An exempt event (earnRules.timesheet.exempt, Story Mode) pays every line in full and leaves the Timesheet alone;
  // what was earned without the player still counts toward the level at its source's weight (countLines).
  const exempt = timesheetExempt(timesheetRules, receipt.event);
  const charged = exempt ? exemptLine(parts, source) : chargeLines(state, lines, parts, { day, source, unpaid });
  countLines(lines, before, parts, shares, source, watchedSourceWeight(e, unattended, receipt.timesheet?.speed, receipt.timesheet?.watchedSeconds, receipt.timesheet?.reelSeconds), String(receipt.matchId ?? ""));
  // The Hands-on bonus (hands-on.mjs) for the turns played by hand, from the bout's own lines; then Paid Time Off
  // (paid-time-off.mjs), scaled the same way, so neither pays on the other. Play wholly without the player gets neither.
  const handsOn = handsOnLine(earn.handsOn, lines, unattended ? 0 : shares.hand * autoShare.rate, e.stubRate);
  const pto = unattended ? null : paidTimeOffLine(state, lines, autoShare);
  for (const extra of [pto?.line, handsOn]) if (extra) lines.push(extra);
  if (autoShare.line) lines.push(autoShare.line);
  if (charged.line) lines.push(charged.line);
  const totals = tally(lines);
  const { merit, tickets, stubs } = totals;
  const byMode = state.stats.byMode[receipt.mode] ?? { wins: 0, losses: 0 };
  const rosterBefore = unlockedRoster(state);
  const firstWinLine = earn.bonuses.find((bonus) => bonus.when === "first-win-local-day")?.id;
  const paidFirstWin = lines.some((line) => line.id === firstWinLine && (line.merit > 0 || line.tickets > 0 || line.stubs > 0));
  const bonusDay = paidFirstWin ? receipt.day ?? firstWinBonusDay(state.streak) : firstWinBonusDay(state.streak);
  const winDay = won ? receipt.day ?? state.streak.lastWinDay : state.streak.lastWinDay;
  const paid = {
    ...state,
    ...creditMerit(state, totals),
    wallet: addWallet(addWallet(state.wallet, TICKET, tickets), STUB, stubs),
    streak: streakWithWinDays(streakCurrent, Math.max(state.streak.best, streakCurrent), winDay, bonusDay, extras ? streakStamp(receipt, state.streak.lastResult) : state.streak.lastResult),
    stats: { wins: state.stats.wins + (won ? 1 : 0), losses: state.stats.losses + (won ? 0 : 1), byMode: { ...state.stats.byMode, [receipt.mode]: { wins: byMode.wins + (won ? 1 : 0), losses: byMode.losses + (won ? 0 : 1) } } },
    receipts: [...state.receipts, { matchId: receipt.matchId, mode: receipt.mode, result: receipt.result, merit, counted: totals.counted, tickets, stubs, at: receipt.at ?? null, ...(receipt.event ? { event: receipt.event } : {}), ...(receipt.runId ? { runId: receipt.runId } : {}), ...(autoShare.line ? { control: receiptControl(autoShare.line) } : {}), ...(charged.line ? { source: charged.line.source } : {}), ...(quota ? { day: receipt.day ?? null, quotaPaid: quota.times } : {}) }].slice(-100),
    ...charged.fields,
    ...(pto ? { pto: pto.pto } : {}),
    ...(replay.key && won && receipt.finishes ? { storyFinishes: { ...(state.storyFinishes ?? {}), [replay.key]: replay.finishes + 1 } } : {}), ...(replay.slotKey ? { storySlots: countSlotPay(state.storySlots, replay.slotKey) } : {}),
  };
  // Card stamps (stamps.mjs): a match that pays stamps the cards its player played; a Gold Seal files a foil.
  const stamped = stampPlays(state, { played: receipt.played, won, unattended });
  if (stamped.usage) paid.usage = stamped.usage;
  if (stamped.goldFoils.length) paid.foils = [...(state.foils ?? []), ...stamped.goldFoils];
  const settled = settle(bookReceipt(state, paid, receipt.matchId, receipt.at ?? null));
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
export function applyFieldTestRun(e, state, { runId, floorsCleared, passed, firstPassWithFighter = false, foughtShare = 1, watchedShare = 0, watchedPace = 1, chainWatchedShare, chainWatchedPace = 1, day = null, at = null, timesheetSource = "ladder-auto", unpaid = false }) {
  const { chargeLines, countLines, earn, levelOf, settle, tableShare, unlockEverything, unlockedRoster } = e;
  const rules = earn.fieldTestRun;
  const level = levelOf(state);
  const none = (reason) => ({ state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: level, levelAfter: level, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } });
  if (unlockEverything) return none("unlock-everything");
  const matchId = `field-run:${runId}`;
  if (!rules || alreadyPaid(state, matchId)) return none("already-paid");
  // The commendation scales with the bouts you fought yourself. The auto-battled share pays at the auto-battle
  // table's rate: the part whose reels were watched to the end (`watchedShare`) like a watched reel (never charged, and
  // counted by the share of their 1x length they played, `watchedPace`, as each reel is: watched-source.mjs), the rest
  // charged to the Timesheet, so auto-played runs cannot farm Merit past it.
  // Watched reels count by who played them: a one-tap reel as ladder-watched, a reel Standing Orders played as
  // auto-continue-watched, each at its own source's weight (the Ladder rules audit: a watched one-tap reel is never
  // second-class because the run also used orders). A caller that names no chain share files every watched reel under
  // the run's source, as before.
  const fought = Math.min(1, Math.max(0, Number(foughtShare) || 0));
  const unit = (value) => Math.max(0, Number(value) || 0);
  const split = chainWatchedShare !== undefined;
  const reels = split
    ? [{ share: unit(watchedShare), pace: watchedPace, source: "ladder-watched" }, { share: unit(chainWatchedShare), pace: chainWatchedPace, source: "auto-continue-watched" }]
    : [{ share: unit(watchedShare), pace: watchedPace, source: timesheetSource === "auto-continue" ? "auto-continue-watched" : "ladder-watched" }];
  const watched = Math.min(1 - fought, reels.reduce((sum, reel) => sum + reel.share, 0));
  const autoRate = (1 - fought - watched) * tableShare("auto-battle");
  const attendedRate = fought + watched * tableShare("auto-battle");
  const ticketsEarned = fought + (rules.ticketsCountWatched ? watched : 0) >= (rules.ticketsNeedFoughtShare ?? 0);
  const autoParts = [];
  const grant = (id, amounts, times) => {
    const base = (amounts.merit ?? 0) * times;
    const auto = wholeMerit(base * autoRate);
    autoParts.push(auto);
    return { id, merit: wholeMerit(base * attendedRate) + auto, tickets: ticketsEarned ? (amounts[TICKET] ?? 0) * times : 0, stubs: ticketsEarned ? (amounts[STUB] ?? 0) * times : 0, times };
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
  const reelWeight = (reel) => watchedSourceWeight(e, reel.source, 1, Math.min(1, unit(reel.pace)), 1) ?? 1;
  const reelShares = reels.reduce((sum, reel) => sum + reel.share, 0);
  const watchedWeight = reelShares > 0 ? reels.reduce((sum, reel) => sum + reel.share * reelWeight(reel), 0) / reelShares : 1;
  countLines(lines, paidBefore, autoParts, { hand: fought, watched: watched * tableShare("auto-battle"), unwatched: 0, watchedWeight }, timesheetSource);
  if (charged.line) lines.push(charged.line);
  const totals = tally(lines);
  const { merit, tickets, stubs } = totals;
  const before = unlockedRoster(state);
  const settled = settle(bookReceipt(state, {
    ...state,
    ...creditMerit(state, totals),
    wallet: addWallet(addWallet(state.wallet, TICKET, tickets), STUB, stubs),
    receipts: [...state.receipts, { matchId, mode: "field-test", result: passed ? "win" : "loss", merit, counted: totals.counted, tickets, stubs, at, runId, ...(charged.line ? { source: charged.line.source } : {}) }].slice(-100),
    ...charged.fields,
  }, matchId, at));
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
 * day. Only Merit: no Booster Tickets, Ticket Stubs, card stamps, streak or match record. `perReport` spreads what was
 * paid over the reports in proportion to what each earned (largest remainder), for the "While you were out" sheet.
 */
export function applySparringSheet(e, state, { sheetId, reports, difficulty = "certified", day = null, at = null }) {
  const { chargeLines, countLines, earn, levelOf, noGrant, settle, tableShare, unlockEverything, unlockedRoster } = e;
  const receiptId = `away:${sheetId}`;
  const none = (reason) => ({ ...noGrant(state, reason), perReport: reports.map(() => 0) });
  if (unlockEverything) return none("unlock-everything");
  if (!reports.length) return none("too-short");
  if (alreadyPaid(state, receiptId)) return none("already-paid");
  const rate = (earn.difficultyMeritMultipliers[difficulty] ?? 1) * tableShare("sparring");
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
    ...creditMerit(state, totals),
    receipts: [...state.receipts, { matchId: receiptId, mode: "sparring", result: `${wins}-${reports.length - wins}`, merit, counted: totals.counted, tickets: 0, stubs: 0, at, ...(charged.line ? { source: "offline" } : {}) }].slice(-100),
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

/** The functions here that read the economy context, for createEconomy to bind. */
export const payrollOps = { tableRule, tableEntry, tableShare, timesheet, chargeLines, modeRule, qualifyingBonuses, autoPlayShare, autoMeritShare, controlShares, clearanceWeight, watchedWeightAt, watchedTurnsWeight, countLines, paidTimeOff, applyPaidTimeOffHours, paidTimeOffLine, unattendedSource, replayShare, storyActScale, storyBoutShare, chapterReplayShare, applyMatchResult, applyFieldTestRun, applySparringSheet };
