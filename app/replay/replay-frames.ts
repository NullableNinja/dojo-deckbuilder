// The step-by-step film room's frames (Instant Replay, #replay): the starting table, then the table after each decision,
// read from the match's tape (app/replay/replay-tape.ts) rather than by walking the match again. Pure and deterministic.
import type { EngineCard } from "../mat/clash-engine.ts";
import { sessionCard, sessionCardName, type CardNameSource } from "../mat/session-card-name.ts";
import type { EngineEvent, SavedSession } from "../mat/engine-session.ts";
import { commentaryFor, type CommentaryLine } from "../mat/commentary.ts";
import { replayTape, type TableRecord } from "./replay-tape.ts";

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
