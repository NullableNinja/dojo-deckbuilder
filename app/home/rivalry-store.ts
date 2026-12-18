// Your Department Rivalry record on this device (app/home/rivalry.ts): this season's side, your capped K.O.s by day and
// the stamps of seasons won. One record, `paper-fu-rivalry-v1`; a new season settles the old one's stamp and starts fresh.
// The match filing (app/result/match-filing.ts) hands every finished match's log here, once per result id.
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { utcDay } from "../today/daily-bout.ts";
import { fileKnockouts, parseRivalry, pickSide, rivalryFor, seasonOfDay, type RivalryEntry } from "./rivalry.ts";

export const RIVALRY_RECORD = defineRecord<RivalryEntry | null>({ label: "Department Rivalry record",
  key: saveKey("paper-fu-rivalry-v1"),
  version: 1,
  parse: parseRivalry,
  empty: () => null,
});

/** This season's record (settling a finished season's stamp first). */
export const readRivalry = (day = utcDay()) => rivalryFor(RIVALRY_RECORD.read(), seasonOfDay(day));

/** Pick your department for this season. */
export function chooseSide(side: string, day = utcDay()): RivalryEntry {
  const next = pickSide(readRivalry(day), side);
  RIVALRY_RECORD.write(next);
  return next;
}

/** File a finished match's K.O.s for your side (capped per day; once per result id; a match Auto played at its weight). */
export function fileRivalryKnockouts(match: { events: readonly object[]; seat: number; resultId: string; auto?: boolean }, day = utcDay()) {
  const before = readRivalry(day);
  const next = fileKnockouts(before, { ...match, day });
  if (next !== before) RIVALRY_RECORD.write(next);
}

/** The ID-card stamps of seasons your side won (cosmetic only). */
export const rivalryStamps = () => readRivalry().stamps;
