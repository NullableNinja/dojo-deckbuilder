// A Story Mode v2 bout played out by the computer on both seats (framework §3.6): the engine's boutSetup as the
// protagonist on a Story loan, the protagonist at its best and the opponent at the bout's difficulty, on the real rules
// engine with the run's printing. Watch shows it as the bout reel (app/story/story-watch.tsx); the odds worker plays it from a
// fixed seed set for the bout card's odds and Quick-file (app/story/story-odds.worker.ts). No React, no storage: it runs in a
// Web Worker. The same setup, seed and table always give the same result.
import { computerController } from "../../engine/seat-control.mjs";
import { EngineSession, type Controller, type EngineGame, type SavedSession, type TableOptions } from "../mat/engine-session.ts";
import type { ReelEvent } from "../mat/bout-reel";
import { boutChapter } from "./story-chapter.ts";
export { boutChapter };
import type { MatchReceipt } from "../career/career.ts";
import { boutSeating, type BossFight } from "./story-seating.ts";

/** The engine's bout setup, as far as playing it reads it. */
export type BoutToPlay = { protagonistId: string; opponentId: string; difficulty: string; seed: number; seats: Record<string, unknown>[]; kind?: string; chapterId?: string; chapterWon?: boolean; bossFight?: BossFight | null };

/** `opponentHpAfter`: the opponent's HP at the end (a boss retry on a Spare Uniform starts the boss there). */
export type BoutOutcome = { won: boolean; hpAfter: number; opponentHpAfter: number };

const STEP_GUARD = 3000;
const BOT_STEPS = 200;

/** Who plays a watched Story bout: the protagonist at its best, the opponent at the bout's difficulty. */
const watchControllers = (difficulty: string) => [computerController({ level: "master" }), computerController({ level: difficulty })] as Controller[];

/** A bout ready to play: the session with the computer on both seats, and its game. */
export function sagaBoutSession(bout: BoutToPlay, table: TableOptions, event?: { kind: string; id: string; chapter?: string; finishes?: boolean; finishedBefore?: number }) {
  const { position, ...seating } = boutSeating(bout);
  const session = new EngineSession({
    ...seating, seed: bout.seed, humanSeats: [], controllers: watchControllers(bout.difficulty), rulesVersion: "saga-bout",
    table, difficulty: bout.difficulty, position: position as never, ...(event ? { event } : {}),
  } as never);
  return { session, game: session.game as EngineGame & { reason: string; events: ReelEvent[] } };
}

/** Plays a session to its end; `onStep` sees the game after each batch of bot moves (the reel's HP snapshots). */
export function playToEnd(session: EngineSession, game: EngineGame, onStep?: () => void) {
  for (let guard = 0; guard < STEP_GUARD && game.winner === null; guard += 1) { session.stepBots(BOT_STEPS); onStep?.(); }
}

/** The protagonist's result: won or not, the HP they finished on, and the opponent's. */
export const outcomeOf = (game: EngineGame): BoutOutcome => ({ won: game.winner === 0, hpAfter: Math.max(0, game.players[0].hp), opponentHpAfter: Math.max(0, game.players[1]?.hp ?? 0) });

/** Plays the whole bout from its own seed and returns the protagonist's result. */
export function playSagaBout(bout: BoutToPlay, table: TableOptions): BoutOutcome {
  const { session, game } = sagaBoutSession(bout, table);
  playToEnd(session, game);
  return outcomeOf(game);
}

/** The event kind a Story Mode v2 bout files under (app/result/match-events.ts; app/story/story-launch.ts SAGA_EVENT). */
const SAGA_EVENT = "saga";
/** A Story bout the computer played for the protagonist: watched in the reel, or quick-filed without watching. */
type AutoHow = "watched" | "quick";
export type AutoReceipt = Omit<MatchReceipt, "day" | "at">;

/**
 * The career receipt of a bout the computer played for the protagonist (owner, Dec 12: Story Mode always pays its
 * Merit). It files as the mat files a bout handed wholly to Auto: every turn an Auto turn, watched (Watch) or unwatched
 * (Quick-file), so the payroll pays the Auto rate (earnRules.autoPlay), Merit only, and the Clearance Level weighs it by
 * how it was played. Story Mode's event kind is exempt from the Timesheet (earnRules.timesheet.exempt), so nothing is
 * charged. Its id is the mat's (career.ts matchIdFor), so one bout never pays twice. No career code: it runs in a worker.
 */
