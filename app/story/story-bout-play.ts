// A Story Mode v2 bout played out by the computer on both seats (framework §3.6): the engine's boutSetup as the
// protagonist on a Story loan, the protagonist at its best and the opponent at the bout's difficulty, on the real rules
// engine with the run's printing. Watch shows it as the bout reel (app/story/story-watch.tsx); the one bout worker plays it from a
// fixed seed set for the bout card's odds and Quick-file (app/mat/bout.worker.ts). No React, no storage: it runs in a
// Web Worker. The same setup, seed and table always give the same result.
import { computerController } from "../../engine/seat-control.mjs";
import { AUTO_STYLES, autoStyleById, watcherSpec } from "../mat/auto-styles.ts";
import { recordTape } from "../../engine/bout/tape.mjs";
import { controlSummary, decisionSpeeds, watchedSpeedsFor } from "../../engine/bout/control.mjs";
import { handBackSaved, takeOverAt, type ControlSummary, type Tape, type WatchRecord } from "../mat/auto-bout-host.ts";
import { autoBoutReceipt } from "../mat/auto-bout-filing.ts";
import { EngineSession, type Controller, type EngineGame, type SavedSession, type TableOptions } from "../mat/engine-session.ts";
import { CAMPAIGN_REEL_RULES } from "../mat/campaign-reel-save.ts";
import type { ReelEvent } from "../mat/bout-reel";
import { boutChapter, storyBoutEvent } from "./story-chapter.ts";
import { personnelFiling, type PersonnelFiling } from "../career/personnel-filing.ts";
export { boutChapter };
import type { MatchReceipt } from "../career/career.ts";
import { boutSeating, type BossFight } from "./story-seating.ts";

/** The engine's bout setup, as far as playing it reads it. */
export type BoutToPlay = { protagonistId: string; opponentId: string; difficulty: string; seed: number; seats: Record<string, unknown>[]; kind?: string; chapterId?: string; chapterWon?: boolean; bossFight?: BossFight | null };

/** `opponentHpAfter`: the opponent's HP at the end (a boss retry on a Spare Uniform starts the boss there). */
export type BoutOutcome = { won: boolean; hpAfter: number; opponentHpAfter: number };

const STEP_GUARD = 3000;
const BOT_STEPS = 200;

/** Who plays a watched Story bout: the protagonist as Story's watcher (content/auto-styles.json `watchers`; your agent in the default style once Story leaves that list), the opponent at the bout's difficulty. */
const watchControllers = (difficulty: string) => [computerController(watcherSpec("story", autoStyleById(AUTO_STYLES.default).habits)), computerController({ level: difficulty })] as Controller[];

/** A bout ready to play: the session with the computer on both seats, and its game. */
export function sagaBoutSession(bout: BoutToPlay, table: TableOptions, event?: { kind: string; id: string; chapter?: string; finishes?: boolean; finishedBefore?: number }) {
  const { position, ...seating } = boutSeating(bout);
  const session = new EngineSession({
    ...seating, seed: bout.seed, humanSeats: [], controllers: watchControllers(bout.difficulty), rulesVersion: CAMPAIGN_REEL_RULES,
    table, difficulty: bout.difficulty, position: position as never, ...(event ? { event } : {}),
  } as never);
  return { session, game: session.game as EngineGame & { reason: string; events: ReelEvent[] } };
}

/** Plays a session to its end; `onStep` sees the game after each batch of bot moves (the reel's HP snapshots). */
export function playToEnd(session: EngineSession, game: EngineGame, onStep?: () => void) {
  for (let guard = 0; guard < STEP_GUARD && game.winner === null; guard += 1) { session.stepBots(BOT_STEPS); onStep?.(); }
}

/** Plays a watched session to its end on tape (engine/bout/tape.mjs): one record per decision, for the take-over cut. */
export function playOnTape(session: EngineSession, game: EngineGame, onStep?: () => void): Tape {
  const tape = recordTape(session) as Tape;
  playToEnd(session, game, onStep);
  return tape;
}

