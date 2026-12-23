/**
 * The wallet (docs/packs-and-progression-plan.md): currencies, the wallet ledger every copy of a career merges by, and
 * the one-off grants (event rewards, the Quarterly Review, Job Board fees and punch cards). Part of createEconomy
 * (collection.mjs): a function that takes `e` reads the economy context the facade built; the rest are pure.
 */
import { EVENT_CARD } from "./earn-rules.mjs";
import { weeklyMilestones } from "./weekly-milestones.mjs";
import { RECEIPT_ARCHIVE, mergeArchives, receiptTarget, settleReceipts, stampReceiptDay, withReceiptDays } from "./receipt-ledger.mjs";

export const TICKET = "booster-ticket";
export const STUB = "ticket-stub";
/** The Foil Sheet wallet kind (the platform team's foil economy; app/collection/foil-sheet-adapter.ts reads it). */
export const FOIL_SHEET = "foil-sheet";
/** Series rewards paid into the wallet once, when the series completes; the other kinds are derived from completion. */
export const WALLET_REWARDS = new Set([TICKET, STUB, FOIL_SHEET]);
/** The wallet ledger source of the starter grant: the same for every career, so it is never counted twice. */
export const STARTER_SOURCE = "starter";
const LEGACY_PREFIX = "legacy:";

export const sortedUnique = (values) => [...new Set(values)].sort();
export const wholeMerit = (value) => Math.round(value);
/** How much of each line was earned without the player watching, by a match's control shares. */
export function unwatchedParts(lines, shares) {
  return lines.map((line) => Math.min(line.merit, wholeMerit(line.merit * shares.unwatched)));
}
// ---- Rewards ------------------------------------------------------------------------------
export function addWallet(wallet, currency, amount) {
  return { ...wallet, [currency]: Math.max(0, (wallet[currency] ?? 0) + amount) };
}

// ---- The wallet ledger --------------------------------------------------------------------
// The wallet is a balance derived from a ledger: per source, the totals of each currency earned and spent
// (`{ [source]: { earned: { currency: n }, spent: { currency: n } } }`). A source is a device (the career store stamps
// `ledgerSource`, which never travels in a record), the starter grant every new career shares, or a career saved
// before the ledger. Totals only grow, so copies merge by the larger total of each source and currency (a PN
// counter): a spend is never undone, the same copy merged twice adds nothing, and two devices' earnings add up.
/** The source a career's own wallet changes are booked to: its device, or (engine callers with none) its profile. */
export function sourceOf(state) {
  return state.ledgerSource ?? `profile:${state.profileId}`;
}

/**
 * The one source every Ticket Stub exchange books to. Each exchange is the same lot (the rate's stubs for one
 * ticket), so a copy's total here is its exchange count times that lot, and a merge (the larger total of each currency)
 * keeps the copy that exchanged more: what both copies exchanged, counted once. One source, so it never grows.
 */
export const STUB_EXCHANGE_SOURCE = "stub-exchange";

/**
 * `after` is `before` with one receipt's wallet items added. Anything `before` had not booked stays its device's; the
 * receipt's items go to the receipt's own source (engine/economy/receipt-ledger.mjs), so two devices that file the same
 * receipt book the same entry and a merge counts it once. The oldest receipt sources fold into the archive at the cap.
 */
export function bookReceipt(before, after, receiptId, at = null) {
  const opened = bookWallet(before);
  const target = receiptTarget(opened.ledger, receiptId, at);
  const booked = bookWallet({ ...after, ledger: opened.ledger }, target.source);
  const dated = stampReceiptDay(booked.ledger, target.source, target.day);
  const settled = settleReceipts(dated);
  return settled === booked.ledger ? booked : { ...booked, ledger: settled === dated ? dated : sortedObject(settled) };
}

/**
 * The source one milestone's rewards are booked to (a level, a quarter of a level, a series, a bonus after the last
 * level): one per milestone, not per device. Every copy of a career that claims a milestone books the same rewards
 * under the same source, so a merge (the larger total of each source) counts each claimed milestone once, the way
 * the merged career's claimed lists union. Level 1's reward is the starter grant, which keeps its shared source.
 */
export function milestoneSource(key) {
  return key === "level:1" ? STARTER_SOURCE : `milestone:${key}`;
}

