// Settles a won Job Board contract: files the completion, pays the fee (once per contract per day) and a punch card's
// prize when this contract fills one. The mat's filer (app/result/match-kind-filers.ts) is the one settle path for a
// bout; the version 3 save migration below is the only other caller. Framework-free.
import { careerStore, type Payroll } from "../career/career.ts";
import { contractById, fileCompletion, readJobs, type Contract } from "./job-board.ts";
import { backUpJobProgress, jobsForClient, readRawJobProgress, tallyJobs, TRUST_JOBS, unpaidDispatches, writeJobProgress } from "./job-progress.ts";

export type Settled = { payroll: Payroll | null; punch: Payroll | null; punches: number; filledCard: number; trustedNow: boolean };
export const unsettled = (): Settled => ({ payroll: null, punch: null, punches: 0, filledCard: 0, trustedNow: false });
/** `dispatched`: a crew's win from a save made before Dispatch was retired (its fee pays no tickets). */
function payContract(day: string, contract: Contract, fighters: string[], dispatched = false): Settled {
  const { before, after } = fileCompletion(day, contract, fighters, dispatched);
  const [was, now] = [tallyJobs(before), tallyJobs(after)];
  const career = careerStore.get().status === "career";
  const settled = unsettled();
  if (career) settled.payroll = careerStore.recordContract({ day, contractId: contract.id, tier: contract.tier, ...(dispatched ? { dispatched } : {}) });
  settled.punches = now.punches;
  if (now.cardsFilled > was.cardsFilled) { settled.filledCard = now.cardsFilled; if (career) settled.punch = careerStore.recordPunchCard(now.cardsFilled); }
  settled.trustedNow = jobsForClient(before, contract.client) < TRUST_JOBS && jobsForClient(after, contract.client) >= TRUST_JOBS;
  return settled;
}

/**
 * Save migration v2 -> v3 (docs/cleanup/job-board-case-study.md §4.3): a backup of the record first, then every crew
 * that won and was never collected (back or still out) is settled once as before; the fee's receipt id
 * (`contract:<day>:<id>`) and the completion's (day, contract) key keep a rerun from paying twice. The record is then
 * written as version 3: `dispatches` gone, every completion kept. Returns what was settled.
 */
export function settleRetiredDispatches(): Settled[] {
  const raw = readRawJobProgress();
  const unpaid = unpaidDispatches(raw);
  if ((raw as { version?: unknown } | null)?.version !== 2) return [];
  backUpJobProgress();
  const settled = unpaid.flatMap(({ day, contractId, crew }) => { const contract = contractById(contractId); return contract ? [payContract(day, contract, crew, true)] : []; });
  writeJobProgress(readJobs());
  return settled;
}

/** Settle a contract won on the mat. A version 2 save is migrated first, so the write never drops an unpaid crew. */
export function settleContract(day: string, contract: Contract, fighters: string[]): Settled {
  settleRetiredDispatches();
  return payContract(day, contract, fighters);
}
