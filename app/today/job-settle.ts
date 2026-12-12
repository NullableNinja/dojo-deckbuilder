// Settles a won Job Board contract: files the completion, pays the fee (once per contract per day) and a punch card's
// prize when this contract fills one. The mat's filer (app/result/match-kind-filers.ts) is the one settle path for a
// bout; the version 3 save migration below is the only other caller. Framework-free.
import { careerStore, type MatchReceipt, type Payroll } from "../career/career.ts";
type TurnControl = NonNullable<MatchReceipt["control"]>;
import { contractById, fileCompletion, readJobs, type Contract } from "./job-board.ts";
import { backUpJobProgress, jobsForClient, readRawJobProgress, tallyJobs, TRUST_JOBS, unpaidDispatches, writeJobProgress } from "./job-progress.ts";

export type Settled = { payroll: Payroll | null; punch: Payroll | null; punches: number; filledCard: number; trustedNow: boolean };
export const unsettled = (): Settled => ({ payroll: null, punch: null, punches: 0, filledCard: 0, trustedNow: false });
/** A crew played its bout wholly on Auto, unwatched: its old fee settles at that rate, like any such bout. */
const CREW_CONTROL: TurnControl = { turns: 1, autoTurns: 1, unwatchedTurns: 1 };

/** `control`: who played the bout (the fee follows it); `dispatched`: a crew's win from a save made before Dispatch was retired. */
function payContract(day: string, contract: Contract, fighters: string[], control?: TurnControl, dispatched = false): Settled {
  const { before, after } = fileCompletion(day, contract, fighters, dispatched);
  const [was, now] = [tallyJobs(before), tallyJobs(after)];
  const career = careerStore.get().status === "career";
  const settled = unsettled();
  if (career) settled.payroll = careerStore.recordContract({ day, contractId: contract.id, tier: contract.tier, ...(dispatched ? { dispatched } : {}), ...(control ? { control } : {}) });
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
  const settled = unpaid.flatMap(({ day, contractId, crew }) => { const contract = contractById(contractId); return contract ? [payContract(day, contract, crew, CREW_CONTROL, true)] : []; });
  writeJobProgress(readJobs());
  return settled;
}

/** Settle a contract won on the mat. A version 2 save is migrated first, so the write never drops an unpaid crew. */
export function settleContract(day: string, contract: Contract, fighters: string[], control?: TurnControl): Settled {
  settleRetiredDispatches();
  return payContract(day, contract, fighters, control);
}
