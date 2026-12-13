// Paid ids: a compact, lasting record of every receipt id a career has been paid for, so "one reward per match id" holds
// long after the 100 display receipts have moved on (a fixed-seed match never pays twice).
//
// Each id is kept as a 32-bit FNV-1a hash, six base64url digits, in the order it was paid, in one string. The
// record is bounded (PAID_ID_CAP hashes, oldest dropped first: years of play), and a false match between two different
// ids is about two in a million per filing at the cap. Pure, framework-free and deterministic.

/** The most hashes a career keeps (48 KiB of text; the oldest is dropped first past it). */
export const PAID_ID_CAP = 8192;

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]*$/;
/** Base64url digits per hash: six hold 36 bits, enough for 32. */
const HASH_DIGITS = 6;

/** A receipt id's 32-bit FNV-1a hash. */
export function paidIdHash(id) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193) >>> 0;
  return hash >>> 0;
}

/** The hashes a stored record holds, oldest first (six base64url digits each); an unreadable record holds none. */
export function readPaidIds(text) {
  if (typeof text !== "string" || !BASE64URL_PATTERN.test(text) || text.length % HASH_DIGITS) return [];
  const hashes = [];
  for (let at = 0; at < text.length; at += HASH_DIGITS) {
    hashes.push([...text.slice(at, at + HASH_DIGITS)].reduce((value, digit) => value * 64 + BASE64URL.indexOf(digit), 0) >>> 0);
  }
  return hashes;
}

/** The record for `hashes`: unique, oldest first, at most PAID_ID_CAP (the newest kept). */
export function writePaidIds(hashes) {
  return [...new Set(hashes)].slice(-PAID_ID_CAP)
    .map((hash) => Array.from({ length: HASH_DIGITS }, (_, place) => BASE64URL[Math.floor(hash / 64 ** (HASH_DIGITS - 1 - place)) % 64]).join("")).join("");
}

/** Whether `id` was paid: in the record, or among the receipts still listed. */
export function idWasPaid(state, id) {
  return (state.receipts ?? []).some((entry) => entry.matchId === id) || readPaidIds(state.paidIds).includes(paidIdHash(id));
}

/** The record with `ids` added (and, on its first use, every receipt the career already lists). */
export function withPaidIds(state, ids) {
  const before = state.paidIds === undefined ? (state.receipts ?? []).map((entry) => paidIdHash(String(entry.matchId))) : readPaidIds(state.paidIds);
  return writePaidIds([...before, ...ids.map(paidIdHash)]);
}

/** Two copies' records merged: every hash either holds, the local copy's first. Absent from both, absent. */
export function mergePaidIds(local, imported) {
  if (local === undefined && imported === undefined) return undefined;
  return writePaidIds([...readPaidIds(local), ...readPaidIds(imported)]);
}
