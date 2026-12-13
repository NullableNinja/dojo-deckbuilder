// The Quarterly Review as a coached auto-battle (owner decision 185). Your agent fights the Regional Manager on its
// own; at the start of every few rounds the bout pauses for a coaching call, a game plan from
// content/quarterly-review.json that changes how your agent fights until the next call. A call is a control entry
// `auto { style, plan }` on your agent's seat (docs/auto-play.md §2), so the bout is setup + decisions + control log
// like every other bout, and its save alone replays it. The week's seed plus the calls decide the bout, so the same
// calls always give the same bout. Take over cuts the bout at the beat on screen and hands your seat to you (the one
// contract, app/mat/auto-bout-host.ts takeOverAt): the week's score then counts as played by hand, and coaching ends
// at the cut. Pure: no React, no storage. The page plays each stretch back with the bout reel.
//
// The weekly raid (docs/quarterly-review-v2.md) is the same loop on a one-stage Boss Blitz under Boss rules revision 2:
// its own call rounds (content/quarterly-raid.json `coaching`), and a pause for a call whenever the raid Boss enters a
// new phase, where the phase's own plan joins the standing ones.
import { autoController, computerController } from "../../engine/seat-control.mjs";
import { recordTape } from "../../engine/bout/tape.mjs";
import { EngineSession, type Controller, type SavedSession, type SessionSetup } from "../mat/engine-session.ts";
import { takeOverAt, type Tape } from "../mat/auto-bout-host.ts";
import { autoStyleById } from "../mat/auto-styles.ts";
import { reelBeats, type HpSnapshot, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";
import { COACHING, planById } from "./quarterly-plans.ts";
import { REVIEW } from "./quarterly-review.ts";

export { COACHING, PLANS, planById } from "./quarterly-plans.ts";

/** When the bout pauses for a call: from `firstRound`, every `every` rounds, at most `calls` times. */
export type CallRules = { firstRound: number; every: number; calls: number };

/** The rounds at whose start the bout pauses for a call. */
export const callRounds = (rules: CallRules = COACHING) => Array.from({ length: rules.calls }, (_, index) => rules.firstRound + index * rules.every);

type Seat = { hp: number; maxHp: number; isBoss?: boolean };
type Game = { winner: number | null; reason: string; round: number; players: Seat[]; events: ReelEvent[]; v2?: { phase: number } | null };
/** A stretch of the bout: its beats to play back, and where the bout stands at its end (the raid phase: reviewPhase). */
export type Stretch = { beats: ReelBeat[]; done: boolean; round: number; damage: number; hp: [number, number] };

/**
 * A coached review in progress. `session`: the bout (the calls are in its control log). `tape`: one record per
 * decision, so Take over cuts at the beat on screen by lookup. `calls`: the calls in the order the coach made them (a
 * call repeating the plan in force changes no controller, so the log holds only the changes). `snapshots` and `shown`:
 * the reel's bookkeeping, how far the bout has been played back. `rules`: its call rounds. `phase`: the raid Boss's
 * phase the coach last saw (-1 outside a raid).
 */
export type CoachedReview = { session: EngineSession; tape: Tape; calls: string[]; snapshots: HpSnapshot[]; shown: number; rules: CallRules; phase: number };

/** Your agent following a coaching call: an Auto controller with the plan (app/today/quarterly-plans.ts resolves it). */
const agent = (planId: string) => autoController(autoStyleById(undefined).id, planById(planId).id) as Controller;

const gameOf = (review: CoachedReview) => review.session.game as unknown as Game;
/** The seat that is scored: the Boss's seat in a raid, the Manager's (seat 1) in the classic review. */
const bossSeat = (game: Game) => game.players.find((seat) => seat.isBoss) ?? game.players[1];
const hpOf = (game: Game): [number, number] => [game.players[0].hp, bossSeat(game).hp];
/** The raid Boss's phase now, or -1 when the bout is not a raid. */
const phaseOf = (game: Game) => game.v2?.phase ?? -1;

/** A new coached review: your agent on the opening plan against the Regional Manager (or the raid Boss). */
export function startReview(setup: Omit<SessionSetup, "humanSeats" | "rulesVersion" | "controllers">, rules: CallRules = COACHING): CoachedReview {
  const controllers = [agent(COACHING.opening), computerController({ level: setup.difficulty ?? REVIEW.difficulty })] as Controller[];
  const session = new EngineSession({ ...setup, humanSeats: [], controllers, rulesVersion: "quarterly-review" });
  const coached: CoachedReview = { session, tape: recordTape(session) as Tape, calls: [COACHING.opening], snapshots: [], shown: 0, rules, phase: -1 };
  coached.phase = phaseOf(gameOf(coached));
  return coached;
}

export const reviewDone = (review: CoachedReview) => gameOf(review).winner !== null;
/** Damage dealt to the Regional Manager (or the raid Boss's core) so far: the score. */
export function reviewDamage(review: CoachedReview) { const boss = bossSeat(gameOf(review)); return Math.max(0, boss.maxHp - boss.hp); }
/** The plan your agent is following now. */
export const currentPlan = (review: CoachedReview) => review.calls.at(-1)!;
/** The raid Boss's phase now (-1 outside a raid). */
export const reviewPhase = (review: CoachedReview) => phaseOf(gameOf(review));

/** A coaching call: your agent follows `planId` from the next decision on (a control entry, nothing else changes). */
export function coach(review: CoachedReview, planId: string) {
  const plan = planById(planId);
  review.session.steer(0, agent(plan.id));
  review.calls.push(plan.id);
}

/** Play on until the next call (its round, or a raid Boss's new phase) or the end, and return that stretch's beats. */
export function playStretch(review: CoachedReview): Stretch {
  const game = gameOf(review);
  const from = review.shown;
  const start = review.snapshots.at(-1)?.hp ?? hpOf(game);
  const next = callRounds(review.rules).find((round) => round > game.round);
  for (let guard = 0; guard < 3000 && !reviewDone(review); guard += 1) {
    review.session.stepBots(200);
    review.snapshots.push({ events: game.events.length, hp: hpOf(game) });
    if (next !== undefined && game.round >= next) break;
    if (phaseOf(game) > review.phase) break;
  }
  review.phase = phaseOf(game);
  review.shown = game.events.length;
  const events = game.events.slice(from);
  const snapshots = review.snapshots.filter((snapshot) => snapshot.events > from).map((snapshot) => ({ events: snapshot.events - from, hp: snapshot.hp }));
  const done = reviewDone(review);
  const beats = reelBeats({ events, snapshots, start, winner: game.winner, reason: game.reason, ongoing: !done });
  return { beats, done, round: game.round, damage: reviewDamage(review), hp: hpOf(game) };
}

/**
 * Take over at the beat on screen (`eventIndex`, the game's event number; -1 before the first; null at a call's pause,
 * where the bout has been played exactly as far as the reel has shown): the save cut there, your seat played by you
 * from the cut, filed under the week's review event like an attempt fought on the mat. Earlier calls stay in the log,
 * so the ledger still names who played before the cut. Coaching ends at the cut: no call follows it, and the mat
 * offers no Auto, so nothing can hand the seat back to a plan.
 */
export function takeOverReview(review: CoachedReview, eventIndex: number | null, week: string): SavedSession {
  const tape = eventIndex === null ? null : review.tape;
  const saved = takeOverAt(review.session, { tape, eventIndex: eventIndex ?? -1, seat: 0, event: { kind: "weekly", id: week } });
  return { ...saved, setup: { ...saved.setup, auto: { allowed: false } } };
}