/** The protagonist's result: won or not, the HP they finished on, and the opponent's. */
export const outcomeOf = (game: EngineGame): BoutOutcome => ({ won: game.winner === 0, hpAfter: Math.max(0, game.players[0].hp), opponentHpAfter: Math.max(0, game.players[1]?.hp ?? 0) });

export type AutoReceipt = Omit<MatchReceipt, "day" | "at">;

/**
 * How a watched bout was watched (SM2-135 meets decision 268): the beats watched at each Ringside speed, in order, and
 * the share of its beats skipped past. Step and 1x count as 1x.
 */
export type { WatchRecord };

/**
 * How a Watch reel was watched, as its receipt files it: the beats it showed at each speed in order, the share of its
 * beats skipped past, and the seconds it played on screen. Never Brief's every-turn-skipped note.
 */
export function reelWatchRecord(speedRuns: [number, number][], skippedShare: number, watchedSeconds?: number): WatchRecord {
  return { speedRuns, skippedShare, ...(watchedSeconds !== undefined ? { watchedSeconds } : {}) };
}

/** Quick-file is watched by nobody: every turn unwatched. */
const UNWATCHED: WatchRecord = { speed: 1, skippedShare: 1 };

/**
 * The career receipt of a bout the computer played for the protagonist (owner, Dec 12: Story Mode always pays its
 * Merit), from the one reward hook (app/mat/auto-bout-filing.ts): the turn split is the ledger's (controlSummary), so
 * the turns played by hand after a take-over stay the player's and the rest pay the Auto rate (earnRules.autoPlay),
 * weighed by how they were watched. Story Mode's event kind is exempt from the Timesheet. Null while it still runs.
 */
export function storyReceipt(session: EngineSession, watch: WatchRecord = {}): AutoReceipt | null {
  const receipt = autoBoutReceipt(session, { source: "story", watch, seat: 0 });
  const handedBack = handedBackTurns(session);
  if (!receipt?.control || handedBack <= receipt.control.turns - receipt.control.autoTurns) return receipt;
  return { ...receipt, control: keepingHandTurns(receipt.control, handedBack, watch) };
}

/**
 * The turns the player had played by hand when they last handed back to Ringside, the turn they were in counted as
 * theirs (owner, Dec 13, gameplay-notes (f): keep today's Story pay, not the ledger's count, where Auto finishing that
 * turn would make it Auto's). 0 for a bout never handed back.
 */
function handedBackTurns(session: EngineSession): number {
  const mine = session.control.filter((entry) => entry.seat === 0);
  const back = mine.filter((entry, index) => entry.controller.kind !== "person" && mine[index - 1]?.controller.kind === "person").at(-1);
  if (!back) return 0;
  const before = Object.create(session) as EngineSession;
  Object.defineProperty(before, "marks", { value: session.marks.slice(0, back.at) });
  Object.defineProperty(before, "setup", { value: { ...session.setup, humanSeats: [0] } });
  const split = controlSummary(before, 0) as ControlSummary;
  return split.turns - split.autoTurns;
}

/** The ledger's split with `handTurns` turns the player's, the rest Auto's and watched as `watch` says. */
function keepingHandTurns(split: ControlSummary, handTurns: number, watch: WatchRecord): ControlSummary {
  const turns = Math.max(split.turns, handTurns + 1);
  const autoTurns = turns - handTurns;
  const unwatchedTurns = Math.min(autoTurns, Math.round(split.turns * Math.max(0, watch.skippedShare ?? 0)));
  const watchedSpeeds = watchedSpeedsFor(autoTurns - unwatchedTurns, watch);
  return { turns, autoTurns, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(watchedSpeeds ? { watchedSpeeds } : {}) };
}

/**
 * Plays a bout out with nobody watching (Quick-file and the odds): the session run to its end at once, the headless
 * way every runner plays (engine/bout/play-out.mjs plays the same loop on a bare engine session).
 */
