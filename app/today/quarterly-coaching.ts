// The Quarterly Review as a coached auto-battle (owner decision 185). Your agent fights the Regional Manager on its
// own; at the start of every few rounds the bout pauses for a coaching call, a game plan from
// content/quarterly-review.json that changes how your agent fights until the next call. A call is a control entry
// `auto { style, plan }` on your agent's seat (docs/auto-play.md §2), so the bout is setup + decisions + control log
// like every other bout, and its save alone replays it. The week's seed plus the calls decide the bout, so the same
// calls always give the same bout. Take over cuts the bout at the beat on screen and hands your seat to you (the one
// contract, app/mat/auto-bout-host.ts takeOverAt): the week's score then counts as played by hand, and coaching ends
// at the cut. Pure: no React, no storage. The page plays each stretch back with the bout reel.
import { autoController, computerController } from "../../engine/seat-control.mjs";
import { recordTape } from "../../engine/bout/tape.mjs";
import { EngineSession, type Controller, type SavedSession, type SessionSetup } from "../mat/engine-session.ts";
import { takeOverAt, type Tape } from "../mat/auto-bout-host.ts";
import { autoStyleById } from "../mat/auto-styles.ts";
import { reelBeats, type HpSnapshot, type ReelArena, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";
import { COACHING, planById } from "./quarterly-plans.ts";
import { REVIEW } from "./quarterly-review.ts";

export { COACHING, PLANS, planById } from "./quarterly-plans.ts";

/** The rounds at whose start the bout pauses for a call. */
export const callRounds = () => Array.from({ length: COACHING.calls }, (_, index) => COACHING.firstRound + index * COACHING.every);

type Seat = { hp: number; maxHp: number };
type Game = { winner: number | null; reason: string; round: number; players: Seat[]; events: ReelEvent[] };
/** A stretch of the bout: its beats to play back, and where the bout stands at its end. */
export type Stretch = { beats: ReelBeat[]; done: boolean; round: number; damage: number; hp: [number, number] };

/**
 * A coached review in progress. `session`: the bout (the calls are in its control log). `tape`: one record per
 * decision, so Take over cuts at the beat on screen by lookup. `calls`: the calls in the order the coach made them (a
 * call repeating the plan in force changes no controller, so the log holds only the changes). `snapshots` and `shown`:
 * the reel's bookkeeping, how far the bout has been played back.
 */
export type CoachedReview = { session: EngineSession; tape: Tape; calls: string[]; snapshots: HpSnapshot[]; shown: number };

/** Your agent following a coaching call: an Auto controller with the plan (app/today/quarterly-plans.ts resolves it). */
const agent = (planId: string) => autoController(autoStyleById(undefined).id, planById(planId).id) as Controller;

const gameOf = (review: CoachedReview) => review.session.game as unknown as Game;
const hpOf = (game: Game): [number, number] => [game.players[0].hp, game.players[1].hp];

/** A new coached review: your agent on the opening plan against the Regional Manager at the review's difficulty. */
export function startReview(setup: Omit<SessionSetup, "humanSeats" | "rulesVersion" | "controllers">): CoachedReview {
  const controllers = [agent(COACHING.opening), computerController({ level: setup.difficulty ?? REVIEW.difficulty })] as Controller[];
  const session = new EngineSession({ ...setup, humanSeats: [], controllers, rulesVersion: "quarterly-review" });
  return { session, tape: recordTape(session) as Tape, calls: [COACHING.opening], snapshots: [], shown: 0 };
}

export const reviewDone = (review: CoachedReview) => gameOf(review).winner !== null;
/** Damage dealt to the Regional Manager so far: the score. */
export function reviewDamage(review: CoachedReview) { const boss = gameOf(review).players[1]; return Math.max(0, boss.maxHp - boss.hp); }
/** The plan your agent is following now. */
export const currentPlan = (review: CoachedReview) => review.calls.at(-1)!;

/** A coaching call: your agent follows `planId` from the next decision on (a control entry, nothing else changes). */
export function coach(review: CoachedReview, planId: string) {
  const plan = planById(planId);
  review.session.steer(0, agent(plan.id));
  review.calls.push(plan.id);
}

/** Play on until the next call or the end, and return that stretch's beats (event indices count from `review.shown` before the call). */
export function playStretch(review: CoachedReview): Stretch {
  const game = gameOf(review);
  const from = review.shown;
  const start = review.snapshots.at(-1)?.hp ?? hpOf(game);
  const startArena: ReelArena = [review.session.game.players[0].arena, review.session.game.players[1].arena];
  const next = callRounds().find((round) => round > game.round);
  for (let guard = 0; guard < 3000 && !reviewDone(review); guard += 1) {
    review.session.stepBots(200);
    review.snapshots.push({ events: game.events.length, hp: hpOf(game) });
    if (next !== undefined && game.round >= next) break;
  }
  review.shown = game.events.length;
  const events = game.events.slice(from);
  const snapshots = review.snapshots.filter((snapshot) => snapshot.events > from).map((snapshot) => ({ events: snapshot.events - from, hp: snapshot.hp }));
  const done = reviewDone(review);
  const beats = reelBeats({ events, snapshots, start, winner: game.winner, reason: game.reason, ongoing: !done, startArena });
  return { beats, done, round: game.round, damage: reviewDamage(review), hp: hpOf(game) };
}

/**
 * Take over at the beat on screen (`eventIndex`, the game's event number; -1 before the first; null at a call's pause,
 * where the bout has been played exactly as far as the reel has shown): the save cut there, your seat played by you
 * from the cut, filed under the week's review event like an attempt fought on the mat. Earlier calls stay in the log,
 * so the ledger still names who played before the cut. Coaching ends at the cut: no call follows it, and the mat
 * offers no Auto, so nothing can hand the seat back to a plan.
 */
export function takeOverReview(review: CoachedReview, eventIndex: number | null, week: string, attemptId?: string): SavedSession {
  const tape = eventIndex === null ? null : review.tape;
  const saved = takeOverAt(review.session, { tape, eventIndex: eventIndex ?? -1, seat: 0, event: { kind: "weekly", id: week, ...(attemptId ? { attemptId } : {}) } });
  return { ...saved, setup: { ...saved.setup, auto: { allowed: false } } };
}
