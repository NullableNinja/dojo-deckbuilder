// Each special match's own filing, run once by app/result/match-filing.ts the moment the match ends (docs/auto-battle-plan.md
// §3.7), so a bout Auto finished while its player was away is already in its mode: the Corporate Ladder run has its
// result, the Case File its attempt, the Job Board contract its fee. The verdict under the result certificate
// (app/result/match-verdicts.tsx) then shows what was filed instead of filing on mount. A Quarterly Review bout files the
// week's damage and milestones here (app/today/quarterly-filing.ts), so one closed with the pop-up's Done is filed too. Every result here is plain data, kept
// with the filing in storage. The Daily Bout files in match-filing itself; Story Mode's board files its noted bouts on
// its next visit (app/result/finished-bouts.ts), so it needs nothing here.
import { fileCaseResult } from "../play/case-files.ts";
import { readFieldTest, recordBout, writeFieldTest } from "../ladder/ladder-run.ts";
import { boardDay } from "../today/job-board.ts";
import { parseContractEvent } from "../today/job-bout.ts";
import { recordContractLoss, settleContract, unsettled, type BoutRecord, type Settled } from "../today/job-settle.ts";
import { careerStore, type MatchReceipt, type Payroll } from "../career/career.ts";
import { fileWeeklyBout } from "../today/quarterly-filing.ts";
type TurnControl = NonNullable<MatchReceipt["control"]>;
import packsJson from "../data/packs-rules.json" with { type: "json" };
import { reportAudit } from "../platform/internal-audit.ts";

/** What a kind's filer reads of a finished match. */
export type FinishedEvent = {
  id: string; resultId?: string; won: boolean; hpAfter: number; opponentId: string;
  /** The opponent's HP when the match ended (a Spare Uniform retry starts them there); absent from older filings. */
  opponentHpAfter?: number; fighterId: string; stagesCleared: number;
  /** The player fought it themselves (app/result/merit-split.ts foughtYourself); absent, they did (a verdict filing late). */
  foughtYourself?: boolean;
  /** Who played the player's seat, as the match receipt carries it (absent when they played every turn). */
  control?: TurnControl;
  /** The finished bout as the engine reports it, for a scoring clause (engine/scoring.mjs); absent from older filings. */
  record?: BoutRecord;
  /** The damage dealt to the opponent's seat (its max HP less its HP at the end), as a score. */
  damageDealt?: number;
  /** The launch's attempt (a coached Quarterly Review taken over onto the mat) and the Boss rules it was dealt. */
  attemptId?: string;
  bossRevision?: number | null;
  /** What the match itself paid through the reward door, filed just before this event (null: nothing). */
  payroll?: Payroll | null;
};

/** The Ladder bout's outcome for its verdict: won, lost the run, cleared the top floor, saved by a Spare Uniform, or not this run's. */
export type LadderFiling = "won" | "lost" | "over" | "spare" | "limped" | "stale";
export type CaseFiling = ReturnType<typeof fileCaseResult>;
export type ContractFiling = Settled;

/**
 * A Corporate Ladder bout fought on the mat, filed into its run (once per attempt: recordBout checks the attempt). A bout
 * Auto played most of is filed as an auto bout, like one its bout reel played (the run's "fought yourself" share).
 */
export function fileLadderBout({ id, won, hpAfter, opponentHpAfter, opponentId, foughtYourself = true }: FinishedEvent): LadderFiling {
  const [runId, stopText, attemptText] = id.split(":");
  const { run } = readFieldTest();
  if (!run || run.id !== runId) return "stale";
  const next = recordBout(run, { stop: Number(stopText), won, hpAfter, opponentHpAfter, opponentId, auto: !foughtYourself, attempt: Number(attemptText ?? 0) });
  if (next !== run) writeFieldTest(next);
  // A loss that moves the run on (an off-the-clock grudge match: no Spare Uniform spent) limps on; one that keeps the
  // run on its stop spent the Spare Uniform.
  return next.status === "won" ? "over" : next.status === "lost" ? "lost" : won ? "won" : next.stop !== run.stop ? "limped" : "spare";
}

/** A Case File's attempt: closed on a win, its best stage kept either way. */
const fileCaseBout = ({ id, won, stagesCleared }: FinishedEvent): CaseFiling => fileCaseResult(id, won, stagesCleared);

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
/**
 * Whether a contract bout's launch named a day the board never dealt it on: not today, and not yesterday (a bout begun
 * before midnight and finished after is honest). Only reported; the pay already uses the board's own day.
 */
export const contractDayForged = (launched: string, today: string) => {
  const gap = dayNumber(today) - dayNumber(launched);
  return !(gap === 0 || gap === 1);
};

/**
 * A Job Board contract: on a win, the completion, the fee (once per contract per day, at the bout's own Auto share and
 * Clearance weights), its bonus clause, judged over the bout's log, and any punch card it fills. A loss unlocks retry support.
 */
function fileContractBout({ id, resultId, won, fighterId, control, record, foughtYourself = true }: FinishedEvent): ContractFiling {
  const parsed = parseContractEvent(id);
  if (!parsed) return unsettled();
  // The day is the board's own (the local, monotonic day: app/today/local-day.ts), never the one the launch carried:
  // a launch can name its contract, not the day it is paid or retried on.
  const day = boardDay();
  if (contractDayForged(parsed.day, day)) reportAudit("audit-contract-calendar");
  if (won) return settleContract(day, parsed.contract, [fighterId], { control, record, byHand: foughtYourself });
  // An old in-progress bout uses the same key as the loss recovered from its legacy log entry.
  const losses = recordContractLoss(day, parsed.contract, id.endsWith("/bout") ? resultId ?? id : id);
  return { ...unsettled(), losses };
}

type OrientationRule = { receiptId: string; welcomeMerit: number };
const ORIENTATION = (packsJson.earnRules as { orientation?: OrientationRule }).orientation ?? null;

/**
 * Orientation Day finished, won or lost (owner, Dec 12: "Yes, a small one-time bonus"): the welcome bonus in
 * content/packs.json earnRules.orientation, paid once per career as its receipt and filed as the Certificate of
 * Orientation. A second Orientation Day finds the receipt and pays nothing ("already-paid").
 */
function fileOrientation(): Payroll | null {
  if (!ORIENTATION || ORIENTATION.welcomeMerit <= 0) return null;
  return careerStore.grantRewards({ receiptId: ORIENTATION.receiptId, mode: "orientation", rewards: [{ kind: packsJson.levelTrack.currency, count: ORIENTATION.welcomeMerit }] });
}

/** The kinds that file something of their own, by event kind (app/result/match-events.ts names the kinds). */
export const KIND_FILERS: Record<string, (event: FinishedEvent) => unknown> = {
  "field-test": fileLadderBout,
  "ladder-grudge": fileLadderBout,
  case: fileCaseBout,
  contract: fileContractBout,
  orientation: () => fileOrientation(),
  weekly: fileWeeklyBout,
};
/** Kinds filed without an event id (there is only one of them). */
export const FILED_WITHOUT_ID: ReadonlySet<string> = new Set(["orientation"]);
