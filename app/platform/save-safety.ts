// Keeping a save safe on this device (docs/qa/save-portability-2026-12-22.md): asking the browser to keep the site's
// storage (navigator.storage.persist), when this device last made a backup (a save file or a transfer code), and
// whether to show a small "Back up" badge on the Field Agent card's Saves button. The badge is for a player with no
// cloud copy (signed out, or a build without sign-in) who has played on 7 or more days since their last backup; a tap
// on Saves quiets it for 7 days. Device bookkeeping only: never exported or synced. Framework-free.
import { saveKey } from "./save-manifest.ts";
import { defineRecord } from "./save-record.ts";
import { localDay } from "../today/local-day.ts";

/** What asking the browser to keep storage gave: kept, refused, or no such request in this browser. */
export type PersistResult = "granted" | "denied" | "unsupported";
/**
 * `playDays`: the local days of play seen since the last backup, at most REMIND_AFTER_PLAY_DAYS of them. Kept here
 * because the career keeps only its latest 100 receipts: a busy week would push its first days out of that window.
 */
type SaveSafety = { lastBackupAt: string | null; persist: PersistResult | null; quietUntilDay: number | null; playDays: string[] };

const EMPTY: SaveSafety = { lastBackupAt: null, persist: null, quietUntilDay: null, playDays: [] };
const isResult = (value: unknown): value is PersistResult => value === "granted" || value === "denied" || value === "unsupported";

const safetyRecord = defineRecord<SaveSafety>({ label: "Save safety record",
  key: saveKey("paper-fu-save-safety-v1"),
  version: 1,
  parse: (value) => {
    const saved = value as Partial<SaveSafety> | null;
    return {
      lastBackupAt: typeof saved?.lastBackupAt === "string" ? saved.lastBackupAt : null,
      persist: isResult(saved?.persist) ? saved.persist : null,
      quietUntilDay: Number.isSafeInteger(saved?.quietUntilDay) ? saved!.quietUntilDay! : null,
      playDays: Array.isArray(saved?.playDays) ? saved.playDays.filter((day): day is string => typeof day === "string").slice(-REMIND_AFTER_PLAY_DAYS) : [],
    };
  },
  empty: () => ({ ...EMPTY }),
});

/** Days of play since the last backup before the Saves badge shows, and the days a tap on Saves quiets it. */
export const REMIND_AFTER_PLAY_DAYS = 7;
export const QUIET_DAYS = 7;

export const saveSafety = (): SaveSafety => safetyRecord.read();

/** A save file was downloaded or shared, or a transfer code made (its QR and link come with it). */
export function markBackedUp(now = new Date()) {
  safetyRecord.update((current) => ({ ...current, lastBackupAt: now.toISOString(), playDays: [] }));
}

/** The line under "Your saves": when this device last made a backup. */
export function lastBackupWords(lastBackupAt: string | null, locale?: string) {
  if (!lastBackupAt) return "Not backed up yet";
  const date = new Date(lastBackupAt);
  return Number.isNaN(date.getTime()) ? "Not backed up yet" : `Last backed up: ${date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`;
}

/**
 * The distinct days with a filed result (the career's receipts) after the last backup, each on the player's own local
 * calendar (the Daily's day, app/today/local-day.ts), so a late evening is never split across two days.
 */
export function playDaysSince(receipts: readonly { at?: string | null }[], lastBackupAt: string | null) {
  return localPlayDays(receipts, lastBackupAt).size;
}

function localPlayDays(receipts: readonly { at?: string | null }[], lastBackupAt: string | null) {
  const after = receipts.map((receipt) => receipt.at ?? "").filter((at) => at && (!lastBackupAt || at > lastBackupAt));
  return new Set(after.map((at) => new Date(at)).filter((date) => !Number.isNaN(date.getTime())).map((date) => localDay(date)));
}

/** The days of play since the last backup: those kept in the record, and those the receipts still show. */
const knownPlayDays = (receipts: readonly { at?: string | null }[], safety: SaveSafety) => new Set([...safety.playDays, ...localPlayDays(receipts, safety.lastBackupAt)]);

/**
 * Keep the days of play the career's receipts show since the last backup (the latest REMIND_AFTER_PLAY_DAYS), so the
 * count outlives the receipts' 100-entry window. Run whenever the Field Agent card sees the career. Writes only on a change.
 */
export function notePlayDays(receipts: readonly { at?: string | null }[]) {
  const safety = saveSafety();
  const days = [...knownPlayDays(receipts, safety)].sort().slice(-REMIND_AFTER_PLAY_DAYS);
  if (days.join() !== safety.playDays.join()) safetyRecord.write({ ...safety, playDays: days });
}

/**
 * Whether the Saves button wears its "Back up" badge: no cloud copy (`cloudCopy` false: signed out, or no sign-in in
 * this build), REMIND_AFTER_PLAY_DAYS days of play since the last backup, and not quieted by a tap this week.
 */
export function backupDue({ cloudCopy, receipts, today, safety = saveSafety() }: { cloudCopy: boolean; receipts: readonly { at?: string | null }[]; today: number; safety?: SaveSafety }) {
  if (cloudCopy || (safety.quietUntilDay !== null && today < safety.quietUntilDay)) return false;
  return knownPlayDays(receipts, safety).size >= REMIND_AFTER_PLAY_DAYS;
}

/** The player opened Saves from the badge's button: no badge again for QUIET_DAYS days. */
export function quietBackupBadge(today: number) {
  safetyRecord.update((current) => ({ ...current, quietUntilDay: today + QUIET_DAYS }));
}

type StorageManagerLike = { persisted?: () => Promise<boolean>; persist?: () => Promise<boolean> };

/**
 * Ask the browser once to keep this site's storage (so it is not cleared under storage pressure or after days away),
 * and record the answer. Never asks again once answered; never throws or blocks. `storage`: navigator.storage.
 */
export async function askToKeepStorage(storage: StorageManagerLike | undefined = globalThis.navigator?.storage): Promise<PersistResult> {
  const known = saveSafety().persist;
  if (known) return known;
  let result: PersistResult = "unsupported";
  try {
    if (typeof storage?.persist === "function") result = (await storage.persisted?.()) || (await storage.persist()) ? "granted" : "denied";
  } catch { result = "denied"; /* a browser that throws on the request: treated as a refusal, never asked again */ }
  safetyRecord.update((current) => ({ ...current, persist: result }));
  return result;
}
