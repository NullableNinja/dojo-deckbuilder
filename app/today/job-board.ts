// The Job Board (content/job-board.json): three contracts every local day, one per tier (Routine, Standard,
// Hazardous), the same for everyone. Pure bookkeeping plus a small local store. Each tier deals its contracts in turn
// from its own seeded shuffle, so every contract of a tier is posted once before any repeats. An unfinished contract
// stays on the board two more days ("Posted Tue"); one open contract a day can be rerolled for the next unposted one of
// its tier. Each contract is a Quick Duel set up with an engine position; its fee is paid once per contract per posted
// day (content/packs.json earnRules.jobBoard), and clearing a day's three pays the full-board bonus. Each contract may
// carry a bonus clause (a clause from content/scoring.json, judged over the bout's event log), and a Story chapter can
// post an epilogue contract through `requires.worldFlag`: it stays up until it is done once.
import scoring from "../../content/scoring.json" with { type: "json" };
import config from "../../content/job-board.json" with { type: "json" };
import contractDropIns from "#drop-ins/job-board";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { hashText as seedOf, textRng as rngFor } from "../../engine/run/seeds.mjs";
import { worldAllows } from "../../engine/world-flags.mjs";
import { localDay } from "./local-day.ts";
import { contractHouseRules } from "./quota-contract.ts";
import { completedOnDay, completeContract, readJobProgress, rerollContract, writeJobProgress, type JobProgress, type Rerolls } from "./job-progress.ts";

type Tier = keyof typeof config.tiers;
export type Twist = { opponentHp?: number; yourHp?: number; yourFocus?: number; opponentEquipment?: string[]; yourEquipment?: string[] };
/**
 * `requires: { worldFlag }`: a Story epilogue, posted by a Story Mode World Change (framework §1.3), off the shared
 * rotation. `kind: "quota"`: fought at a Quota table (app/today/quota-contract.ts). `bonus`: the id of the contract's bonus clause in content/scoring.json; absent, its tier's; null, none.
 */
export type Contract = { id: string; title: string; tier: Tier; kind?: string; client: string; opponent: string; brief: string; twist?: Twist; requires?: { worldFlag?: string | string[] }; bonus?: string | null };
/** A bonus clause (content/scoring.json clauses): an objective engine/scoring.mjs judgeClause tests over a finished bout. */
export type BonusClause = { id: string; label: string } & Record<string, unknown>;
export const BOARD = config;
/** The board file's contracts plus every contract dropped in content/additions/job-board/. */
const ALL_CONTRACTS = mergeById(config.contracts, contractDropIns) as Contract[];
// The shared rotation never includes a World Change's contract, so every player's daily board stays the same; a
// contract the story has opened is posted every day on top of it, for this player only.
const CONTRACTS = ALL_CONTRACTS.filter((contract) => !contract.requires);
const WORLD_CONTRACTS = ALL_CONTRACTS.filter((contract) => contract.requires);
const BY_ID = new Map(ALL_CONTRACTS.map((contract) => [contract.id, contract]));
// Day 0 of the rotation. Changing it reshuffles every board, so it stays fixed.
const EPOCH = Date.UTC(2026, 0, 1);
const DAY_MS = 86_400_000;

export const contractById = (id: string) => BY_ID.get(id);
export const tierOf = (contract: Contract) => config.tiers[contract.tier];
const CLAUSES = new Map((scoring.clauses as BonusClause[]).map((clause) => [clause.id, clause]));
/** The contract's bonus clause: its own, else its tier's; null when it has none. */
export function bonusClauseOf(contract: Contract): BonusClause | null {
  const id = contract.bonus === undefined ? (tierOf(contract) as { bonus?: string }).bonus : contract.bonus;
  return (id && CLAUSES.get(id)) || null;
}
/** A Story epilogue: a contract a World Change posts. */
export const isEpilogue = (contract: Contract) => Boolean(contract.requires);

/** The board's day: the player's local calendar date (app/today/local-day.ts), "2026-12-05". */
export const boardDay = localDay;
const dayIndex = (day: string) => { const [year, month, date] = day.split("-").map(Number); return Math.round((Date.UTC(year, month - 1, date) - EPOCH) / DAY_MS); };

const dayAt = (index: number) => new Date(EPOCH + index * DAY_MS).toISOString().slice(0, 10);
/** The day `offset` days from `day` ("2026-12-05", -1 -> "2026-12-04"). */
export const shiftDay = (day: string, offset: number) => dayAt(dayIndex(day) + offset);

