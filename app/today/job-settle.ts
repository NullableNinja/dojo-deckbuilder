// Settles a won Job Board contract: files the completion, pays the fee (once per contract per posted day), the
// full-board bonus when it clears its day's three, and a punch card's prize when it fills one. The mat's filer (app/result/match-kind-filers.ts) is the one settle path for a
// bout; the version 3 save migration below is the only other caller. Framework-free.
import { careerStore, type MatchReceipt, type Payroll } from "../career/career.ts";
type TurnControl = NonNullable<MatchReceipt["control"]>;
import { contractById, fileCompletion, fullBoardDone, readJobs, type Contract } from "./job-board.ts";
import { FULL_BOARD_BONUS, fullBoardReceipt, paidAsLine, PUNCH_PRIZE, punchCardReceipt, rewardsOf } from "./job-pay.ts";
import { backUpJobProgress, jobsForClient, readRawJobProgress, tallyJobs, TRUST_JOBS, unpaidDispatches, writeJobProgress } from "./job-progress.ts";

/** `fullBoard`: the bonus, when this win cleared its day's three; `clearedBoard`: it did (whether or not a bonus is set). */
export type Settled = { payroll: Payroll | null; punch: Payroll | null; fullBoard: Payroll | null; clearedBoard: boolean; punches: number; filledCard: number; trustedNow: boolean };
export const unsettled = (): Settled => ({ payroll: null, punch: null, fullBoard: null, clearedBoard: false, punches: 0, filledCard: 0, trustedNow: false });

/** A filled card's prize: the engine's punch-card line, or (a prize in another currency, a Foil Sheet) event rewards under the same receipt. */
const payPunchCard = (card: number) => (paidAsLine(PUNCH_PRIZE)
  ? careerStore.recordPunchCard(card)
  : careerStore.grantRewards({ receiptId: punchCardReceipt(card), mode: "job-board", rewards: rewardsOf(PUNCH_PRIZE) }));
/** The full-board bonus, once per posted day; nothing while the earn rules leave it off. */
const payFullBoard = (day: string) => (Object.keys(FULL_BOARD_BONUS).length
  ? careerStore.grantRewards({ receiptId: fullBoardReceipt(day), mode: "job-board", rewards: rewardsOf(FULL_BOARD_BONUS) })
  : null);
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
  if (now.cardsFilled > was.cardsFilled) { settled.filledCard = now.cardsFilled; if (career) settled.punch = payPunchCard(now.cardsFilled); }
  settled.clearedBoard = !dispatched && !fullBoardDone(day, before) && fullBoardDone(day, after);
  if (settled.clearedBoard && career) settled.fullBoard = payFullBoard(day);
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