export function autoReceipt(session: EngineSession, game: EngineGame, how: AutoHow, watch: WatchRecord = {}): AutoReceipt | null {
  if (game.winner === null) return null;
  const { setup } = session;
  const turns = Math.max(1, session.turnSplit(0).turns);
  // The story chapter it belongs to (earnRules.storyReplay), as the session's event names it.
  const chapter = setup.event?.chapter ? { chapter: setup.event.chapter, ...(setup.event.finishes ? { finishes: true } : {}), ...(setup.event.finishedBefore ? { finishedBefore: setup.event.finishedBefore } : {}) } : {};
  return { ...receiptOf(setup, game), ...chapter, control: controlFor(turns, how, watch) };
}

/**
 * How a watched bout was watched (SM2-135 meets decision 268): the fastest Ringside speed it ran at, and the share of
 * its beats skipped past. Step and 1x count as 1x.
 */
export type WatchRecord = { speed?: number; skippedShare?: number };

/** The receipt's turn split: Quick-file is every turn unwatched; Watch is watched at its speed, a skipped share unwatched. */
export function controlFor(turns: number, how: AutoHow, { speed = 1, skippedShare = 0 }: WatchRecord = {}) {
  if (how === "quick") return { turns, autoTurns: turns, unwatchedTurns: turns };
  const unwatchedTurns = Math.min(turns, Math.round(turns * Math.max(0, skippedShare)));
  const watched = turns - unwatchedTurns;
  const rate = Math.floor(speed);
  return { turns, autoTurns: turns, ...(unwatchedTurns ? { unwatchedTurns } : {}), ...(rate > 1 && watched ? { watchedSpeeds: { [rate]: watched } } : {}) };
}

/** The receipt's facts about the bout itself. */
function receiptOf(setup: EngineSession["setup"], game: EngineGame) {
  return {
    matchId: `${setup.mode}:${setup.seed}:${setup.fighters.join("+")}`,
    mode: setup.mode, table: "vs-bots", played: {}, event: SAGA_EVENT,
    result: (game.winner === 0 ? "win" : "loss") as "win" | "loss", rounds: game.round, difficulty: setup.difficulty,
    promotions: game.events.filter((event) => event.type === "promotion" && Number(event.player) === 0).length,
    opponents: 1,
  };
}

/** Quick-file: the bout played from its own seed, its result, and its receipt (unwatched). */
export function quickFileSagaBout(bout: BoutToPlay, table: TableOptions): BoutOutcome & { receipt: AutoReceipt | null } {
  const { session, game } = sagaBoutSession(bout, table, { kind: SAGA_EVENT, id: `quick:${bout.seed}`, ...boutChapter(bout) });
  playToEnd(session, game);
  return { ...outcomeOf(game), receipt: autoReceipt(session, game, "quick") };
}

/** The Auto style the watched protagonist is filed under before a take-over (content/auto-styles.json `default`). */
const WATCHED_STYLE = "balanced";

/**
 * Take over (framework §7, SM2-133): the watched bout as a save the mat resumes with the player in the protagonist's
 * seat, at the exact state of the beat on screen. The bout replays from setup + decisions, so the cut is found by
 * replaying prefixes: the fewest decisions after which the game holds the beat's event (`eventIndex`). Every decision
 * before the cut is filed as Auto's (watched at `speed` when faster than 1x), every one after it as the player's, so the
 * payroll pays in proportion to the share played by hand (SM2-138). `event` is what the mat files the result under.
 * `before` is a bout handed back to Ringside (handBackSession): its decisions up to the hand-back keep the hands that
 * made them (a span played by hand stays the player's), and only the decisions since are Auto's.
 */
export function takeOverSave(session: EngineSession, eventIndex: number, { speed = 1, event, before: given }: { speed?: number; event?: SavedSession["setup"]["event"]; before?: HandedBack } = {}): SavedSession | null {
  const saved = session.save();
  // The mat plays the opponent at the setup's difficulty, as the watchers' own controllers did: they stay off the save.
  const { controllers: _watchers, ...watchedSetup } = saved.setup;
  const setup = { ...watchedSetup, humanSeats: [0], ...(event ? { event } : {}) };
  // A bout handed back to Ringside carries its own hand-back in its control log (gameplay-notes (a)).
  const before = given ?? handedBackOf(saved);
  const reached = (count: number) => {
    const probe = EngineSession.restore({ format: saved.format, setup: saved.setup, decisions: saved.decisions.slice(0, count) });
    return Boolean(probe && (probe.game.events.length > eventIndex || probe.game.winner !== null));
  };
  // Never cut before the hand-back: what was played on the mat stays played (a take-over on the resumed opening).
  let low = before?.at ?? 0;
  let high = saved.decisions.length;
  while (low < high) { const mid = Math.floor((low + high) / 2); if (reached(mid)) high = mid; else low = mid + 1; }
  const cut = low;
  const decisions = saved.decisions.slice(0, cut);
  const rate = Math.floor(speed);
  const from = before && before.at <= cut ? before.at : 0;
  const earlierSpeeds = from ? Object.fromEntries(Object.entries(before?.watched?.speeds ?? {}).filter(([index]) => Number(index) < from)) : {};
  const newSpeeds = rate > 1 ? Object.fromEntries(decisions.slice(from).map((_, index) => [String(from + index), rate])) : {};
  const speeds = { ...earlierSpeeds, ...newSpeeds };
  const unwatched = (before?.watched?.unwatched ?? []).filter((index) => index < from);
  const watched = Object.keys(speeds).length || unwatched.length ? { ...(Object.keys(speeds).length ? { speeds } : {}), ...(unwatched.length ? { unwatched } : {}) } : undefined;
  const earlier = from ? (before?.control ?? []).filter((entry) => entry.at < from) : [];
  const control = [...earlier, { at: from, seat: 0, controller: { kind: "auto" as const, style: WATCHED_STYLE } }, { at: cut, seat: 0, controller: { kind: "person" as const } }];
  const save: SavedSession = { format: 1, setup, decisions, control, ...(watched ? { watched } : {}) };
  const check = EngineSession.restore(save);
  return check && check.game.winner === null ? save : null;
}

