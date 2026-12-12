// Job Board progress on this device: every contract completed (by day, with the fighters who did it and the client),
// and the tallies that pay off: the punch card, the contract ledger, client trust and each fighter's job record.
// Kept apart from the board so the Wardrobe and the Personnel Files can read it without loading the contracts.
// The reducer is pure; the store is localStorage (inside the game's prefix, so save files carry it).

import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
/** One completed contract. `dispatched`: done by a crew before Dispatch was retired (history only; never written now). */
type Completion = { day: string; contractId: string; client: string; fighters: string[]; dispatched?: boolean; at: string };
/** Version 3 (Job Board Phase 1): Dispatch retired, so the record holds completions only. */
export type JobProgress = { version: 3; completions: Completion[] };
/** A crew sent under version 2 whose win was never paid: settled once by app/today/job-settle.ts settleRetiredDispatches. */
export type UnpaidDispatch = { day: string; contractId: string; crew: string[] };
export type JobTally = { won: number; punches: number; cardsFilled: number; ledger: number };

/** Punches on a card, and jobs done for one client before they trust you with an annex. */
export const PUNCHES_PER_CARD = 10;
export const TRUST_JOBS = 3;

const KEY = saveKey("paper-fu-job-board-v1");
/** The version 2 record as it was, copied once before the version 3 migration rewrites it. */
export const JOB_BOARD_BACKUP_KEY = saveKey("paper-fu-job-board-v1-backup");
export const emptyJobProgress = (): JobProgress => ({ version: 3, completions: [] });

const isCompletion = (entry: unknown): entry is Completion => Boolean(entry && typeof (entry as Completion).day === "string" && typeof (entry as Completion).contractId === "string");

/**
 * Reads the progress, tolerating old or damaged data. Version 1 kept only contract IDs by day; versions 2 and 3 keep
 * completions. Version 2's `dispatches` are dropped here (their unpaid wins are read by unpaidDispatches).
 */
export function parseJobProgress(raw: unknown, clientOf: (contractId: string) => string = () => ""): JobProgress {
  if (!raw || typeof raw !== "object") return emptyJobProgress();
  const value = raw as { version?: unknown; completions?: unknown } & Record<string, unknown>;
  if ((value.version === 2 || value.version === 3) && Array.isArray(value.completions)) return { version: 3, completions: value.completions.filter(isCompletion) };
  const days = Object.entries(value).filter(([day, ids]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Array.isArray(ids));
  return { version: 3, completions: days.flatMap(([day, ids]) => (ids as string[]).map((contractId) => ({ day, contractId, client: clientOf(contractId), fighters: [], at: `${day}T00:00:00.000Z` }))) };
}

/**
 * A version 2 record's crews that won and were never collected, whether they are back yet or still out: a crew's
 * result was decided the moment it left. Collected crews were paid when their report was read; lost ones pay nothing.
 */
export function unpaidDispatches(raw: unknown): UnpaidDispatch[] {
  const value = raw as { version?: unknown; dispatches?: unknown } | null;
  if (!value || typeof value !== "object" || value.version !== 2 || !Array.isArray(value.dispatches)) return [];
  return (value.dispatches as Record<string, unknown>[]).filter((entry) => entry && entry.won === true && entry.collected !== true && typeof entry.day === "string" && typeof entry.contractId === "string" && Array.isArray(entry.crew))
    .map((entry) => ({ day: entry.day as string, contractId: entry.contractId as string, crew: (entry.crew as unknown[]).filter((id): id is string => typeof id === "string") }));
}

/** Files a completed contract. Idempotent: a contract counts once per day, however often it is won. */
export function completeContract(progress: JobProgress, entry: Completion): JobProgress {
  if (progress.completions.some((done) => done.day === entry.day && done.contractId === entry.contractId)) return progress;
  return { ...progress, completions: [...progress.completions, entry] };
}

export function tallyJobs(progress: JobProgress): JobTally {
  const won = progress.completions.length;
  return { won, punches: won % PUNCHES_PER_CARD, cardsFilled: Math.floor(won / PUNCHES_PER_CARD), ledger: new Set(progress.completions.map((entry) => entry.contractId)).size };
}

/** Jobs done for a client, and jobs a fighter went on. */
export const jobsForClient = (progress: JobProgress, fighterId: string) => progress.completions.filter((entry) => entry.client === fighterId).length;
export const jobsByFighter = (progress: JobProgress, fighterId: string) => progress.completions.filter((entry) => entry.fighters.includes(fighterId)).length;
export const trusts = (progress: JobProgress, fighterId: string) => jobsForClient(progress, fighterId) >= TRUST_JOBS;
export const completedOnDay = (progress: JobProgress, day: string) => new Set(progress.completions.filter((entry) => entry.day === day).map((entry) => entry.contractId));

// ---------- Store ----------
/** The record as stored, unparsed (null when there is none or storage is blocked). */
export function readRawJobProgress(): unknown {
  try { return JSON.parse(saveStorage.getItem(KEY) ?? "null"); } catch { /* storage blocked or the record unreadable */ return null; }
}
/** Keep a copy of the record as stored before a migration rewrites it (once: an existing backup is never replaced). */
export function backUpJobProgress() {
  try { const stored = saveStorage.getItem(KEY); if (stored !== null && saveStorage.getItem(JOB_BOARD_BACKUP_KEY) === null) saveStorage.setItem(JOB_BOARD_BACKUP_KEY, stored); } catch { /* storage blocked: nothing to back up */ }
}
export function readJobProgress(clientOf?: (contractId: string) => string): JobProgress {
  try { return parseJobProgress(JSON.parse(saveStorage.getItem(KEY) ?? "null"), clientOf); } catch { /* storage blocked or the record unreadable: use the fallback */ return emptyJobProgress(); }
}
export function writeJobProgress(progress: JobProgress) {
  try { saveStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* storage blocked: lasts this visit */ }
  return progress;
}
export const jobTally = () => tallyJobs(readJobProgress());
