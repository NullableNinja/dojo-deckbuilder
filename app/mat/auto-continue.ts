// Auto-continue's loop, one step at a time (docs/proposals/progression-plan.md §3.3): decide on the orders, make the
// step, file a bout, log it, and say when to stop. Framework-free: the page hands in how a bout is played and filed
// and what the Timesheet says, so tests run whole runs in Node. The page paces the steps (Watch or Brief view) and
// stops when the player leaves; the run is saved after every step, so the loop resumes from the saved run.
import { applyStep, decide, stepWords, stopOn, type OrderContext, type OrderLogEntry, type OrderStep, type StandingOrders, type StopReason } from "../ladder/ladder-orders.ts";
import { currentStop, isFight, offTheClock, placeWords, walkPlace, type FieldRun } from "../ladder/ladder-run.ts";
import { matchIdFor, type FilingOptions, type MatchReceipt, type ResultSource } from "../career/career.ts";
import type { AutoBout } from "../ladder/ladder-bout.ts";
import { ladderFiling, type ReelSeen } from "../ladder/ladder-merit-stamp.ts";

/** A bout auto-continue played and filed: its result, the log line, and what it paid (null without a career). */
type FiledBout = { won: boolean; hpAfter: number; opponentHpAfter?: number; opponentId: string; text: string; merit: number | null; unpaid: boolean };

type ChainDeps = {
  /** Play the run's current bout on the orders' style and file it (pay, Personnel); `unpaid`: Keep going unpaid. */
  fight(run: FieldRun, options: { style: string; unpaid: boolean }): FiledBout;
  /** Whether the Timesheet has no room left today (false without a career: nothing is paid). */
  timesheetFull(): boolean;
};

/**
 * The longest orders log a run keeps: the Brief view and the Run Report read the latest lines. Enough for a whole run:
 * 120 before the corridors, plus 12 for six corridors of two steps each (keep a die, then roll or walk away).
 */
const LOG_LIMIT = 132;

type ChainStep = { run: FieldRun; step: OrderStep; entry: OrderLogEntry | null; stop: StopReason | null; bout: FiledBout | null };

/**
 * One step of auto-continue. Returns the run after it (with the orders and the log line on it), the step taken, and
 * `stop` when the chain should hand the run back: a stop the orders call for, or a Spare Uniform just spent.
 */
export function chainStep(run: FieldRun, context: Omit<OrderContext, "timesheetFull">, deps: ChainDeps): ChainStep {
  const orders = run.orders as StandingOrders;
  const timesheetFull = deps.timesheetFull();
  const step = decide(run, orders, { ...context, timesheetFull });
  if (step.kind === "stop") return { run, step, entry: null, stop: step.reason, bout: null };
  const log = (entry: OrderLogEntry, next: FieldRun) => ({ ...next, orderLog: [...(next.orderLog ?? []), entry].slice(-LOG_LIMIT) });
  if (step.kind === "fight") {
    const unpaid = timesheetFull && context.unpaid;
    const bout = deps.fight(run, { style: orders.style, unpaid });
    const next = applyStep(run, step, bout);
    const entry: OrderLogEntry = { stop: run.stop, place: walkPlace(run).at, where: placeWords(run), kind: "fight", text: bout.text, won: bout.won, merit: bout.merit, ...(unpaid ? { unpaid: true } : {}) };
    // A lost bout that leaves the run on the same stop spent the Spare Uniform.
    const spareSpent = next.status === "active" && next.stop === run.stop && !bout.won;
    return { run: log(entry, next), step, entry, stop: spareSpent && stopOn(orders, "spare-used") ? "spare-used" : next.status !== "active" ? "run-over" : null, bout };
  }
  const next = applyStep(run, step);
  const entry: OrderLogEntry = { stop: run.stop, place: walkPlace(run).at, where: placeWords(run), kind: step.kind, text: stepWords(run, step), ...("index" in step ? { index: step.index } : {}), ...("lane" in step ? { lane: step.lane } : {}) };
  return { run: log(entry, next), step, entry, stop: next.status !== "active" ? "run-over" : null, bout: null };
}

/** The run with the orders copied on (every later choice reads this copy) and auto-continue switched on. */
/** The run on these Standing Orders (a private copy): the chain decides every step after this by them. */
export const withOrders = (run: FieldRun, orders: StandingOrders): FieldRun => ({ ...run, orders: structuredClone(orders) });
export const startChain = (run: FieldRun, orders: StandingOrders, unpaid = false): FieldRun => ({ ...withOrders(run, orders), autoContinue: { on: true, ...(unpaid ? { unpaid: true } : {}) } });
/** The run with auto-continue switched off (its orders and log stay for the Run Report). */
export const stopChain = (run: FieldRun): FieldRun => (run.autoContinue?.on ? { ...run, autoContinue: { on: false } } : run);

/**
 * After a bout the player auto-battled from the stop (owner, Dec 12: "I can literally never click on the auto
 * continue"): when they switched Auto-continue on, before or during the bout, the run carries straight on into the
 * chain at the hand-back point; otherwise the bout's report shows as before. Only a run that moved on carries on: a
 * Spare Uniform retry or a finished run shows its report. Pure.
 */