/** The tiers, in board order (Routine first). */
export const TIERS = Object.keys(config.tiers) as Tier[];
export const IN_TRAY_DAYS = config.board.inTrayDays;
export const REROLLS_PER_DAY = config.board.rerollsPerDay;
// A contract never comes back while it can still be on the board: today's and the in-tray days' are all different.
const SPACING = IN_TRAY_DAYS + 1;

/**
 * A tier's rotation: cycle after cycle of its contracts in a seeded order, each slot a day. A contract posted in the
 * last SPACING slots waits for the next one that is free, so the in-tray never holds the same contract twice.
 */
const rotations = new Map<Tier, Contract[]>();
function rotation(tier: Tier, slots: number): Contract[] {
  const posted = rotations.get(tier) ?? [];
  rotations.set(tier, posted);
  const pool = CONTRACTS.filter((contract) => contract.tier === tier);
  for (let n = Math.floor(posted.length / Math.max(1, pool.length)); pool.length && posted.length < slots; n += 1) {
    const pending = rngFor(`job-board:${tier}:cycle:${n}`).shuffle([...pool]) as Contract[];
    while (pending.length) {
      const recent = posted.slice(-(SPACING - 1));
      const free = pending.findIndex((contract) => !recent.includes(contract));
      posted.push(pending.splice(Math.max(0, free), 1)[0]);
    }
  }
  return posted;
}
const postedIn = (tier: Tier, index: number): Contract | undefined => rotation(tier, index + 1)[index];

/** The three contracts the rotation posts on `day`, one per tier, before any reroll. Days before the epoch show day 0's. */
function baseBoard(day: string): Contract[] {
  const index = Math.max(0, dayIndex(day));
  return TIERS.flatMap((tier) => postedIn(tier, index) ?? []);
}

/**
 * What a reroll of `contractId` on `day` posts in its place: the next contract of its tier the rotation does not post
 * from IN_TRAY_DAYS before to IN_TRAY_DAYS after `day`, so it never doubles one on the board today or soon.
 */
export function rerollFor(day: string, contractId: string): Contract | undefined {
  const contract = contractById(contractId);
  if (!contract) return undefined;
  const index = Math.max(0, dayIndex(day));
  const near = new Set<Contract>();
  for (let offset = -IN_TRAY_DAYS; offset <= IN_TRAY_DAYS; offset += 1) { const posted = postedIn(contract.tier, Math.max(0, index + offset)); if (posted) near.add(posted); }
  for (let slot = index + IN_TRAY_DAYS + 1; slot <= index + IN_TRAY_DAYS + 1 + CONTRACTS.length; slot += 1) {
    const next = postedIn(contract.tier, slot);
    if (next && !near.has(next)) return next;
  }
  return undefined;
}

/** `day`'s three contracts with its reroll applied (`rerolls`: the stored day -> swapped-out contract). */
export function dayBoard(day: string, rerolls: Rerolls = {}): Contract[] {
  const swapped = rerolls[day];
  const swapIn = swapped ? rerollFor(day, swapped) : undefined;
  return baseBoard(day).map((contract) => (contract.id === swapped && swapIn ? swapIn : contract));
}

/** Progress as the board reads it: the reroll of each day, and what was completed when. */
type BoardProgress = Pick<JobProgress, "rerolls"> & { completions?: JobProgress["completions"] };
/** An epilogue is done for good once it was completed on a day before `day` (it still shows, done, on its own day). */
const epilogueFiled = (contract: Contract, day: string, progress: BoardProgress) => (progress.completions ?? []).some((entry) => entry.contractId === contract.id && entry.day < day);

/**
 * The contracts posted on `day`, routine first: its three, plus every Story epilogue a World Change opened that is not
 * done yet. `worldFlags` are the World Changes the story has set (app/story/world-state.ts). `progress` defaults to this
 * device's (its rerolls, and the epilogues already done).
 */
export function boardFor(day = boardDay(), worldFlags: Set<string> = new Set(), progress: BoardProgress = readJobs()): Contract[] {
  const posted = dayBoard(day, progress.rerolls ?? {});
  posted.push(...WORLD_CONTRACTS.filter((contract) => worldAllows(contract.requires, worldFlags) && !epilogueFiled(contract, day, progress)));
  return posted.sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier));
}

/** One contract on the board, with the day it was posted (its fee and seed belong to that day). */
export type Posting = { day: string; contract: Contract; done: boolean };

/**
 * Everything on the board `today`: today's contracts (done or not), then each earlier in-tray day's unfinished ones,
 * newest first. A contract older than IN_TRAY_DAYS has dropped off.
 */
