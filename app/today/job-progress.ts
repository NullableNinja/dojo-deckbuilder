// Job Board progress on this device: every contract completed (by day, with the fighters who did it and the client),
// and the tallies that pay off: the punch card, the contract ledger, client trust and each fighter's job record.
// Kept apart from the board so the Wardrobe and the Personnel Files can read it without loading the contracts.
// The reducer is pure; the store is localStorage (inside the game's prefix, so save files carry it).

/** One completed contract. `dispatched`: done on a dispatch rather than fought yourself. */
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
type Completion = { day: string; contractId: string; client: string; fighters: string[]; dispatched?: boolean; at: string };
export type JobProgress = { version: 2; completions: Completion[] };
export type JobTally = { won: number; punches: number; cardsFilled: number; ledger: number };

/** Punches on a card, and jobs done for one client before they trust you with an annex. */
export const PUNCHES_PER_CARD = 10;
export const TRUST_JOBS = 3;

const KEY = saveKey("paper-fu-job-board-v1");
export const emptyJobProgress = (): JobProgress => ({ version: 2, completions: [] });

/** Reads the progress, tolerating old or damaged data. Version 1 kept only contract IDs by day. */
export function parseJobProgress(raw: unknown, clientOf: (contractId: string) => string = () => ""): JobProgress {
  if (!raw || typeof raw !== "object") return emptyJobProgress();
  const value = raw as Partial<JobProgress> & Record<string, unknown>;
  if (value.version === 2 && Array.isArray(value.completions)) {
    const completions = value.completions.filter((entry): entry is Completion => Boolean(entry && typeof entry.day === "string" && typeof entry.contractId === "string"));
    // Dispatches (app/today/job-dispatch.ts) ride along in the same record; anything malformed is dropped.
    const dispatches = Array.isArray(value.dispatches) ? (value.dispatches as { id?: unknown; crew?: unknown; readyAt?: unknown }[]).filter((entry) => entry && typeof entry.id === "string" && Array.isArray(entry.crew) && typeof entry.readyAt === "string") : [];
    return { version: 2, completions, ...(dispatches.length ? { dispatches } : {}) } as JobProgress;
  }
  const days = Object.entries(value).filter(([day, ids]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Array.isArray(ids));
  return { version: 2, completions: days.flatMap(([day, ids]) => (ids as string[]).map((contractId) => ({ day, contractId, client: clientOf(contractId), fighters: [], at: `${day}T00:00:00.000Z` }))) };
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
export function readJobProgress(clientOf?: (contractId: string) => string): JobProgress {
  try { return parseJobProgress(JSON.parse(saveStorage.getItem(KEY) ?? "null"), clientOf); } catch { /* storage blocked or the record unreadable: use the fallback */ return emptyJobProgress(); }
}
export function writeJobProgress(progress: JobProgress) {
  try { saveStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* storage blocked: lasts this visit */ }
  return progress;
}
export const jobTally = () => tallyJobs(readJobProgress());
