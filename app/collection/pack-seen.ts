// The pack a reveal left unfinished (P2-03). Opening a pack files it first (app/career/career.ts keeps it in
// packHistory), so a Back, a reload or a killed tab mid-reveal loses no card, only the moment. This module remembers,
// for one career (its profile id), the last pack whose reveal reached its summary, and finds a newer pack still waiting,
// so the Pack Counter can offer to reveal it again. Replaying files nothing: it rebuilds the same ceremony from the record.
// The record is the player's (it moves with the account slot) but stays on this device: a career it does not name has
// no record here, so its packs were opened, and maybe seen, elsewhere and are never offered until one opens here.
import type { CareerState, PackRecord } from "../career/career.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { asObject, defineRecord } from "../platform/save-record.ts";
import { packReveal, type PackReveal } from "./pack-reveal.ts";

/** A pack as the ceremony shows it: its reveal plan, series, cards, foils and serial. */
export type OpenedPack = PackReveal & { seriesId: string; keys: string[]; foils: string[]; serial: number };

/** The last pack this career saw revealed on this device (serial 0: none yet, every pack opened here waits). */
export type PackSeen = { profileId: string; serial: number };
function parseSeen(raw: unknown): PackSeen | null {
  const seen = asObject(raw);
  if (!seen || typeof seen.profileId !== "string" || !seen.profileId) return null;
  return Number.isInteger(seen.serial) && (seen.serial as number) >= 0 ? { profileId: seen.profileId, serial: seen.serial as number } : null;
}
export const packSeenRecord = defineRecord<PackSeen | null>({ label: "pack reveal record", key: saveKey("paper-fu-pack-seen-v1"), version: 1, parse: parseSeen, empty: () => null });
type SeenStore = Parameters<typeof packSeenRecord.read>[0] & Parameters<typeof packSeenRecord.write>[1];

/** The serial this career has seen up to; a record of another career (or none) cannot say, so every pack counts as seen. */
export const seenSerial = (seen: PackSeen | null, profileId: string) => seen?.profileId === profileId ? seen.serial : Infinity;

/** A pack opens on this device: a career with no record here starts one just below it, so its reveal waits if interrupted. */
export function noteOpening(profileId: string, serial: number, store?: SeenStore) {
  if (packSeenRecord.read(store)?.profileId === profileId) return;
  packSeenRecord.write({ profileId, serial: Math.max(0, serial - 1) }, store);
}

/** A pack's reveal reached its summary (or the player said Not now): seen never goes backward. */
export function noteSeen(profileId: string, serial: number, store?: SeenStore) {
  const seen = packSeenRecord.read(store);
  packSeenRecord.write({ profileId, serial: Math.max(seen?.profileId === profileId ? seen.serial : 0, serial) }, store);
}

/** The ceremony's input for a pack just opened (`claimedBefore`: the series claimed before it, for the completion beat). */
export function revealOfOpening(state: CareerState, seriesId: string, cards: string[], foils: string[], claimedBefore: string[]): OpenedPack {
  return { ...packReveal(state, seriesId, cards, foils, claimedBefore), seriesId, keys: cards, foils, serial: state.packSerial };
}

/** The same ceremony from the career's record. The claimed series are read now, so a completion is never shown twice. */
export function openedFromPack(state: CareerState, pack: PackRecord): OpenedPack {
  const foils = pack.foils ?? [];
  return { ...packReveal(state, pack.series, pack.cards, foils, state.claimedSeries ?? []), seriesId: pack.series, keys: pack.cards, foils, serial: pack.serial };
}

/** The newest booster pack, if its reveal was never seen and it was opened within `maxAgeHours`; otherwise null. */
export function unrevealedPack(history: readonly PackRecord[], seenSerial: number, now: number, maxAgeHours = 12): PackRecord | null {
  const newest = history.filter((pack) => !pack.kind).reduce<PackRecord | null>((best, pack) => !best || pack.serial > best.serial ? pack : best, null);
  if (!newest || newest.serial <= seenSerial || !newest.at) return null;
  const age = now - Date.parse(newest.at);
  return age >= 0 && age <= maxAgeHours * 3600_000 ? newest : null;
}
