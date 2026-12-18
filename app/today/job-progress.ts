// Job Board progress on this device: every contract completed (by day, with the fighters who did it and the client),
// and the tallies that pay off: the punch card, the contract ledger, client trust and each fighter's job record.
// Kept apart from the board so the Wardrobe and the Personnel Files can read it without loading the contracts.
// The reducer is pure; the store is localStorage (inside the game's prefix, so save files carry it).

import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
/** One completed contract. `dispatched`: done by a crew before Dispatch was retired (history only; never written now). */
type Completion = { day: string; contractId: string; client: string; fighters: string[]; dispatched?: boolean; at: string };
/**
 * Version 3 (Job Board Phase 1): Dispatch retired, so the record holds completions. Phase 2 adds `rerolls`, optional so
 * every earlier version 3 record still reads: the contract swapped out on each day it was used (`{ "2026-12-05": "job-07" }`).
 */
export type JobProgress = { version: 3; completions: Completion[]; rerolls?: Rerolls; losses?: Record<string, string[]> };
export type Rerolls = Record<string, string>;
/** A crew sent under version 2 whose win was never paid: settled once by app/today/job-settle.ts settleRetiredDispatches. */
type UnpaidDispatch = { day: string; contractId: string; crew: string[] };
export type JobTally = { won: number; punches: number; cardsFilled: number; ledger: number };

/** Punches on a card, and jobs done for one client before they trust you with an annex. */
export const PUNCHES_PER_CARD = 10;
export const TRUST_JOBS = 3;

const KEY = saveKey("paper-fu-job-board-v1");
/** The version 2 record as it was, copied once before the version 3 migration rewrites it. */
export const JOB_BOARD_BACKUP_KEY = saveKey("paper-fu-job-board-v1-backup");
export const emptyJobProgress = (): JobProgress => ({ version: 3, completions: [] });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The day -> contract map of rerolls, dropping anything that is not one. */
function parseRerolls(raw: unknown): Rerolls {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([day, id]) => DAY.test(day) && typeof id === "string"));
}
const withRerolls = (rerolls: Rerolls) => (Object.keys(rerolls).length ? { rerolls } : {});

function parseLosses(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([key, ids]) => {
    if (!Array.isArray(ids)) return [];
    const results = [...new Set(ids.filter((id): id is string => typeof id === "string" && id.length > 0))];
    return results.length ? [[key, results]] : [];
  }));
}

const isCompletion = (entry: unknown): entry is Completion => Boolean(entry && typeof (entry as Completion).day === "string" && typeof (entry as Completion).contractId === "string");

/**
 * Reads the progress, tolerating old or damaged data. Version 1 kept only contract IDs by day; versions 2 and 3 keep
 * completions. Version 2's `dispatches` are dropped here (their unpaid wins are read by unpaidDispatches).
 */
export function parseJobProgress(raw: unknown, clientOf: (contractId: string) => string = () => ""): JobProgress {
  if (!raw || typeof raw !== "object") return emptyJobProgress();
  const value = raw as { version?: unknown; completions?: unknown } & Record<string, unknown>;
  if ((value.version === 2 || value.version === 3) && Array.isArray(value.completions)) {
    const losses = parseLosses(value.losses);
    return { version: 3, completions: value.completions.filter(isCompletion), ...withRerolls(parseRerolls(value.rerolls)), ...(Object.keys(losses).length ? { losses } : {}) };
  }
  const days = Object.entries(value).filter(([day, ids]) => DAY.test(day) && Array.isArray(ids));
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

/**
 * Records `day`'s one reroll: `contractId` is the contract swapped out. Refused (the progress unchanged) when the day's
 * reroll is spent. Rerolls older than `keepFrom` are dropped: only the days still on the board need theirs.
 */
export function rerollContract(progress: JobProgress, day: string, contractId: string, keepFrom = day): JobProgress {
  const rerolls = progress.rerolls ?? {};
  if (rerolls[day]) return progress;
  const kept = Object.fromEntries(Object.entries(rerolls).filter(([posted]) => posted >= keepFrom));
  return { ...progress, rerolls: { ...kept, [day]: contractId } };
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
/** The record as stored, JSON-parsed but not yet checked: the migration below reads older shapes from it. */
const storedRecord = (key: string) => defineRecord<unknown>({ label: "Job Board record", key, version: 3, parse: (value) => value, empty: () => null });
const progressRecord = storedRecord(KEY);
const backupRecord = storedRecord(JOB_BOARD_BACKUP_KEY);

/** The record as stored, unparsed (null when there is none, it is unreadable or storage is blocked). */
export const readRawJobProgress = (): unknown => progressRecord.peek();
/** Keep a copy of the record as stored before a migration rewrites it (once: an existing backup is never replaced). */
export function backUpJobProgress() {
  const raw = readRawJobProgress();
  if (raw !== null && backupRecord.raw() === null) backupRecord.write(raw); // storage blocked: no backup this visit
}
export const readJobProgress = (clientOf?: (contractId: string) => string): JobProgress => parseJobProgress(readRawJobProgress(), clientOf);
export function writeJobProgress(progress: JobProgress) {
  progressRecord.write(progress); // storage blocked: lasts this visit
  return progress;
}
export const jobTally = () => tallyJobs(readJobProgress());