export function postings(today: string, progress: JobProgress, worldFlags: Set<string> = new Set()): Posting[] {
  const rerolls = progress.rerolls ?? {};
  const fresh = boardFor(today, worldFlags, progress);
  const doneToday = completedOnDay(progress, today);
  const shown = new Set(fresh.map((contract) => contract.id));
  const posted: Posting[] = fresh.map((contract) => ({ day: today, contract, done: doneToday.has(contract.id) }));
  for (let back = 1; back <= IN_TRAY_DAYS; back += 1) {
    const day = shiftDay(today, -back);
    const done = completedOnDay(progress, day);
    for (const contract of dayBoard(day, rerolls)) if (!done.has(contract.id) && !shown.has(contract.id)) { shown.add(contract.id); posted.push({ day, contract, done: false }); }
  }
  return posted;
}

/** Every one of `day`'s three contracts is done: the full-board bonus is earned. */
export const fullBoardDone = (day: string, progress: JobProgress) => { const done = completedOnDay(progress, day); return dayBoard(day, progress.rerolls).every((contract) => done.has(contract.id)); };

/** Whether `today`'s reroll is still unused and `contractId` is one of today's open contracts it may swap. */
export function canReroll(today: string, progress: JobProgress, contractId: string) {
  const rerolls = progress.rerolls ?? {};
  if (Object.keys(rerolls).includes(today) || REROLLS_PER_DAY < 1) return false;
  return dayBoard(today, rerolls).some((contract) => contract.id === contractId) && !completedOnDay(progress, today).has(contractId) && Boolean(rerollFor(today, contractId));
}

/** Swap one of today's open contracts for the next unposted one of its tier, once a day. Returns the new progress. */
export function rerollToday(contractId: string, today = boardDay()) {
  const before = readJobs();
  if (!canReroll(today, before, contractId)) return before;
  return writeJobProgress(rerollContract(before, today, contractId, shiftDay(today, -IN_TRAY_DAYS)));
}

/** The Quick Duel for a contract: your fighter against its opponent, the twist as an engine position, its kind's house rules. */
export function contractSetup(day: string, contract: Contract, fighterId: string) {
  const twist = contract.twist ?? {};
  const you = { ...(twist.yourHp ? { hp: twist.yourHp } : {}), ...(twist.yourFocus ? { focus: twist.yourFocus } : {}), ...(twist.yourEquipment ? { equipment: twist.yourEquipment } : {}) };
  const them = { ...(twist.opponentHp ? { maxHp: twist.opponentHp, hp: twist.opponentHp } : {}), ...(twist.opponentEquipment ? { equipment: twist.opponentEquipment } : {}) };
  return {
    fighterId, opponentId: contract.opponent, seed: seedOf(`job-board:${day}:${contract.id}`), difficulty: tierOf(contract).difficulty,
    position: { seats: [you, them] }, houseRules: contractHouseRules(contract),
    event: { kind: "contract", id: `${day}/${contract.id}` },
  };
}

/** The day and contract from a contract bout's event id ("2026-12-05/job-07"). */
export function parseContractEvent(id: string) {
  const [day, contractId] = id.split("/");
  const contract = contractById(contractId ?? "");
  return day && contract ? { day, contract } : null;
}

// ---------- Progress (app/today/job-progress.ts) ----------
/** Your Job Board progress, reading version 1 saves with each contract's client. */
export const readJobs = () => readJobProgress((contractId) => contractById(contractId)?.client ?? "");
/** The contracts completed on `day`. */
export const completedOn = (day = boardDay()) => completedOnDay(readJobs(), day);
/** File a won contract: who did it, for whom, and whether a crew did it (an old save's). Returns the progress before and after. */
export function fileCompletion(day: string, contract: Contract, fighters: string[], dispatched = false) {
  const before = readJobs();
  const after = writeJobProgress(completeContract(before, { day, contractId: contract.id, client: contract.client, fighters, ...(dispatched ? { dispatched } : {}), at: new Date().toISOString() }));
  return { before, after };
}

/** A twist in words, for the contract card. */
export function twistLines(contract: Contract, nameOf: (id: string) => string) {
  const twist = contract.twist ?? {};
  return [
    twist.opponentHp && `Opponent has ${twist.opponentHp} HP`,
    twist.opponentEquipment?.length && `Opponent carries ${twist.opponentEquipment.map(nameOf).join(", ")}`,
    twist.yourHp && `You start at ${twist.yourHp} HP`,
    twist.yourFocus && `You start with ${twist.yourFocus} Focus`,
    twist.yourEquipment?.length && `You carry ${twist.yourEquipment.map(nameOf).join(", ")}`,
  ].filter(Boolean) as string[];
}
