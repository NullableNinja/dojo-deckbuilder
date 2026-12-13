// The Office Pool's bouts on the engine (app/home/office-pool.ts says who meets): each one a seeded engine match with the
// computer on both seats, kept as a reel of beats for the shared bout reel (app/mat/bout-reel.ts) and, for the Final, the
// highlights the K.O. poster prints. Framework-free and seeded: the same week plays the same bouts for every agent.
// Loaded only when a round is settled or a bout is watched, so Home does not carry the engine.
import { computerController } from "../../engine/seat-control.mjs";
import { EngineSession, type Controller, type SessionSetup } from "../mat/engine-session.ts";
import { withEdition } from "../play/editions.ts";
import { reelBeats, type HpSnapshot, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";
import { boutSeed, entrantsFor, pairsOf, type Bracket, type PoolWeek } from "./office-pool.ts";

/** The pool's judgement on both seats: the Bulletin's Incident is played at Certified. */
const LEVEL = "certified";
type Table = { tempo: boolean; locations: boolean; balancedMarket: boolean; houseRules: string[] };

export type PoolBout = { ids: [string, string]; winner: string; beats: ReelBeat[]; start: [number, number]; maxHp: [number, number] };

/** One bout of the pool, played to its end. `table`: the week's Incident table (app/home/bulletin.ts). */
export function playPoolBout(pool: PoolWeek, round: number, match: number, ids: [string, string], table: Table): PoolBout {
  const controllers = [computerController({ level: LEVEL }), computerController({ level: LEVEL })] as Controller[];
  const setup = { mode: "quick-duel", seed: boutSeed(pool, round, match), fighters: ids, humanSeats: [], controllers, rulesVersion: "office-pool", table: withEdition({ ...table, cardPool: null }, "second-printing"), difficulty: LEVEL, edition: "second-printing" } as unknown as SessionSetup;
  const session = new EngineSession(setup);
  const game = session.game as unknown as { winner: number | null; reason: string; players: { hp: number; maxHp: number }[]; events: ReelEvent[] };
  const hpNow = (): [number, number] => [game.players[0].hp, game.players[1].hp];
  const start = hpNow();
  const snapshots: HpSnapshot[] = [];
  for (let guard = 0; guard < 3000 && game.winner === null; guard += 1) {
    const before = game.events.length;
    session.stepBots(200);
    snapshots.push({ events: game.events.length, hp: hpNow() });
    if (game.events.length === before && session.waitingOn() === null) break;
  }
  // A bout the engine could not finish (it never should) goes to whoever has more HP left, then to the first seat.
  const seat = game.winner ?? (game.players[1].hp > game.players[0].hp ? 1 : 0);
  const beats = reelBeats({ events: game.events, snapshots, start, winner: seat, reason: game.reason });
  return { ids, winner: ids[seat], beats, start, maxHp: [game.players[0].maxHp, game.players[1].maxHp] };
}

/** Play every bout of `round` and return the results with that round filled in, plus the bouts for the reel. */
export function settleRound(pool: PoolWeek, results: Bracket, round: number, table: Table): { results: Bracket; bouts: PoolBout[] } {
  const bouts = pairsOf(entrantsFor(round, pool.field, results)).map(([a, b], match) => playPoolBout(pool, round, match, [a!, b!], table));
  const next = results.map((list, index) => (index === round ? bouts.map((bout) => bout.winner) : [...list]));
  return { results: next, bouts };
}

/** A bout already settled, played again for the reel (the same seed plays the same bout). */
export function replayBout(pool: PoolWeek, results: Bracket, round: number, match: number, table: Table): PoolBout {
  const [a, b] = pairsOf(entrantsFor(round, pool.field, results))[match];
  return playPoolBout(pool, round, match, [a!, b!], table);
}
