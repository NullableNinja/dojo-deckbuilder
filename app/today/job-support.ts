import { careerStore } from "../career/career.ts";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { readCollection } from "../collection/collection.ts";
import { readFinishedBouts } from "../result/finished-bouts.ts";
import { currentWorldFlags } from "../story/world-state.ts";
import { BACKUP_LOSSES, BACKUP_TEAM_SIZE, boardDay, jobLossKey, postings, readJobs } from "./job-board.ts";
import { parseContractEvent } from "./job-bout.ts";
import { writeJobProgress } from "./job-progress.ts";
import { settleContract, settleRetiredDispatches, type Settled } from "./job-settle.ts";

/** The old log retained at most one result per posting. Recover a loss it can confirm before launching a retry. */
export function openJobBoard() {
  settleRetiredDispatches();
  const progress = readJobs();
  const losses = { ...progress.losses };
  const remembered = new Map<string, string>();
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
  if (!posting || posting.done || (posting.losses ?? 0) < BACKUP_LOSSES) return null;
  if (fighters.length !== BACKUP_TEAM_SIZE || new Set(fighters).size !== BACKUP_TEAM_SIZE) return null;
  const { owns } = readCollection("career", careerStore.get());
  const valid = fighters.every((id) => id !== posting.contract.opponent && owns(id) && FIGHTER_CARDS.some((card) => card.catalogId === id));
  return valid ? settleContract(day, posting.contract, fighters, { byHand: false }) : null;
}