export function sortedObject(object) {
  return Object.fromEntries(Object.entries(object).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)));
}

/** `object` (already in key order) with `key` set: in place when it is there, else put in its sorted place (no re-sort). */
function withSortedKey(object, key, value) {
  if (key in object) return { ...object, [key]: value };
  const entries = Object.entries(object);
  let low = 0;
  let high = entries.length;
  while (low < high) { const middle = (low + high) >> 1; if (entries[middle][0] < key) low = middle + 1; else high = middle; }
  entries.splice(low, 0, [key, value]);
  return Object.fromEntries(entries);
}

export function currenciesOf(...wallets) {
  return [...new Set(wallets.flatMap((wallet) => Object.keys(wallet ?? {})))];
}

/**
 * The sources a balance counts. A career saved before the ledger already holds its starter grant inside its
 * `legacy:` baseline, so once any such baseline is in the ledger the shared starter grant is not counted again: a
 * fresh device signing in to an old career adds nothing, and two old careers still add up in full.
 */
export function countedEntries(ledger) {
  const hasLegacy = Object.keys(ledger).some((source) => source.startsWith(LEGACY_PREFIX));
    return Object.entries(ledger).filter(([source]) => !(hasLegacy && source === STARTER_SOURCE)).map(([, entry]) => entry);
}

/** Each currency's balance: everything earned less everything spent, over every counted source. */
export function ledgerBalance(ledger) {
  const balance = {};
  for (const { earned = {}, spent = {} } of countedEntries(ledger)) {
    for (const [currency, amount] of Object.entries(earned)) balance[currency] = (balance[currency] ?? 0) + amount;
    for (const [currency, amount] of Object.entries(spent)) balance[currency] = (balance[currency] ?? 0) - amount;
  }
  return balance;
}

/** A `wallet` difference as one source's earned and spent totals. */
export function asEntry(difference) {
  const entry = { earned: {}, spent: {} };
  for (const [currency, amount] of Object.entries(difference)) if (amount) entry[amount > 0 ? "earned" : "spent"][currency] = Math.abs(amount);
  return entry;
}

/**
 * A career saved before the ledger: what it holds today is its baseline, earned under `legacy:<profileId>` with
 * nothing spent, so nothing is clawed back. Two copies of the same old career merge to the same balance (never twice
 * it), and two different old careers add up as they always did.
 */
export function openLedger(state) {
  if (state.ledger) return state;
  return { ...state, ledger: { [`${LEGACY_PREFIX}${state.profileId}`]: asEntry(state.wallet ?? {}) } };
}

/**
 * Book the wallet's change since the ledger last saw it to `source` (earned when it grew, spent when it shrank). A
 * ledger below zero (two devices spent the same tickets before they met) shows an empty wallet and keeps the debt:
 * what is earned next pays it off first, so a merge never forgives a spend by minting it back.
 */
export function bookWallet(state, source = sourceOf(state)) {
  const opened = openLedger(state);
  const held = walletOfLedger(opened.ledger);
  const change = asEntry(Object.fromEntries(currenciesOf(opened.wallet, held).map((currency) => [currency, (opened.wallet[currency] ?? 0) - (held[currency] ?? 0)])));
  if (!Object.keys(change.earned).length && !Object.keys(change.spent).length) return opened;
  const entry = opened.ledger[source] ?? { earned: {}, spent: {} };
  const add = (totals, more) => sortedObject(Object.fromEntries(currenciesOf(totals, more).map((currency) => [currency, (totals[currency] ?? 0) + (more[currency] ?? 0)])));
  const booked = { ...entry, earned: add(entry.earned, change.earned), spent: add(entry.spent, change.spent) };
  // The ledger stays in key order: a new source is put in its place, never by re-sorting the whole ledger.
  const ledger = withSortedKey(opened.ledger, source, booked);
  return { ...opened, ledger, wallet: walletOfLedger(ledger, opened.wallet) };
}

/**
 * Two ledgers: the larger total of each source and currency. The receipt archive is the one exception: the archive that
 * reaches the later day wins, and live receipts it covers are dropped (engine/economy/receipt-ledger.mjs).
 */
