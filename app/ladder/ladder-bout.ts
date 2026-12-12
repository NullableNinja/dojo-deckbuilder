// One Corporate Ladder bout played wholly by the computer: the one-tap auto-battle and every bout auto-continue plays
// on Standing Orders (app/ladder/ladder-orders.ts). Your seat plays in your Auto style (content/auto-styles.json) or, for the
// one-tap auto-battle, at Master; the opponent plays at its floor's difficulty. The bout is told as a story and kept
// as a reel of beats (app/mat/bout-reel.ts) for the Watch view. Framework-free and seeded: the same run, stop and table
// always play the same bout, so a run on orders replays exactly. The page hands in the table and the fighters' names,
// so this module never reads the browser.
import { coachedPolicy, difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { AUTO_STYLES, autoStyleById, ladderHabitsOf } from "../mat/auto-styles.ts";
import { matchReceipt } from "../career/career-match.ts";
import type { MatchReceipt } from "../career/career.ts";
import { EngineSession, type BotPolicy } from "../mat/engine-session.ts";
import { boutSetup, cardName, currentStop, FLOORS, halfFloorFor, type FieldRun } from "./ladder-run.ts";
import { boutStory, type BoutStory, type StoryEvent } from "./ladder-bout-lines.ts";
import { reelBeats, type HpSnapshot, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";

/** What the bout reel plays back. */
export type Reel = { beats: ReelBeat[]; start: [number, number]; maxHp: [number, number]; ids: [string, string]; place: string };
export type SessionTable = ConstructorParameters<typeof EngineSession>[0]["table"];

/** Your seat follows `mine`; the opponent's seat follows `theirs`. */
function seatPolicy(mine: BotPolicy, theirs: BotPolicy): BotPolicy {
  const seatOf = (game: { pendingChoice?: { playerId: number } | null; activePlayer: number }) => game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer;
  return {
    chooseAction: (game, legal) => (seatOf(game as never) === 0 ? mine : theirs).chooseAction(game, legal),
    chooseChoice: (game, pending) => ((pending as { playerId: number }).playerId === 0 ? mine : theirs).chooseChoice(game, pending),
  };
}

/** Your seat's judgement: an Auto style by id, on its Ladder habits (Standing Orders' "Fight on Auto in my style"), or Master when none. */
function yourPolicy(styleId: string | null): BotPolicy {
  if (!styleId) return difficultyPolicy("master") as BotPolicy;
  return coachedPolicy(AUTO_STYLES.base, ladderHabitsOf(autoStyleById(styleId)), { peeksAtHand: AUTO_STYLES.peeksAtHand }) as BotPolicy;
}

export type AutoBout = ReturnType<typeof autoBattle>;

/**
 * Play the run's current bout on the engine with the computer on both seats. `style`: your seat's Auto style id, or
 * null for Master (the one-tap auto-battle). `names`: the fighters' short names, for the story.
 */
export function autoBattle(run: FieldRun, { table, style = null, names }: { table: SessionTable; style?: string | null; names: (catalogId: string) => string }) {
  const setup = boutSetup(run);
  const policy = seatPolicy(yourPolicy(style), difficultyPolicy(setup.difficulty) as BotPolicy);
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "field-test", table, difficulty: setup.difficulty, position: setup.position, event: setup.event }, policy);
  const game = session.game as unknown as { winner: number | null; reason: string; round: number; players: { hp: number; maxHp: number }[]; events: StoryEvent[] & ReelEvent[] };
  // HP after every step (a step stops at each visible beat), so the reel can show HP as the bout unfolds.
  const hpNow = (): [number, number] => [game.players[0].hp, game.players[1].hp];
  const start = hpNow();
  const snapshots: HpSnapshot[] = [];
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
  const reel: Reel = { beats: reelBeats({ events: game.events, snapshots, start, winner: game.winner, reason: game.reason }), start, maxHp: [game.players[0].maxHp, game.players[1].maxHp], ids, place };
  return { session, setup, won: game.winner === 0, hpAfter: game.players[0].hp, opponentHpAfter: Math.max(0, game.players[1].hp), rounds: game.round, story, reel, receipt: matchReceipt(session, { auto: true }) as Omit<MatchReceipt, "day" | "at"> | null };
}
