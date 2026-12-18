// The pack a reveal left unfinished (P2-03). Opening a pack files it first (app/career/career.ts keeps it in
// packHistory), so a Back, a reload or a killed tab mid-reveal loses no card, only the moment. This module remembers
// the last pack whose reveal reached its summary (one serial on this device) and finds a newer pack still waiting, so
// the Pack Counter can offer to reveal it again. Replaying files nothing: it rebuilds the same ceremony from the record.
import type { CareerState, PackRecord } from "../career/career.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";
import { packReveal, type PackReveal } from "./pack-reveal.ts";

/** A pack as the ceremony shows it: its reveal plan, series, cards, foils and serial. */
export type OpenedPack = PackReveal & { seriesId: string; keys: string[]; foils: string[]; serial: number };

const asSerial = (value: unknown) => { const serial = Math.floor(Number(value)); return Number.isFinite(serial) && serial > 0 ? serial : 0; };
/** The serial of the last pack whose reveal reached its summary on this device. */
export const packSeenRecord = defineRecord<number>({ key: saveKey("paper-fu-pack-seen-v1"), version: 1, serialize: String, deserialize: Number, parse: asSerial, empty: () => 0 });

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