export function mergeLedgers(left, right) {
  const sources = currenciesOf(left, right).filter((source) => source !== RECEIPT_ARCHIVE).sort();
  const merged = Object.fromEntries(sources.map((source) => [source, {
    earned: sortedObject(mergeCounts(left[source]?.earned, right[source]?.earned)),
    spent: sortedObject(mergeCounts(left[source]?.spent, right[source]?.spent)),
  }]));
  const archive = mergeArchives(left[RECEIPT_ARCHIVE], right[RECEIPT_ARCHIVE]);
  const dated = withReceiptDays(merged, left, right);
  return sortedObject(settleReceipts(archive ? { ...dated, [RECEIPT_ARCHIVE]: archive } : dated));
}

/** The wallet a ledger holds, with every currency either side named (never below zero). */
export function walletOfLedger(ledger, ...wallets) {
  const balance = ledgerBalance(ledger);
  return Object.fromEntries(currenciesOf(...wallets, balance).map((currency) => [currency, Math.max(0, balance[currency] ?? 0)]));
}

/**
 * Every Merit a career has been paid: what counted toward its level plus Spare Merit, less `trackCredit`, the level
 * progress a move to a costlier track granted without paying it (engine/economy/migrations.mjs). Petty Cash reads this.
 */
export function lifetimeMerit(state) {
  return (state ? state.merit + (Number(state.meritOnly) || 0) - (Number(state.trackCredit) || 0) : 0);
}

/** A payroll's totals: Merit paid, the part of it counted toward the level, Spare Merit, tickets and stubs. */
export function tally(lines) {
  const sum = (key) => lines.reduce((total, line) => total + (line[key] ?? 0), 0);
  const merit = sum("merit");
  const counted = lines.reduce((total, line) => total + (line.counted ?? line.merit ?? 0), 0);
  return { merit, counted, meritOnly: merit - counted, tickets: sum("tickets"), stubs: sum("stubs") };
}

/**
 * The one place a career is credited Merit (every payroll, and Booster Tickets that turn into Merit once the collection
 * is complete). `counted` moves the Clearance Level; `meritOnly`, when given, is kept as Spare Merit (lifetime Merit,
 * Petty Cash). Returns the career fields to write.
 */
export function creditMerit(state, { counted, meritOnly }) {
  return { merit: state.merit + counted, ...(meritOnly === undefined ? {} : { meritOnly: (Number(state.meritOnly) || 0) + meritOnly }) };
}

// Receipts are a display list of the last 100 payouts. Grants whose id can come round again (a week's milestones,
// Orientation, a day's contract, a punch card, an event) are also kept in `claimedGrants`, which is never trimmed.
export function alreadyPaid(state, id) {
  return (state.claimedGrants ?? []).includes(id) || state.receipts.some((entry) => entry.matchId === id);
}

export function withGrants(state, ids) {
  return sortedUnique([...(state.claimedGrants ?? []), ...ids]);
}

/** How many of a week's milestones are already paid: its distinct `weekly:<week>:*` grants and receipts. */
export function weeklyMilestonesPaid(state, week) {
  const prefix = `weekly:${week}:`;
  const ids = [...(state.claimedGrants ?? []), ...(state.receipts ?? []).map((entry) => entry.matchId)];
  return new Set(ids.filter((id) => typeof id === "string" && id.startsWith(prefix))).size;
}

/**
 * The Quarterly Review (packs.json earnRules.weeklyBoss): every milestone this week's best damage reaches pays once.
 * Each milestone is its own receipt, `weekly:<week>:<damage>`, so a second attempt pays only milestones it newly
 * reaches. A week counts its milestones by rank: the i-th (from the lowest) pays only while fewer than i+1 of the
 * week's milestones are paid. So a week whose milestones change between attempts (the Boss rules switch to another
 * revision's table mid-week) never pays the same rank twice.
 */
