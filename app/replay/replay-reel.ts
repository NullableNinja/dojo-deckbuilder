// Instant Replay as a bout reel (owner, Dec 6): a finished one-on-one match, replayed in the engine from its setup and
// decisions, becomes the same beats a Corporate Ladder auto-battle plays, with the fighters' banter before the bell
// and after the finish (app/mat/fighter-voices.ts) and the announcers' calls on some of the big moments
// (app/mat/commentary.ts). Read from the match's tape (app/replay/replay-tape.ts). Pure and deterministic: the same
// saved match always gives the same reel.
import type { EngineEvent, SavedSession } from "../mat/engine-session.ts";
import { reelBeats, type HpSnapshot, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";
import { replayTape } from "./replay-tape.ts";
import { commentaryFor, type CommentaryLine } from "../mat/commentary.ts";
import { faceOff, voiceLine } from "../mat/fighter-voices.ts";
import { sessionCardName } from "../mat/session-card-name.ts";

/** Each side's line, left then right; null when that fighter says nothing. */
export type ReelTalk = [string | null, string | null];
type ReelFighter = { card: { catalogId: string; name: string }; name: string; maxHp: number };
/** A one-on-one match as a bout reel: its beats, the fighters, their banter and some of the announcers' calls.
 * `cardName` names a card as the match's own printing dealt it (a Second Printing match reuses First Printing IDs). */
export type Reel = { beats: ReelBeat[]; start: [number, number]; fighters: [ReelFighter, ReelFighter]; opening: ReelTalk; closing: ReelTalk; calls: Record<number, CommentaryLine[]>; cardName: (catalogId: string) => string };
/** At most this share of strikes get a call, and never two beats in a row: the big moments, not a running commentary. */
const CALL_GAP = 3;
export function buildReel(saved: SavedSession): Reel | null {
  const played = replayTape(saved);
  if (!played || played.game.players.length !== 2) return null;
  const { game, tape } = played;
  const hp = (seats: number[]): [number, number] => [Math.max(0, seats[0]), Math.max(0, seats[1])];
  const start = hp(tape.start.hp);
  const snapshots: HpSnapshot[] = tape.records.map((record) => ({ events: record.eventsAfter, hp: hp(record.hp) }));
  if (game.winner === null) return null;
  const events = game.events as unknown as ReelEvent[];
  const beats = reelBeats({ events, snapshots, start, winner: game.winner, reason: String((game as unknown as { reason?: string }).reason ?? "knockout"), includeBlocked: true, fold: false });
  const ids = game.players.map((seat) => seat.character.catalogId ?? "") as [string, string];
  const fighters = game.players.map((seat) => ({ card: seat.character as unknown as ReelFighter["card"], name: seat.character.name.split(",")[0], maxHp: seat.maxHp })) as Reel["fighters"];
  const cardName = (catalogId: unknown) => typeof catalogId === "string" ? sessionCardName(game, catalogId) : "a card";
  const names = { fighter: (seat: unknown) => typeof seat === "number" ? game.players[seat]?.character.name ?? "A fighter" : "A fighter", card: cardName, hp: (seat: unknown) => typeof seat === "number" ? game.players[seat]?.hp ?? 0 : 0 };
  // Calls on the big moments only: heavy hits, reversals and promotions, spaced out; and the finish.
  const calls: Record<number, CommentaryLine[]> = {};
  let exchange = -1;
  let lastCall = -CALL_GAP;
  beats.forEach((beat, index) => {
    if (beat.kind !== "attack" && beat.kind !== "promotion") return;
    exchange += 1;
    const big = beat.kind === "promotion" || (beat.kind === "attack" && (beat.damage >= 5 || beat.reversal));
    if (!big || exchange - lastCall < CALL_GAP) return;
    const lines = commentaryFor(events.slice(beat.at, beat.at + 1) as EngineEvent[], beat.at, names).slice(0, 2);
    if (lines.length) { calls[index] = lines; lastCall = exchange; }
  });
  const lastAt = [...beats].reverse().find((beat) => beat.kind === "attack" || beat.kind === "promotion");
  const ending = commentaryFor(events.slice((lastAt?.at ?? -1) + 1) as EngineEvent[], (lastAt?.at ?? -1) + 1, names).slice(0, 2);
  if (ending.length) calls[beats.length - 1] = ending;
  const words = faceOff(ids[0], ids[1], saved.setup.seed);
  const winner = game.winner;
  const closing: ReelTalk = [voiceLine(ids[0], winner === 0 ? "win" : "lose", saved.setup.seed), voiceLine(ids[1], winner === 1 ? "win" : "lose", saved.setup.seed >>> 2)];
  return { beats, start, fighters, opening: [words.left, words.right], closing, calls, cardName };
}

