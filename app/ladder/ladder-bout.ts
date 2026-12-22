// One Corporate Ladder bout played wholly by the computer: the one-tap auto-battle and every bout auto-continue plays
// on Standing Orders (app/ladder/ladder-orders.ts). Your seat is your agent: your Auto style (content/auto-styles.json) on
// its Ladder habits, never peeking at the opponent's hand; the opponent plays at its floor's difficulty. The bout is told as a story and kept
// as a reel of beats (app/mat/bout-reel.ts) for the Watch view. Framework-free and seeded: the same run, stop and table
// always play the same bout, so a run on orders replays exactly. The page hands in the table and the fighters' names,
// so this module never reads the browser.
import { cutAt } from "../../engine/bout/control.mjs";
import { cutForEvent, recordTape } from "../../engine/bout/tape.mjs";
import { computerController } from "../../engine/seat-control.mjs";
import { AUTO_STYLES, autoStyleById, ladderHabitsOf, watcherSpec } from "../mat/auto-styles.ts";
import { autoBoutReceipt } from "../mat/auto-bout-filing.ts";
import { matchIdFor, type MatchReceipt } from "../career/career.ts";
import { EngineSession, type Controller, type PolicySpec, type SavedSession } from "../mat/engine-session.ts";
import { CAMPAIGN_REEL_RULES } from "../mat/campaign-reel-save.ts";
import type { Tape } from "../mat/auto-bout-host.ts";
import { boutSetup, cardName, currentStop, FLOORS, halfFloorFor, type FieldRun } from "./ladder-run.ts";
import { boutStory, type BoutStory, type StoryEvent } from "./ladder-bout-lines.ts";
import { reelBeats, type HpSnapshot, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";
import { watchForFinishChance, type FinishChance } from "./ladder-finish-chance.ts";

/** What the bout reel plays back; `finish`: the first turn of yours with a knockout on the table, when asked for. */
export type Reel = { beats: ReelBeat[]; start: [number, number]; maxHp: [number, number]; ids: [string, string]; place: string; finish?: FinishChance | null };
export type SessionTable = ConstructorParameters<typeof EngineSession>[0]["table"];

/** Your seat's judgement: your agent in an Auto style by id (the styles' default when none), on its Ladder habits. */
const yourSpec = (styleId: string | null): PolicySpec => watcherSpec("ladder", ladderHabitsOf(autoStyleById(styleId ?? AUTO_STYLES.default)));

export type AutoBout = ReturnType<typeof autoBattle>;

/**
 * Play the run's current bout on the engine with the computer on both seats. `style`: your seat's Auto style id (the
 * one-tap auto-battle passes the player's own; null: the styles' default). `names`: the fighters' short names, for the story.
 * `finishChance`: also note the first turn of yours with a knockout on the table ("Finish it"); off, nothing is searched.
 * `finishLimit`: the lines each of its searches may try (fewer on a phone, so the bout never stalls there).
 */
export function autoBattle(run: FieldRun, { table, style = null, names, finishChance = false, finishLimit }: { table: SessionTable; style?: string | null; names: (catalogId: string) => string; finishChance?: boolean; finishLimit?: number }) {
  const setup = boutSetup(run);
  const controllers = [computerController(yourSpec(style)), computerController({ level: setup.difficulty })] as Controller[];
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], controllers, rulesVersion: CAMPAIGN_REEL_RULES, table, difficulty: setup.difficulty, position: setup.position, event: setup.event });
  const game = session.game as unknown as { winner: number | null; reason: string; round: number; players: { hp: number; maxHp: number }[]; events: StoryEvent[] & ReelEvent[] };
  // HP after every step (a step stops at each visible beat), so the reel can show HP as the bout unfolds.
  const hpNow = (): [number, number] => [game.players[0].hp, game.players[1].hp];
  const start = hpNow();
  const snapshots: HpSnapshot[] = [];
  // The recorder only listens: the bout's decisions are the same with or without it. Take over cuts on it.
  const tape = recordTape(session) as Tape;
  const finish = finishChance ? watchForFinishChance(session as never, matchIdFor(session.setup), { limit: finishLimit }) : () => null;
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) { session.stepBots(200); snapshots.push({ events: game.events.length, hp: hpNow() }); }
  const ids: [string, string] = [setup.fighterId, setup.opponentId];
  // A forged card in the Market is named from the run's Forge Five; every other card from the catalog.
  const forgedName = new Map((run.forge?.specs ?? []).map((spec) => [spec.catalogId, spec.name]));
  const nameOf = (catalogId: string) => forgedName.get(catalogId) ?? cardName(catalogId);
  // A half floor's bout (a grudge match) is placed on it: "The Toner Annex, Floor 2½".
  const half = halfFloorFor(run);
  const floor = currentStop(run)!.floor;
  const place = half ? `${half.name}, Floor ${half.number}` : `${FLOORS[floor].name}, Floor ${floor + 1}`;
  const story: BoutStory = boutStory({ events: game.events, ids, names: [names(ids[0]), names(ids[1])], cardName: nameOf, place, winner: game.winner, reason: game.reason, seed: setup.seed });
  const reel: Reel = { beats: reelBeats({ events: game.events, snapshots, start, winner: game.winner, reason: game.reason }), start, maxHp: [game.players[0].maxHp, game.players[1].maxHp], ids, place, finish: finish() };
  const agent = autoStyleById(style ?? AUTO_STYLES.default).id;
  return { session, tape, agent, setup, won: game.winner === 0, hpAfter: game.players[0].hp, opponentHpAfter: Math.max(0, game.players[1].hp), rounds: game.round, story, reel, receipt: autoBoutReceipt(session, { source: "ladder" }) as Omit<MatchReceipt, "day" | "at"> | null };
}

/**
 * Take over mid-bout on the reel (docs/auto-play.md §4): the bout cut where the beat on screen happened, your seat
 * yours from there. The decisions before the cut stay your agent's (filed as Auto turns under your Auto style), so the
 * mat pays the bout pro rata and files it into the run with the bout's own event, like a bout fought by hand.
 */
export function takeOverSave(bout: Pick<AutoBout, "session" | "tape" | "agent">, eventIndex: number): SavedSession {
  const watched = bout.session.save();
  const starts = watched.setup.controllers ?? [];
  const yours = { ...watched, format: 2, setup: { ...watched.setup, humanSeats: [0], controllers: [{ kind: "auto", style: bout.agent }, starts[1] ?? null] } } as SavedSession;
  return cutAt(yours, cutForEvent(bout.tape, eventIndex), 0) as SavedSession;
}
