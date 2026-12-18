// Settles a won Job Board contract: files the completion, pays the fee (once per contract per posted day), the bonus
// clause when the bout that paid the fee met it, the full-board bonus when it clears its day's three, and a punch
// card's prize when it fills one. The clause is judged by engine/scoring.mjs over the bout's own event log. The mat's filer
// (app/result/match-kind-filers.ts) settles bouts. Team backup (job-support.ts) and the version 3 migration settle directly.
import { careerStore, type MatchReceipt, type Payroll } from "../career/career.ts";
type TurnControl = NonNullable<MatchReceipt["control"]>;
import { judgeClause } from "../../engine/scoring.mjs";
import { boardDay, contractById, fileCompletion, fullBoardDone, IN_TRAY_DAYS, isEpilogue, jobLossKey, readJobs, shiftDay, type Contract } from "./job-board.ts";
import { bonusClauseOf } from "./job-bout.ts";
import { BONUS_CLAUSE_BY_HAND_ONLY, BONUS_CLAUSE_PAY, bonusClauseReceipt, FULL_BOARD_BONUS, fullBoardReceipt, PUNCH_PRIZE, punchCardReceipt, rewardsOf, type Grant } from "./job-pay.ts";
import { backUpJobProgress, jobsForClient, readRawJobProgress, tallyJobs, TRUST_JOBS, unpaidDispatches, writeJobProgress } from "./job-progress.ts";

/**
 * The finished bout as engine/scoring.mjs judgeClause reads it (the engine's own result shape), and the seat that
 * took the contract.
 */
export type BoutRecord = { seat: number; events: unknown[]; winner: number | null; rounds: number; players: { id: number; hp: number }[] };
/** The bout's bonus clause: what it asked, whether this bout met it, and its pay (null unless met on the bout that paid the fee; by hand only under `byHandOnly`). */
export type BonusFiling = { label: string; met: boolean; pay: Payroll | null; byHand: boolean };
/** `fullBoard`: the bonus, when this win cleared its day's three; `clearedBoard`: it did (whether or not a bonus is set). */
export type Settled = { payroll: Payroll | null; punch: Payroll | null; fullBoard: Payroll | null; clearedBoard: boolean; punches: number; filledCard: number; trustedNow: boolean; bonus: BonusFiling | null; losses?: number };
export const unsettled = (): Settled => ({ payroll: null, punch: null, fullBoard: null, clearedBoard: false, punches: 0, filledCard: 0, trustedNow: false, bonus: null });

/** Whether a met clause pays: only with the fee, and only by hand when the rule says `byHandOnly`. */
export const clausePays = ({ met, feePaid, byHand, byHandOnly }: { met: boolean; feePaid: boolean; byHand: boolean; byHandOnly: boolean }) => met && feePaid && (byHand || !byHandOnly);

/**
 * Judge the contract's bonus clause over the bout. It pays (content/packs.json earnRules.ideas `job-board-bonus-clause`,
 * once per contract per posted day) only with the fee, so a rematch never earns it. With the rule's `byHandOnly`, only a
 * bout the player fought themselves earns it.
 */
function judgeBonus(day: string, contract: Contract, record: BoutRecord | undefined, feePaid: boolean, byHand: boolean): BonusFiling | null {
  const clause = bonusClauseOf(contract);
  if (!clause || !record) return null;
  const met = judgeClause(clause, record, record.seat).passed;
  const pay = clausePays({ met, feePaid, byHand, byHandOnly: BONUS_CLAUSE_BY_HAND_ONLY }) ? payGrant(bonusClauseReceipt(day, contract.id), BONUS_CLAUSE_PAY) : null;
  return { label: clause.label, met, pay, byHand };
}

/** A crew played its bout wholly on Auto, unwatched: its old fee settles at that rate, like any such bout. */
const CREW_CONTROL: TurnControl = { turns: 1, autoTurns: 1, unwatchedTurns: 1 };

/** A Job Board grant beyond the fee (the punch card's prize, the full-board bonus), once per receipt; none when it is empty. */
const payGrant = (receiptId: string, grant: Grant) => (Object.keys(grant).length ? careerStore.grantRewards({ receiptId, mode: "job-board", rewards: rewardsOf(grant) }) : null);

/**
 * `control`: who played the bout (the fee follows it); `record`: the bout, for its bonus clause; `byHand`: the player
 * fought it themselves; `dispatched`: a crew's win from a save made before Dispatch was retired.
 */
function payContract(day: string, contract: Contract, fighters: string[], { control, record, byHand = true, dispatched = false }: { control?: TurnControl; record?: BoutRecord; byHand?: boolean; dispatched?: boolean } = {}): Settled {
  const { before, after } = fileCompletion(day, contract, fighters, dispatched);
  const [was, now] = [tallyJobs(before), tallyJobs(after)];
  const career = careerStore.get().status === "career";
  const settled = unsettled();
  if (career) settled.payroll = careerStore.recordContract({ day, contractId: contract.id, tier: contract.tier, ...(dispatched ? { dispatched } : {}), ...(control ? { control } : {}) });
  settled.punches = now.punches;
  if (now.cardsFilled > was.cardsFilled) { settled.filledCard = now.cardsFilled; if (career) settled.punch = payGrant(punchCardReceipt(now.cardsFilled), PUNCH_PRIZE); }
  settled.clearedBoard = !dispatched && !fullBoardDone(day, before) && fullBoardDone(day, after);
  if (settled.clearedBoard && career) settled.fullBoard = payGrant(fullBoardReceipt(day), FULL_BOARD_BONUS);
  settled.bonus = judgeBonus(day, contract, record, Boolean(settled.payroll?.eligible), byHand);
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
  const settled = unpaid.flatMap(({ day, contractId, crew }) => { const contract = contractById(contractId); return contract ? [payContract(day, contract, crew, { control: CREW_CONTROL, byHand: false, dispatched: true })] : []; });
  writeJobProgress(readJobs());
  return settled;
}

/** Settle a completed contract. A version 2 save is migrated first, so the write never drops an unpaid crew. */
export function settleContract(day: string, contract: Contract, fighters: string[], bout: { control?: TurnControl; record?: BoutRecord; byHand?: boolean } = {}): Settled {
  settleRetiredDispatches();
  return payContract(day, contract, fighters, bout);
}

/** Count a finished loss once, regardless of who fought it, for a job that can still be taken. */
export function recordContractLoss(day: string, contract: Contract, resultId: string): number {
  settleRetiredDispatches();
  const keepFrom = shiftDay(boardDay(), -IN_TRAY_DAYS);
  const epilogue = isEpilogue(contract);
  if (!epilogue && day < keepFrom) return 0;
  const progress = readJobs();
  if (progress.completions.some((entry) => entry.contractId === contract.id && (epilogue || entry.day === day))) return 0;
  const key = jobLossKey(day, contract);
  const previous = progress.losses?.[key] ?? [];
  if (previous.includes(resultId)) return previous.length;
  const losses = Object.fromEntries(Object.entries(progress.losses ?? {}).filter(([posted]) => posted.startsWith("story/") || posted.slice(0, 10) >= keepFrom));
  losses[key] = [...previous, resultId];
  writeJobProgress({ ...progress, losses });
  return losses[key].length;
}
