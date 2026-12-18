// The Job Board's rotation (app/today/job-board.ts): which contracts are posted on a day, over any list of contracts that
// carries the posting fields. Home's first paint runs it over the postings slice (app/today/job-postings.ts); the Job
// Board page runs it over the full contracts, briefs and all. Same ids, same order, so both post the same board.
import { textRng as rngFor } from "../../engine/run/seeds.mjs";
import { worldAllows } from "../../engine/world-flags.mjs";
import { localDay } from "./local-day.ts";
import { completedOnDay, readJobProgress, type JobProgress, type Rerolls } from "./job-progress.ts";

/** What posting a contract needs: its id, tier, client (old saves name it) and, for a Story epilogue, its World Change. */
export type Posting = { id: string; tier: string; client: string; requires?: { worldFlag?: string | string[] } };
/** Progress as the board reads it: the reroll of each day, and what was completed when. */
export type BoardProgress = Pick<JobProgress, "rerolls"> & { completions?: JobProgress["completions"] };

// Day 0 of the rotation. Changing it reshuffles every board, so it stays fixed.
const EPOCH = Date.UTC(2026, 0, 1);
const DAY_MS = 86_400_000;

/** The board's day: the player's local calendar date (app/today/local-day.ts), "2026-12-05". */
export const boardDay = localDay;
const dayIndex = (day: string) => { const [year, month, date] = day.split("-").map(Number); return Math.round((Date.UTC(year, month - 1, date) - EPOCH) / DAY_MS); };
const dayAt = (index: number) => new Date(EPOCH + index * DAY_MS).toISOString().slice(0, 10);
/** The day `offset` days from `day` ("2026-12-05", -1 -> "2026-12-04"). */
export const shiftDay = (day: string, offset: number) => dayAt(dayIndex(day) + offset);
/** A Story epilogue: a contract a World Change posts. */
export const isEpilogue = (contract: Posting) => Boolean(contract.requires);

/**
 * Who is posted in each slot of a tier: cycle after cycle of the tier's contracts in a seeded order, each slot a day.
 * A contract posted in the last `spacing` slots waits for the next one that is free, so the in-tray never holds the
 * same contract twice. Built lazily, slot by slot, and kept.
 */
function seededPostings<C extends Posting>(shared: C[], spacing: number) {
  const rotations = new Map<string, C[]>();
  function rotation(tier: string, slots: number): C[] {
    const posted = rotations.get(tier) ?? [];
    rotations.set(tier, posted);
    const pool = shared.filter((contract) => contract.tier === tier);
    for (let n = Math.floor(posted.length / Math.max(1, pool.length)); pool.length && posted.length < slots; n += 1) {
      const pending = rngFor(`job-board:${tier}:cycle:${n}`).shuffle([...pool]) as C[];
      while (pending.length) {
        const recent = posted.slice(-(spacing - 1));
        const free = pending.findIndex((contract) => !recent.includes(contract));
        posted.push(pending.splice(Math.max(0, free), 1)[0]);
      }
    }
    return posted;
  }
  /** The contract a tier posts in slot `index` (day `index` from the epoch). */
  return (tier: string, index: number): C | undefined => rotation(tier, index + 1)[index];
}

/** The rotation over `contracts` (file order), `tiers` (board order, Routine first) and the board's in-tray days. */
export function jobRotation<C extends Posting>(contracts: C[], tiers: readonly string[], inTrayDays: number) {
  // The shared rotation never includes a World Change's contract, so every player's daily board stays the same; a
  // contract the story has opened is posted every day on top of it, for this player only.
  const shared = contracts.filter((contract) => !contract.requires);
  const world = contracts.filter((contract) => contract.requires);
  const byId = new Map(contracts.map((contract) => [contract.id, contract]));
  const contractById = (id: string) => byId.get(id);
  // A contract never comes back while it can still be on the board: today's and the in-tray days' are all different.
  const postedIn = seededPostings(shared, inTrayDays + 1);

  /** The three contracts the rotation posts on `day`, one per tier, before any reroll. Days before the epoch show day 0's. */
  const baseBoard = (day: string): C[] => { const index = Math.max(0, dayIndex(day)); return tiers.flatMap((tier) => postedIn(tier, index) ?? []); };

  /**
   * What a reroll of `contractId` on `day` posts in its place: the next contract of its tier the rotation does not post
   * from inTrayDays before to inTrayDays after `day`, so it never doubles one on the board today or soon.
   */
  function rerollFor(day: string, contractId: string): C | undefined {
    const contract = contractById(contractId);
    if (!contract) return undefined;
    const index = Math.max(0, dayIndex(day));
    const near = new Set<C>();
    for (let offset = -inTrayDays; offset <= inTrayDays; offset += 1) { const posted = postedIn(contract.tier, Math.max(0, index + offset)); if (posted) near.add(posted); }
    for (let slot = index + inTrayDays + 1; slot <= index + inTrayDays + 1 + shared.length; slot += 1) {
      const next = postedIn(contract.tier, slot);
      if (next && !near.has(next)) return next;
    }
    return undefined;
  }

  /** `day`'s three contracts with its reroll applied (`rerolls`: the stored day -> swapped-out contract). */
  function dayBoard(day: string, rerolls: Rerolls = {}): C[] {
    const swapped = rerolls[day];
    const swapIn = swapped ? rerollFor(day, swapped) : undefined;
    return baseBoard(day).map((contract) => (contract.id === swapped && swapIn ? swapIn : contract));
  }

  /** Your Job Board progress, reading version 1 saves with each contract's client. */
  const readJobs = () => readJobProgress((contractId) => contractById(contractId)?.client ?? "");

  /** An epilogue is done for good once it was completed on a day before `day` (it still shows, done, on its own day). */
  const epilogueFiled = (contract: C, day: string, progress: BoardProgress) => (progress.completions ?? []).some((entry) => entry.contractId === contract.id && entry.day < day);

  /**
   * The contracts posted on `day`, routine first: its three, plus every Story epilogue a World Change opened that is not
   * done yet. `worldFlags` are the World Changes the story has set (app/story/world-state.ts). `progress` defaults to this
   * device's (its rerolls, and the epilogues already done).
   */
  function boardFor(day = boardDay(), worldFlags: Set<string> = new Set(), progress: BoardProgress = readJobs()): C[] {
    const posted = dayBoard(day, progress.rerolls ?? {});
    posted.push(...world.filter((contract) => worldAllows(contract.requires, worldFlags) && !epilogueFiled(contract, day, progress)));
    return posted.sort((a, b) => tiers.indexOf(a.tier) - tiers.indexOf(b.tier));
  }

  /** The contracts completed on `day`. */
  const completedOn = (day = boardDay()) => completedOnDay(readJobs(), day);

  return { contractById, rerollFor, dayBoard, boardFor, readJobs, completedOn };
}
