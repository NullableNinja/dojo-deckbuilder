// The step-by-step film room's frames (Instant Replay, #replay): the starting table, then the table after each decision,
// read from the match's tape (app/replay/replay-tape.ts) rather than by walking the match again. Pure and deterministic.
import type { EngineCard } from "../mat/clash-engine.ts";
import { sessionCard, sessionCardName, type CardNameSource } from "../mat/session-card-name.ts";
import type { EngineEvent, SavedSession } from "../mat/engine-session.ts";
import { commentaryFor, type CommentaryLine } from "../mat/commentary.ts";
import { replayTape, type TableRecord } from "./replay-tape.ts";
import type { ReelBeat } from "../mat/bout-reel.ts";

export type Seat = { name: string; catalogId: string; hp: number; maxHp: number; belt: string; xp: number; focus: number; boss: boolean };
export type Frame = { round: number; phase: string; active: number; seats: Seat[]; events: EngineEvent[]; calls: CommentaryLine[]; attack: EngineEvent | null; winner: number | null };

/** Every frame of a match (the starting table, then the table after each decision), read from its tape, and its cards,
 * looked up in the printing the match was dealt (a Second Printing match reuses First Printing catalog IDs). */
export function buildFrames(saved: SavedSession): { frames: Frame[]; card: (catalogId: unknown) => EngineCard | null } | null {
  const played = replayTape(saved);
  if (!played) return null;
  const { game, tape } = played;
  const names = game as unknown as CardNameSource;
  const cardName = (catalogId: unknown) => typeof catalogId === "string" ? sessionCardName(names, catalogId) : "a card";
  const belts = game.definition.progression.belts;
  let lastAttack: EngineEvent | null = null;
  const snap = ({ status, hp }: Pick<TableRecord, "status" | "hp">, firstIndex: number, lastIndex: number): Frame => {
    const events = game.events.slice(firstIndex, lastIndex);
    // A move without a strike (a purchase, a pass) keeps the latest one, so the stage keeps the last exchange in view.
    lastAttack = [...events].reverse().find((event) => event.type === "attack") ?? lastAttack;
    const names = { fighter: (seat: unknown) => typeof seat === "number" ? game.players[seat]?.character.name ?? "A fighter" : "A fighter", card: cardName, hp: (seat: unknown) => typeof seat === "number" ? hp[seat] ?? 0 : 0 };
    return {
      round: status.round, phase: status.phase, active: status.active, winner: status.winner, events, attack: lastAttack,
      calls: commentaryFor(events, firstIndex, names),
      seats: game.players.map((seat, index) => ({ name: seat.character.name, catalogId: seat.character.catalogId ?? "", hp: Math.max(0, hp[index]), maxHp: status.seats[index].maxHp, belt: belts[status.seats[index].beltIndex]?.name ?? "White", xp: status.seats[index].xp, focus: status.seats[index].focus, boss: Boolean(seat.isBoss) })),
    };
  };
  const frames = [snap(tape.start, 0, tape.start.events)];
  tape.records.forEach((record, index) => frames.push(snap(record, index === 0 ? tape.start.events : tape.records[index - 1].eventsAfter, record.eventsAfter)));
  return { frames, card: (catalogId) => sessionCard(names, catalogId) };
}

/** Curated shortcuts to concrete decisions, kept in tape order. */
export function replayBookmarks(frames: Frame[]) {
  let first = -1;
  let reversal = -1;
  let hardest = { at: -1, damage: 0 };
  for (const [at, frame] of frames.entries()) {
    for (const event of frame.events) {
      if (event.type !== "attack") continue;
      if (first < 0) first = at;
      if (reversal < 0 && event.reversal) reversal = at;
      const damage = Number(event.damage);
      if (damage > hardest.damage) hardest = { at, damage };
    }
  }
  const finish = frames.length - 1;
  const bookmarks = new Map<number, string>([[0, "Opening"]]);
  for (const [at, label] of [[first, "First exchange"], [reversal, "First reversal"], [hardest.at, "Biggest hit"], [finish, "Finish"]] as const) {
    // -1 is a moment the match never had; 0 is already the Opening.
    if (at > 0) bookmarks.set(at, label);
  }
  return [...bookmarks.entries()].sort(([a], [b]) => a - b).map(([at, label]) => ({ at, label }));
}

/** Align decision snapshots with the reel's raw engine event indexes. */
export function replayPositions(frames: Frame[], beats: ReelBeat[]) {
  let end = 0;
  const frameEnds = frames.map((frame) => { end += frame.events.length; return end; });
  const last = frames.length - 1;
  return {
    beatAt(move: number) {
      // -1 is the reel's opening card, before its first beat (app/mat/bout-reel-dialog.tsx).
      if (move === 0) return -1;
      if (move >= last) return beats.length - 1;
      const start = frameEnds[move - 1];
      // The reel leaves some strikes out (app/mat/bout-reel.ts), so a move maps to the first beat at or after it.
      const within = beats.findIndex((beat) => "at" in beat && beat.at >= start);
      return within < 0 ? beats.length - 1 : within;
    },
    moveAt(position: number) {
      const beat = beats[position];
      if (!beat) return 0;
      // Only the finish and a break carry no event index; both belong to the last move.
      return "at" in beat ? frameEnds.findIndex((end) => end > beat.at) : last;
    },
  };
}
