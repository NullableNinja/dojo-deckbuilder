// Instant Replay as a bout reel (owner, Dec 6): a finished one-on-one match, replayed in the engine from its setup and
// decisions, becomes the same beats a Corporate Ladder auto-battle plays, with the fighters' banter before the bell
// and after the finish (app/mat/fighter-voices.ts) and the announcers' calls on some of the big moments
// (app/mat/commentary.ts). Pure and deterministic: the same saved match always gives the same reel.
import { EngineSession, type EngineEvent, type SavedSession } from "../mat/engine-session.ts";
import { reelBeats, type HpSnapshot, type ReelBeat, type ReelEvent } from "../mat/bout-reel.ts";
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
  const session = EngineSession.restore({ ...saved, decisions: [] });
  if (!session || session.game.players.length !== 2) return null;
  const { game } = session;
  const hp = (): [number, number] => [Math.max(0, game.players[0].hp), Math.max(0, game.players[1].hp)];
  const start = hp();
  const snapshots: HpSnapshot[] = [];
  for (const decision of saved.decisions) {
    if (!(decision.kind === "choice" ? session.choose(decision.optionId) : session.act(decision.action))) return null;
    snapshots.push({ events: game.events.length, hp: hp() });
  }
  if (game.winner === null) return null;
  const events = game.events as unknown as ReelEvent[];
  const beats = reelBeats({ events, snapshots, start, winner: game.winner, reason: String((game as unknown as { reason?: string }).reason ?? "knockout") });
  const ids = game.players.map((seat) => seat.character.catalogId ?? "") as [string, string];
  const fighters = game.players.map((seat) => ({ card: seat.character as unknown as ReelFighter["card"], name: seat.character.name.split(",")[0], maxHp: seat.maxHp })) as Reel["fighters"];
  const cardName = (catalogId: unknown) => typeof catalogId === "string" ? sessionCardName(game, catalogId) : "a card";
  const names = { fighter: (seat: unknown) => typeof seat === "number" ? game.players[seat]?.character.name ?? "A fighter" : "A fighter", card: cardName, hp: (seat: unknown) => typeof seat === "number" ? game.players[seat]?.hp ?? 0 : 0 };
  // Calls on the big moments only: heavy hits, reversals and promotions, spaced out; and the finish.
  const calls: Record<number, CommentaryLine[]> = {};
  let lastCall = -CALL_GAP;
  beats.forEach((beat, index) => {
    const big = beat.kind === "promotion" || (beat.kind === "attack" && (beat.damage >= 5 || beat.reversal));
    if (beat.kind === "finish" || !big || index - lastCall < CALL_GAP) return;
    const lines = commentaryFor(events.slice(beat.at, beat.at + 1) as EngineEvent[], beat.at, names).slice(0, 2);
    if (lines.length) { calls[index] = lines; lastCall = index; }
  });
  const lastAt = [...beats].reverse().find((beat) => beat.kind !== "finish" && beat.kind !== "break") as { at: number } | undefined;
  const ending = commentaryFor(events.slice((lastAt?.at ?? -1) + 1) as EngineEvent[], (lastAt?.at ?? -1) + 1, names).slice(0, 2);
  if (ending.length) calls[beats.length - 1] = ending;
  const words = faceOff(ids[0], ids[1], saved.setup.seed);
  const winner = game.winner;
  const closing: ReelTalk = [voiceLine(ids[0], winner === 0 ? "win" : "lose", saved.setup.seed), voiceLine(ids[1], winner === 1 ? "win" : "lose", saved.setup.seed >>> 2)];
  return { beats, start, fighters, opening: [words.left, words.right], closing, calls, cardName };
}