export const afterAutoBattle = (next: Pick<FieldRun, "status">, wantsChain: boolean, outcome: "advanced" | "spare" | "over" | "lost"): "chain" | "report" =>
  wantsChain && next.status === "active" && outcome === "advanced" ? "chain" : "report";

/** Whether the next stop is a bout (Watch shows it in the reel). */
export const nextIsFight = (run: FieldRun) => run.status === "active" && isFight(currentStop(run)?.kind);

/**
 * The log as the Watch reel's ticker shows it while a bout plays: without that bout's own line (it is the newest), so
 * the ticker never tells the result before the reel does.
 */
export const logBeforeReel = (log: readonly OrderLogEntry[]) => (log.at(-1)?.kind === "fight" ? log.slice(0, -1) : log);

/** What auto-continue filed on this run: bouts, their Merit, and how many went unpaid. */
export function chainTally(run: FieldRun) {
  const bouts = (run.orderLog ?? []).filter((entry) => entry.kind === "fight");
  return {
    bouts: bouts.length,
    won: bouts.filter((entry) => entry.won).length,
    merit: bouts.reduce((sum, entry) => sum + (entry.merit ?? 0), 0),
    unpaid: bouts.filter((entry) => entry.unpaid).length,
    choices: (run.orderLog ?? []).length - bouts.length,
  };
}

/** Where a bout played on orders is filed: the career's payroll and the fighter's Personnel File. */
type BoutFilers = {
  /** The career's one reward door (careerStore.fileResult): the receipt, its source, Keep going unpaid and the reel watched. */
  fileResult(receipt: Omit<MatchReceipt, "day" | "at">, source: ResultSource, options: FilingOptions): { merit: number; eligible?: boolean } | null;
  recordPersonnel(entry: { id: string; saved: ReturnType<AutoBout["session"]["save"]>; events: AutoBout["session"]["game"]["events"]; winner: number | null; rounds: number; seat: number; at: string }): void;
};

const NOT_WATCHED: ReelSeen = { watched: false, speed: 1 };

type PersonnelEntry = Parameters<BoutFilers["recordPersonnel"]>[0];
/** How a bout played on orders files: its receipt, source and options for the reward door, and its Personnel entry (none
 * when it is played unpaid). Null for a grudge match, which is off the clock and files nothing. */
export function chainFiling(bout: Pick<AutoBout, "receipt" | "session">, unpaid: boolean, at: string, seen: ReelSeen = NOT_WATCHED) {
  if (offTheClock({ kind: bout.receipt?.event })) return null;
  const { source, ...filing } = ladderFiling(seen, "auto-continue");
  const saved = bout.session.save();
  const game = bout.session.game;
  const personnel: PersonnelEntry | null = unpaid ? null : { id: `${matchIdFor(bout.session.setup)}:${saved.decisions.length}`, saved, events: game.events, winner: game.winner, rounds: game.round, seat: 0, at };
  return { receipt: bout.receipt, source, options: { unpaid, ...filing } as FilingOptions, personnel };
}

/**
 * File a bout played on orders (a grudge match files nothing: it is off the clock). A bout whose reel played on screen
 * to its end in the Watch view (`seen`) files as `auto-continue-watched`, the chain's own watched reel: credit by the
 * share of its 1x length it played (engine/economy/watched-source.mjs), never charged to the Timesheet. Any other bout (the Brief view, a reel skipped or played while
 * the page was hidden) files as an auto-battle charged to the Timesheet's auto-continue source. A bout played unpaid
 * (Keep going unpaid) pays no Merit and goes in no Personnel File, so it earns no Seniority either; the run still
 * moves on. Returns the Merit paid (null without a career).
 */
export function fileChainBout(bout: Pick<AutoBout, "receipt" | "session">, unpaid: boolean, filers: BoutFilers, at: string, seen: ReelSeen = NOT_WATCHED): number | null {
  const filing = chainFiling(bout, unpaid, at, seen);
  // A grudge match is off the clock: it pays 0 Merit and is never charged to the Timesheet.
  if (!filing) return 0;
  const payroll = filing.receipt ? filers.fileResult(filing.receipt, filing.source, filing.options) : null;
  if (filing.personnel) filers.recordPersonnel(filing.personnel);
  return payroll && payroll.eligible !== false ? payroll.merit : payroll ? 0 : null;
}

/**
 * The run with the bout at `stop` marked as watched (its reel played on screen to its end), so the run's commendation
 * counts it like a watched reel, by the share of its 1x length it played (`pace`; engine/ladder/run.mjs recordBout). The
 * run is unchanged when no auto
 * bout was filed at that stop.
 */
export function markBoutWatched(run: FieldRun, stop: number, pace = 1): FieldRun {
  const index = run.bouts.map((bout) => bout.stop === stop && bout.auto).lastIndexOf(true);
  if (index < 0) return run;
  return { ...run, bouts: run.bouts.map((bout, at) => (at === index ? { ...bout, watched: true, ...(pace < 1 ? { pace } : {}) } : bout)) };
}
