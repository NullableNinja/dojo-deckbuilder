// Paid ids: a compact, lasting record of every receipt id a career has been paid for, so "one reward per match id" holds
// long after the 100 display receipts have moved on (a fixed-seed match never pays twice).
//
// Each id is kept as its 32-bit FNV-1a hash in base36, in the order it was paid, joined by dots. The record is bounded
// (PAID_ID_CAP hashes, oldest dropped first: years of play), and a false match between two different ids is about two
// in a million per filing at the cap. Pure, framework-free and deterministic.

/** The most hashes a career keeps (about 58 KiB of text; the oldest is dropped first past it). */
export const PAID_ID_CAP = 8192;
const RECORD = /^[0-9a-z]{1,7}(\.[0-9a-z]{1,7})*$/;

/** A receipt id's 32-bit FNV-1a hash. */
export function paidIdHash(id) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193) >>> 0;
  return hash >>> 0;
}

/** The hashes a stored record holds, oldest first; an unreadable record holds none. */
export function readPaidIds(text) {
  if (typeof text !== "string" || !RECORD.test(text)) return [];
  const hashes = text.split(".").map((digits) => Number.parseInt(digits, 36));
  return hashes.every((hash) => hash <= 0xffffffff) ? hashes : [];
}

/** The record for `hashes`: unique, oldest first, at most PAID_ID_CAP (the newest kept). */
export const writePaidIds = (hashes) => [...new Set(hashes)].slice(-PAID_ID_CAP).map((hash) => hash.toString(36)).join(".");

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