/**
 * Hand back (SM2-134): the bout the player took over, as it stands on the mat (its save), handed back to Ringside. It
 * is rebuilt with the computer on both seats under the watched bout's own policy, so a bout taken over and handed
 * straight back ends exactly as watching it would have; whatever the player played by hand stays played. Returns the
 * session, the events and round at the hand-back (the reel resumes there), and the turns the player played by hand,
 * which the receipt keeps as theirs.
 */
/** Where a bout was handed back from the mat: the decision it was handed back at, and who made the decisions before it. */
type HandedBack = { at: number; control?: SavedSession["control"]; watched?: SavedSession["watched"] };

/**
 * Where a handed-back session was handed back: the last time the protagonist's seat went back to the computer, the
 * hands that made every decision before it, and how they were watched. Null for a bout never taken over.
 */
function handedBackOf(saved: SavedSession): HandedBack | undefined {
  const control = saved.control ?? [];
  const back = control.filter((entry) => entry.seat === 0 && entry.controller.kind === "computer").at(-1);
  if (!back) return undefined;
  return { at: back.at, control: control.filter((entry) => entry.at < back.at && entry.controller.kind !== "computer"), watched: saved.watched };
}

/**
 * Hand back: the mat's save rebuilt with the protagonist's seat handed back to the judgement it was watched with.
 * The mat's control log and watch record stay on the session (gameplay-notes (a)), so a second Take over files
 * the hand-played decisions as the player's, never as Auto's.
 */
export function handBackSession(saved: SavedSession) {
  const onMat = EngineSession.restore(saved);
  if (!onMat || onMat.game.winner !== null) return null;
  const split = onMat.turnSplit(0);
  const handTurns = Math.max(0, split.turns - split.autoTurns);
  const controllers = watchControllers(saved.setup.difficulty ?? "certified");
  const control = [...(saved.control ?? []), { at: saved.decisions.length, seat: 0, controller: controllers[0] }];
  const session = EngineSession.restore({ format: 2, setup: { ...saved.setup, humanSeats: [0], controllers }, decisions: saved.decisions, control, ...(saved.watched ? { watched: saved.watched } : {}) });
  if (!session) return null;
  const game = session.game as EngineGame & { reason: string; events: ReelEvent[] };
  const before: HandedBack = { at: saved.decisions.length, control: saved.control, watched: saved.watched };
  return { session, game, fromEvent: game.events.length, round: game.round, handTurns, before };
}

/** The receipt of a handed-back bout: the turns played by hand are the player's, the rest Auto's, watched at `watch`. */
export function handBackReceipt(session: EngineSession, game: EngineGame, handTurns: number, watch: WatchRecord = {}): AutoReceipt | null {
  const receipt = autoReceipt(session, game, "watched", watch);
  if (!receipt?.control || !handTurns) return receipt;
  const turns = Math.max(receipt.control.turns, handTurns + 1);
  const autoTurns = turns - handTurns;
  const { watchedSpeeds, unwatchedTurns } = receipt.control as { watchedSpeeds?: Record<string, number>; unwatchedTurns?: number };
  const capped = (count: number) => Math.min(count, autoTurns);
  return { ...receipt, control: { turns, autoTurns, ...(unwatchedTurns ? { unwatchedTurns: capped(unwatchedTurns) } : {}), ...(watchedSpeeds ? { watchedSpeeds: Object.fromEntries(Object.entries(watchedSpeeds).map(([speed, count]) => [speed, capped(count)])) } : {}) } };
}
