/**
 * Receipt sources in the wallet ledger (RS-1, bug hunt Dec 2026): each receipt's wallet items book to a source named by
 * the receipt, so two devices that file it merge it once. The newest RECEIPT_SOURCE_CAP stay as their own sources; older
 * ones fold into one archive that remembers the last day it holds (`through`), the way wallet ledger v5's evicted base
 * does. A receipt is then counted once at most: live after `through`, or inside the archive. A merge keeps the archive
 * that reaches later and drops live receipts on or before it, so a long unsynced gap can under-count, never mint.
 * Pure ledger functions; engine/economy/wallet.mjs books through them.
 */
import { hashText } from "../run/seeds.mjs";

const RECEIPT_PREFIX = "receipt:";
export const RECEIPT_ARCHIVE = "receipt-archive";
/** How many receipt sources a ledger keeps as their own before the oldest fold into the archive. */
export const RECEIPT_SOURCE_CAP = 1024;

const DAY_MS = 86_400_000;
/** The day number a filing's time falls on (UTC); a filing with no readable time counts as day 0, the oldest. */
export const filingDay = (at) => { const time = Date.parse(at ?? ""); return Number.isFinite(time) ? Math.floor(time / DAY_MS) : 0; };

const hashHalf = (text) => hashText(text).toString(36).padStart(7, "0");
/**
 * The source a receipt's own wallet items book to: its filing day, then two FNV-1a hashes of the receipt id (about 64
 * bits). Never the id itself, so a source stays under 100 bytes however long the id. Two receipts sharing a name merge
 * to the larger of the two: a loss, never a mint, and at 64 bits not a practical one.
 */
export const receiptSource = (receiptId, day) => `${RECEIPT_PREFIX}${day.toString(36)}:${hashHalf(receiptId)}${hashHalf(`receipt#${receiptId}`)}`;

const isReceipt = (source) => source.startsWith(RECEIPT_PREFIX);
const dayOf = (source) => parseInt(source.slice(RECEIPT_PREFIX.length).split(":")[0], 36);

function addCounts(into, more = {}) {
  const sum = { ...into };
  for (const [currency, amount] of Object.entries(more)) sum[currency] = (sum[currency] ?? 0) + amount;
  return sum;
}

function maxCounts(left = {}, right = {}) {
  const most = { ...left };
  for (const [currency, amount] of Object.entries(right)) most[currency] = Math.max(most[currency] ?? 0, amount);
  return most;
}

/** The archive a merge keeps: the one that reaches the later day; on the same day, the larger total of each currency. */
export function mergeArchives(left, right) {
  if (!left || !right) return left ?? right;
  if (left.through !== right.through) return left.through > right.through ? left : right;
  return { earned: maxCounts(left.earned, right.earned), spent: maxCounts(left.spent, right.spent), through: left.through };
}

/** Move the given receipt sources into the archive, which then reaches `through`. */
function foldInto(ledger, sources, through) {
  const kept = { ...ledger };
  let archive = ledger[RECEIPT_ARCHIVE] ?? { earned: {}, spent: {}, through };
  for (const source of sources) {
    archive = { earned: addCounts(archive.earned, ledger[source].earned), spent: addCounts(archive.spent, ledger[source].spent), through: Math.max(archive.through, through) };
    delete kept[source];
  }
  return { ...kept, [RECEIPT_ARCHIVE]: { ...archive, through: Math.max(archive.through, through) } };
}

/**
 * A ledger at rest: live receipts on or before the archive's day are dropped (the archive that reaches that day holds
 * what it saw of them), and when more than RECEIPT_SOURCE_CAP stay live the oldest days fold into the archive.
 */
export function settleReceipts(ledger) {
  const through = ledger[RECEIPT_ARCHIVE]?.through ?? -1;
  const live = [];
  const covered = [];
  for (const source of Object.keys(ledger)) {
    if (!isReceipt(source)) continue;
    const day = dayOf(source);
    (day <= through ? covered : live).push({ source, day });
  }
  let next = ledger;
  if (covered.length) { next = { ...ledger }; for (const { source } of covered) delete next[source]; }
  if (live.length <= RECEIPT_SOURCE_CAP) return next;
  live.sort((left, right) => left.day - right.day || (left.source < right.source ? -1 : 1));
  const foldThrough = live[live.length - RECEIPT_SOURCE_CAP - 1].day;
  return foldInto(next, live.filter(({ day }) => day <= foldThrough).map(({ source }) => source), foldThrough);
}

/**
 * Where a new receipt books: its own source, or straight into the archive when its day is already archived (a filing
 * dated on or before the archive's day would otherwise be dropped).
 */
export function receiptTarget(ledger, receiptId, at) {
  const day = filingDay(at);
  const archive = ledger?.[RECEIPT_ARCHIVE];
  return archive && day <= archive.through ? RECEIPT_ARCHIVE : receiptSource(receiptId, day);
}
