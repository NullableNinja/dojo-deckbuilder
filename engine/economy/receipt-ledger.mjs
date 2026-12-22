/**
 * Receipt sources in the wallet ledger (RS-1, bug hunt Dec 2026): each receipt's wallet items book to a source named by
 * a hash of the receipt alone, so two devices that file it, on any day by their own clocks, book the same entry and a
 * merge counts it once. The entry keeps the day it was filed (the earlier one after a merge). The newest
 * RECEIPT_SOURCE_CAP stay live; older days fold into one archive that remembers the last day it holds (`through`), the way
 * wallet ledger v5's evicted base does. A live receipt on or before `through` is dropped (the archive that reaches that
 * day holds what it saw of it), so a long unsynced gap can under-count. The one way left to count a receipt twice is a
 * receipt filed on two copies on days straddling the archive's edge (a clock a day apart, 1,024 filings back) when they
 * did not sync in between: bounded, and recorded as BH-RS-4. Pure ledger functions; engine/economy/wallet.mjs books
 * through them.
 */
import { hashText } from "../run/seeds.mjs";

const RECEIPT_PREFIX = "receipt:";
export const RECEIPT_ARCHIVE = "receipt-archive";
/** How many receipt sources a ledger keeps as their own before the oldest days fold into the archive. */
export const RECEIPT_SOURCE_CAP = 1024;
/** An archive whose day is missing (an older build dropped it) covers no day: nothing live is dropped against it. */
const NO_DAY = -1;

const DAY_MS = 86_400_000;
/** The day number a filing's time falls on (UTC); a filing with no readable time counts as day 0, the oldest. */
export const filingDay = (at) => { const time = Date.parse(at ?? ""); return Number.isFinite(time) ? Math.floor(time / DAY_MS) : 0; };

const hashHalf = (text) => hashText(text).toString(36).padStart(7, "0");
/**
 * The source a receipt's own wallet items book to: two FNV-1a hashes of the receipt id (about 64 bits), never the id
 * itself, so a source stays under 100 bytes however long the id. Two receipts sharing a name merge to the larger of the
 * two: a loss, never a mint, and at 64 bits not a practical one.
 */
export const receiptSource = (receiptId) => `${RECEIPT_PREFIX}${hashHalf(receiptId)}${hashHalf(`receipt#${receiptId}`)}`;

export const isReceipt = (source) => source.startsWith(RECEIPT_PREFIX);
const dayOf = (entry) => (Number.isFinite(entry?.day) ? entry.day : 0);
const throughOf = (archive) => (Number.isFinite(archive?.through) ? archive.through : NO_DAY);
const earlier = (left, right) => (Number.isFinite(left) ? (Number.isFinite(right) ? Math.min(left, right) : left) : right);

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
  const [leftDay, rightDay] = [throughOf(left), throughOf(right)];
  if (leftDay !== rightDay) return leftDay > rightDay ? left : right;
  return { earned: maxCounts(left.earned, right.earned), spent: maxCounts(left.spent, right.spent), through: leftDay };
}

/** After a merge, each receipt source keeps the earlier of the days its copies were filed on. */
export function withReceiptDays(merged, left, right) {
  const next = { ...merged };
  for (const source of Object.keys(merged)) {
    if (!isReceipt(source)) continue;
    const day = earlier(left[source]?.day, right[source]?.day);
    if (Number.isFinite(day)) next[source] = { ...merged[source], day };
  }
  return next;
}

/** Move the given receipt sources into the archive, which then reaches `through`. */
function foldInto(ledger, sources, through) {
  const kept = { ...ledger };
  const start = ledger[RECEIPT_ARCHIVE];
  let earned = start?.earned ?? {};
  let spent = start?.spent ?? {};
  for (const source of sources) {
    earned = addCounts(earned, ledger[source].earned);
    spent = addCounts(spent, ledger[source].spent);
    delete kept[source];
  }
  return { ...kept, [RECEIPT_ARCHIVE]: { earned, spent, through: Math.max(throughOf(start), through) } };
}

/**
 * A ledger at rest: live receipts on or before the archive's day are dropped, and when more than RECEIPT_SOURCE_CAP
 * stay live the oldest days fold into the archive. Returns the same ledger when nothing changes.
 */
export function settleReceipts(ledger) {
  const through = ledger[RECEIPT_ARCHIVE] ? throughOf(ledger[RECEIPT_ARCHIVE]) : NO_DAY;
  const live = [];
  const covered = [];
  for (const [source, entry] of Object.entries(ledger)) {
    if (!isReceipt(source)) continue;
    const day = dayOf(entry);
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
  return { source: archive && day <= throughOf(archive) ? RECEIPT_ARCHIVE : receiptSource(receiptId), day };
}

/** A receipt source keeps the earliest day it was filed on (an archive keeps its own day). */
export function stampReceiptDay(ledger, source, day) {
  if (!isReceipt(source) || !ledger[source]) return ledger;
  return { ...ledger, [source]: { ...ledger[source], day: earlier(ledger[source].day, day) } };
}
