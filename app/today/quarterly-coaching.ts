// The Quarterly Review as a coached auto-battle (owner decision 185). Your agent fights the Regional Manager on its
// own; at the start of every few rounds the bout pauses for a coaching call, a game plan from
// content/quarterly-review.json that changes how your agent fights until the next call (engine/bots/difficulty.mjs
// coachedPolicy). The week's seed plus the calls decide the bout, so the same calls always give the same bout.
// Pure: no React, no storage. The page plays each stretch back with the bout reel.
import { coachedPolicy, difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { EngineSession, type BotPolicy, type SessionSetup } from "../mat/engine-session.ts";
import { reelBeats, type HpSnapshot, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";
import { REVIEW } from "./quarterly-review.ts";

type GamePlan = { id: string; name: string; call: string; habits: Record<string, unknown> };
export const COACHING = REVIEW.coaching;
export const PLANS = COACHING.plans as GamePlan[];
export const planById = (id: string) => PLANS.find((plan) => plan.id === id) ?? PLANS[0];

/** The rounds at whose start the bout pauses for a call. */
export const callRounds = () => Array.from({ length: COACHING.calls }, (_, index) => COACHING.firstRound + index * COACHING.every);

type Seat = { hp: number; maxHp: number };
type Game = { winner: number | null; reason: string; round: number; players: Seat[]; events: ReelEvent[]; pendingChoice?: { playerId: number } | null; activePlayer: number };
/** A stretch of the bout: its beats to play back, and where the bout stands at its end. */
export type Stretch = { beats: ReelBeat[]; done: boolean; round: number; damage: number; hp: [number, number] };

export class CoachedBout {
  readonly session: EngineSession;
  readonly plans: string[] = [];
  private mine: BotPolicy;
  private readonly breaks = callRounds();
  private readonly snapshots: HpSnapshot[] = [];
  private shown = 0;

  constructor(setup: Omit<SessionSetup, "humanSeats" | "rulesVersion">) {
    this.mine = coachedPolicy("master", planById(COACHING.opening).habits) as BotPolicy;
    const theirs = difficultyPolicy(setup.difficulty ?? REVIEW.difficulty) as BotPolicy;
    const seatOf = (game: Game) => game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer;
    const policy: BotPolicy = {
      chooseAction: (game, legal) => (seatOf(game as unknown as Game) === 0 ? this.mine : theirs).chooseAction(game, legal),
      chooseChoice: (game, pending) => ((pending as unknown as { playerId: number }).playerId === 0 ? this.mine : theirs).chooseChoice(game, pending),
    };
    this.session = new EngineSession({ ...setup, humanSeats: [], rulesVersion: "quarterly-review" }, policy);
    this.plans.push(COACHING.opening);
  }

  private get game() { return this.session.game as unknown as Game; }
  private hp(): [number, number] { return [this.game.players[0].hp, this.game.players[1].hp]; }
  get done() { return this.game.winner !== null; }
  /** Damage dealt to the Regional Manager so far: the score. */
  get damage() { const boss = this.game.players[1]; return Math.max(0, boss.maxHp - boss.hp); }
  /** The plan your agent is following now. */
  get plan() { return this.plans.at(-1)!; }

  /** Follow `planId` (a call) from here on. The opening stretch uses the opening plan. */
  coach(planId: string) {
    const plan = planById(planId);
    this.mine = coachedPolicy("master", plan.habits) as BotPolicy;
    this.plans.push(plan.id);
  }

  /** Play on until the next call or the end, and return that stretch's beats. */
  playStretch(): Stretch {
    const from = this.shown;
    const start = this.snapshots.at(-1)?.hp ?? this.hp();
    const next = this.breaks.find((round) => round > this.game.round);
    for (let guard = 0; guard < 3000 && !this.done; guard += 1) {
      this.session.stepBots(200);
      this.snapshots.push({ events: this.game.events.length, hp: this.hp() });
      if (next !== undefined && this.game.round >= next) break;
    }
    this.shown = this.game.events.length;
    const events = this.game.events.slice(from);
    const snapshots = this.snapshots.filter((snapshot) => snapshot.events > from).map((snapshot) => ({ events: snapshot.events - from, hp: snapshot.hp }));
    const beats = reelBeats({ events, snapshots, start, winner: this.game.winner, reason: this.game.reason, ongoing: !this.done });
    return { beats, done: this.done, round: this.game.round, damage: this.damage, hp: this.hp() };
  }
}