export function applyWeeklyBoss(e, state, { week, damage, bossRevision = null, at = null }) {
  const { earn, levelOf, settle, unlockEverything, unlockedRoster } = e;
  const level = levelOf(state);
  const none = (reason) => ({ state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: level, levelAfter: level, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } });
  if (unlockEverything) return none("unlock-everything");
  const milestones = weeklyMilestones(earn, bossRevision);
  const receiptId = (milestone) => `weekly:${week}:${milestone.damage}`;
  const paid = weeklyMilestonesPaid(state, week);
  const reached = milestones.filter((milestone, rank) => Number(damage) >= milestone.damage && rank >= paid && !alreadyPaid(state, receiptId(milestone)));
  if (!reached.length) return none("already-paid");
  const lines = reached.map((milestone) => ({ id: "weekly-milestone", merit: milestone.merit ?? 0, tickets: milestone[TICKET] ?? 0, stubs: milestone[STUB] ?? 0, times: milestone.damage }));
  const totals = tally(lines);
  const { merit, tickets, stubs } = totals;
  const before = unlockedRoster(state);
  // Each milestone is its own receipt, so each books its own items: a second device reaching fewer milestones still
  // merges each one once.
  const booked = reached.reduce((next, milestone, index) => bookReceipt(next, { ...next, wallet: addWallet(addWallet(next.wallet, TICKET, lines[index].tickets), STUB, lines[index].stubs) }, receiptId(milestone), at), state);
  const settled = settle({
    ...booked,
    ...creditMerit(state, totals),
    receipts: [...state.receipts, ...reached.map((milestone, index) => ({ matchId: receiptId(milestone), mode: "weekly-boss", result: "win", merit: lines[index].merit, counted: lines[index].merit, tickets: lines[index].tickets, stubs: lines[index].stubs, at }))].slice(-100),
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
export function noGrant(e, state, reason) {
  const { levelOf } = e;
  const level = levelOf(state);
  return { state, payroll: { eligible: false, reason, lines: [], merit: 0, counted: 0, meritOnly: 0, tickets: 0, stubs: 0, levelBefore: level, levelAfter: level, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } } };
}

export function grantOnce(e, state, { receiptId, mode, line, at = null, bookedFrom = state, runId }) {
  const { levelOf, noGrant, settle, unlockEverything, unlockedRoster } = e;
  const level = levelOf(state);
  if (unlockEverything) return noGrant(state, "unlock-everything");
  if (alreadyPaid(state, receiptId)) return noGrant(state, "already-paid");
  const before = unlockedRoster(state);
  const totals = tally([line]);
  const settled = settle(bookReceipt(bookedFrom, {
    ...state,
    ...creditMerit(state, totals),
    wallet: addWallet(addWallet(state.wallet, TICKET, line.tickets), STUB, line.stubs),
    receipts: [...state.receipts, { matchId: receiptId, mode, result: "win", merit: line.merit, counted: totals.counted, tickets: line.tickets, stubs: line.stubs, at, ...(runId ? { runId } : {}) }].slice(-100),
    claimedGrants: withGrants(state, [receiptId]),
  }, receiptId, at));
  const after = unlockedRoster(settled.state);
  const fresh = (key) => [...after[key]].filter((id) => !before[key].has(id));
  return {
    state: settled.state,
    payroll: { eligible: true, reason: null, stamps: [], lines: [line], merit: line.merit, counted: totals.counted, meritOnly: totals.meritOnly, tickets: line.tickets, stubs: line.stubs, levelBefore: level, levelAfter: levelOf(settled.state), levels: settled.report.levels, stubsExchanged: settled.report.stubsExchanged, ticketsConverted: settled.report.ticketsConverted, meritFromTickets: settled.report.meritFromTickets, unlocked: { characters: fresh("characters"), bosses: fresh("bosses") } },
  };
}

export function grantLine(id, grant, extra = {}) {
  return { id, merit: grant.merit ?? 0, tickets: grant[TICKET] ?? 0, stubs: grant[STUB] ?? 0, ...extra };
}

/**
 * An event's rewards, paid once (Story Mode, the Ladder and other modes grant through their own data): `rewards` are
 * track-style rewards ({ kind: "foil-sheet", count }, a Booster Ticket, Merit as { kind: "merit", count }). Wallet
 * currencies are added; anything else is ignored here (the granting mode keeps its own record of it).
 */
export function grantRewards(e, state, { receiptId, mode, rewards, at = null, runId }) {
  const { grantOnce, noGrant, packs, payRewards, unlockEverything } = e;
  if (unlockEverything) return noGrant(state, "unlock-everything");
  if (alreadyPaid(state, receiptId)) return noGrant(state, "already-paid");
  const merit = rewards.filter((reward) => reward.kind === packs.levelTrack.currency).reduce((sum, reward) => sum + (reward.count ?? 0), 0);
  const carded = rewards.filter((reward) => reward.kind === EVENT_CARD).reduce((next, reward) => withEventCard(e, next, reward.catalogId), state);
  const paid = grantOnce({ ...carded, wallet: payRewards(state.wallet, rewards.filter((reward) => ![TICKET, STUB].includes(reward.kind))) }, { receiptId, mode, at, bookedFrom: carded, runId, line: { id: "event-grant", merit, tickets: rewards.filter((reward) => reward.kind === TICKET).reduce((sum, reward) => sum + (reward.count ?? 1), 0), stubs: rewards.filter((reward) => reward.kind === STUB).reduce((sum, reward) => sum + (reward.count ?? 1), 0) } });
  return paid;
}

/**
 * The card an event names ({ kind: EVENT_CARD, catalogId }, a collection key): filed into the collection when it is
 * not owned, else a foil of it when it is not foil yet, else nothing. A key that is not collectible files nothing.
 */
export function withEventCard(e, state, catalogId) {
  const { collectibleSet, ownedCards } = e;
  if (!collectibleSet.has(catalogId)) return state;
  if (!ownedCards(state).has(catalogId)) return { ...state, opened: [...state.opened, catalogId] };
  return (state.foils ?? []).includes(catalogId) ? state : { ...state, foils: [...(state.foils ?? []), catalogId] };
}

/**
 * Job Board (earnRules.jobBoard): a won contract's fee, once per day as `contract:<day>:<contractId>`, is a line of the
 * bout's pay: its `control` sets the Auto share, tickets and Clearance count (decision 268), and the part Auto finished
 * unwatched is charged to the Timesheet's "unwatched" room like every other line (lead review of PR #106). With
 * `jobBoard.feeFollowsAuto` false the fee ignores control and pays in full. `dispatched`: an old save's crew.
 */
export function applyJobBoard(e, state, { day, contractId, tier, control = null, dispatched = false, at = null }) {
  const { autoPlayShare, chargeLines, controlShares, countLines, earn, grantOnce, noGrant } = e;
  const fee = earn.jobBoard?.fees?.[tier];
  if (!fee) return noGrant(state, "no-fee");
  const receiptId = `contract:${day}:${contractId}`;
  // Checked before the charge, so a second filing never spends Timesheet room.
  if (alreadyPaid(state, receiptId)) return noGrant(state, "already-paid");
  const autoShare = autoPlayShare(earn.jobBoard.feeFollowsAuto ? control : null), shares = controlShares(autoShare), cut = (count) => (autoShare.ticketsPaid ? count ?? 0 : 0);
  const line = grantLine("contract-fee", { merit: wholeMerit((fee.merit ?? 0) * autoShare.rate), [TICKET]: cut(fee[TICKET]), [STUB]: cut(fee[STUB]) }, { tier, ...(dispatched ? { dispatched } : {}) });
  const parts = unwatchedParts([line], shares), before = [line.merit];
  const charged = chargeLines(state, [line], parts, { day, source: "unwatched" });
  countLines([line], before, parts, shares, "unwatched");
  const paid = grantOnce({ ...state, ...charged.fields }, { receiptId, mode: "job-board", line, at });
  return charged.line && paid.payroll.eligible ? { ...paid, payroll: { ...paid.payroll, lines: [...paid.payroll.lines, charged.line] } } : paid;
}

/** A filled Job Board punch card (packs.json earnRules.jobBoard.punchCard) pays once, as `punch-card:<number>`. */
export function applyPunchCard(e, state, { card, at = null }) {
  const { earn, grantOnce, noGrant } = e;
  const prize = earn.jobBoard?.punchCard;
  if (!prize) return noGrant(state, "no-prize");
  return grantOnce(state, { receiptId: `punch-card:${card}`, mode: "job-board", line: grantLine("punch-card", prize, { times: card }), at });
}

/** Two { key: count } records: the larger count of each key. */
export function mergeCounts(left = {}, right = {}) {
  const keys = new Set([...Object.keys(left ?? {}), ...Object.keys(right ?? {})]);
  return Object.fromEntries([...keys].map((key) => [key, Math.max(Number(left?.[key]) || 0, Number(right?.[key]) || 0)]));
}

/** The functions here that read the economy context, for createEconomy to bind. */
export const walletOps = { applyWeeklyBoss, noGrant, grantOnce, grantRewards, applyJobBoard, applyPunchCard };