function playOutSaga(bout: BoutToPlay, table: TableOptions, event?: Parameters<typeof sagaBoutSession>[2]) {
  const { session, game } = sagaBoutSession(bout, table, event);
  session.runToEnd(STEP_GUARD);
  return { session, game };
}

/** Plays the whole bout from its own seed and returns the protagonist's result (the odds). */
export function playSagaBout(bout: BoutToPlay, table: TableOptions): BoutOutcome {
  return outcomeOf(playOutSaga(bout, table).game);
}

/**
 * Quick-file: the bout played from its own seed, its result, its receipt (every turn unwatched) and its Personnel
 * filing, which the main thread files (app/story/story-odds.ts) as it files a bout Watch played.
 */
export function quickFileSagaBout(bout: BoutToPlay, table: TableOptions): BoutOutcome & { receipt: AutoReceipt | null; filing: PersonnelFiling | null } {
  const { session, game } = playOutSaga(bout, table, storyBoutEvent(bout, `quick:${bout.seed}`));
  return { ...outcomeOf(game), receipt: storyReceipt(session, UNWATCHED), filing: personnelFiling(session) };
}

/**
 * Take over (framework §7, SM2-133; docs/auto-play.md §4): the watched bout as a save the mat resumes with the player
 * in the protagonist's seat, at the exact state of the beat on screen. The cut is a lookup on the tape (the decision
 * after which the beat first exists), never before the tape's start (a bout handed back resumes there, so what was
 * played by hand stays played). The control log keeps the real watcher (the judgement the computer played the seat
 * with), and the decisions since the tape started are filed as watched at the reel's `speed`, so the payroll pays in
 * proportion to the share played by hand (SM2-138). `event` is what the mat files the result under. Null once the
 * bout is over at the cut.
 */
export function takeOverAtBeat(session: EngineSession, tape: Tape, eventIndex: number, { speed = 1, speedRuns, event }: WatchRecord & { event?: SavedSession["setup"]["event"] } = {}): SavedSession | null {
  const taken = takeOverAt(session, { tape, eventIndex, seat: 0, event });
  const watched = watchedAtSpeed(taken.watched, tape.start.decisions, taken.decisions.length, { speed, speedRuns });
  const { watched: _cutWatch, ...rest } = taken;
  const save: SavedSession = { ...rest, ...(watched ? { watched } : {}) };
  const check = EngineSession.restore(save);
  return check && check.game.winner === null ? save : null;
}

/** The save's watch record: kept before `from`; each decision from `from` to `cut` at the speed it was shown at. */
function watchedAtSpeed(watched: SavedSession["watched"], from: number, cut: number, watch: WatchRecord): SavedSession["watched"] {
  const shown = (decisionSpeeds(cut - from, watch) as number[]).map((rate, index) => [String(from + index), rate] as const).filter(([, rate]) => rate > 1);
  const speeds = {
    ...Object.fromEntries(Object.entries(watched?.speeds ?? {}).filter(([index]) => Number(index) < from)),
    ...Object.fromEntries(shown),
  };
  const unwatched = (watched?.unwatched ?? []).filter((index) => index < from);
  const kept = { ...(Object.keys(speeds).length ? { speeds } : {}), ...(unwatched.length ? { unwatched } : {}) };
  return Object.keys(kept).length ? kept : undefined;
}

/**
 * Hand back (SM2-134; docs/auto-play.md §4, the one contract): the mat's save of a bout the player took over, with
 * the protagonist's seat back on the controller it had before (the judgement it was watched with). Whatever was
 * played by hand stays the player's in the control log, so the receipt and a second Take over keep it. Returns the
 * session, the events and round at the hand-back (the reel resumes there). Null when the save no longer replays.
 */
export function handBackToRingside(saved: SavedSession) {
  const back = handBackSaved(saved, 0);
  if (!back) return null;
  const game = back.session.game as EngineGame & { reason: string; events: ReelEvent[] };
  return { session: back.session, game, fromEvent: game.events.length, round: game.round };
}
