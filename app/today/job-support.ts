// The Job Board's live postings and the help a hard contract earns: today's board with the in-tray days' leftovers,
// the daily reroll, losses recovered from the old log, and the team backup after repeated losses.
import { careerStore } from "../career/career.ts";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { readCollection } from "../collection/collection.ts";
import { readFinishedBouts } from "../result/finished-bouts.ts";
import { currentWorldFlags } from "../story/world-state.ts";
import { BACKUP_LOSSES, BACKUP_TEAM_SIZE, BOARD, boardDay, boardFor, dayBoard, IN_TRAY_DAYS, jobLossKey, readJobs, rerollFor, shiftDay, type Contract } from "./job-board.ts";
import { parseContractEvent } from "./job-bout.ts";
import { completedOnDay, rerollContract, writeJobProgress, type JobProgress } from "./job-progress.ts";
import { settleContract, settleRetiredDispatches, type Settled } from "./job-settle.ts";

/** One contract on the board, with the day it was posted (its fee and seed belong to that day). */
export type Posting = { day: string; contract: Contract; done: boolean; losses?: number };

const openPosting = (progress: JobProgress, day: string, contract: Contract): Posting => {
  const losses = progress.losses?.[jobLossKey(day, contract)]?.length ?? 0;
  return { day, contract, done: false, ...(losses ? { losses } : {}) };
};

/**
 * Everything on the board `today`: today's contracts (done or not), then each earlier in-tray day's unfinished ones,
 * newest first. A contract older than IN_TRAY_DAYS has dropped off.
 */
export function postings(today: string, progress: JobProgress, worldFlags: Set<string> = new Set()): Posting[] {
  const rerolls = progress.rerolls ?? {};
  const fresh = boardFor(today, worldFlags, progress);
  const doneToday = completedOnDay(progress, today);
  const shown = new Set(fresh.map((contract) => contract.id));
  const posted: Posting[] = fresh.map((contract) => doneToday.has(contract.id) ? { day: today, contract, done: true } : openPosting(progress, today, contract));
  for (let back = 1; back <= IN_TRAY_DAYS; back += 1) {
    const day = shiftDay(today, -back);
    const done = completedOnDay(progress, day);
    // Days before the rotation's epoch all post day 0's board (job-rotation.ts baseBoard), so a contract can repeat.
    for (const contract of dayBoard(day, rerolls)) if (!done.has(contract.id) && !shown.has(contract.id)) { shown.add(contract.id); posted.push(openPosting(progress, day, contract)); }
  }
  return posted;
}

/** Whether `today`'s reroll is still unused and `contractId` is one of today's open contracts it may swap. */
export function canReroll(today: string, progress: JobProgress, contractId: string) {
  const rerolls = progress.rerolls ?? {};
  if (Object.keys(rerolls).includes(today) || BOARD.board.rerollsPerDay < 1) return false;
  return dayBoard(today, rerolls).some((contract) => contract.id === contractId) && !completedOnDay(progress, today).has(contractId) && Boolean(rerollFor(today, contractId));
}

/** Swap one of today's open contracts for the next unposted one of its tier, once a day. Returns the new progress. */
export function rerollToday(contractId: string, today = boardDay()) {
  const before = readJobs();
  if (!canReroll(today, before, contractId)) return before;
  // A reroll older than the in-tray window no longer changes any posting, so it is pruned from the save.
  return writeJobProgress(rerollContract(before, today, contractId, shiftDay(today, -IN_TRAY_DAYS)));
}

/** The old log retained at most one result per posting. Recover a loss it can confirm before launching a retry. */
export function openJobBoard() {
  settleRetiredDispatches();
  const progress = readJobs();
  const losses = { ...progress.losses };
  const remembered = new Map<string, string>();
  // Only two-part IDs (day/contract) predate the loss log; current `day/contract/bout` bouts record their own loss.
  for (const bout of readFinishedBouts()) {
    if (bout.kind !== "contract" || bout.winner === null || bout.winner === bout.human || bout.id.split("/").length !== 2) continue;
    const parsed = parseContractEvent(bout.id);
    if (parsed) remembered.set(jobLossKey(parsed.day, parsed.contract), bout.id);
  }
  let recovered = false;
  for (const { day, contract, done } of postings(boardDay(), progress, currentWorldFlags())) {
    const key = jobLossKey(day, contract);
    const id = remembered.get(key);
    if (done || !id || losses[key]) continue;
    losses[key] = [id];
    recovered = true;
  }
  return recovered ? writeJobProgress({ ...progress, losses }) : progress;
}

/** A team completes the posting immediately, earning its ordinary fee and progress without a bout to score. */
export function settleTeamBackup(day: string, contractId: string, fighters: string[]): Settled | null {
  const posting = postings(boardDay(), readJobs(), currentWorldFlags()).find((entry) => entry.day === day && entry.contract.id === contractId);
  // content/job-board.json retrySupport: two finished losses unlock a team of three.
  if (!posting || posting.done || (posting.losses ?? 0) < BACKUP_LOSSES) return null;
  if (fighters.length !== BACKUP_TEAM_SIZE || new Set(fighters).size !== BACKUP_TEAM_SIZE) return null;
  const { owns } = readCollection("career", careerStore.get());
  const valid = fighters.every((id) => id !== posting.contract.opponent && owns(id) && FIGHTER_CARDS.some((card) => card.catalogId === id));
  return valid ? settleContract(day, posting.contract, fighters, { byHand: false }) : null;
}
