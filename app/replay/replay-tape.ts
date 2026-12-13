// The tape of a finished match (docs/auto-play.md §3, M7): the saved match replayed once through the engine's recorder
// (engine/bout/tape.mjs), so Instant Replay, the Incident Report, Sensei's Review and the K.O. poster all read one
// record per decision instead of each walking the match again with its own snapshot loop. Pure and deterministic:
// the same save always gives the same tape. Redo the Meeting (lane 25) cuts a finished match with `cutAt`.
import { recordTape } from "../../engine/bout/tape.mjs";
import { cutAt as cutSaved } from "../../engine/bout/control.mjs";
import { EngineSession, type Decision, type EngineGame, type SavedSession } from "../mat/engine-session.ts";
import type { Tape } from "../mat/auto-bout-host.ts";

/** The table after a decision, beside its tape record: what the replay readers show that the HP alone does not. */
export type TableStatus = {
  round: number;
  phase: string;
  active: number;
  winner: number | null;
  seats: { maxHp: number; beltIndex: number; xp: number; focus: number }[];
};
/** One record per decision, with the table after it. */
export type TableRecord = Tape["records"][number] & { status: TableStatus };
export type TableTape = { start: Tape["start"] & { status: TableStatus }; records: TableRecord[] };
/** A finished replay: the tape, and the session it was recorded from (its game holds the whole event log). */
export type PlayedTape = { session: EngineSession; game: EngineGame; tape: TableTape };
/** Called before each decision is replayed, with the table as that decision found it (Sensei's Review reads it). */
export type BeforeDecision = (decision: Decision, at: number, game: EngineGame) => void;

const tableStatus = (game: EngineGame): TableStatus => ({
  round: game.round,
  phase: game.phase,
  active: game.activePlayer,
  winner: game.winner,
  seats: game.players.map((seat) => ({ maxHp: seat.maxHp, beltIndex: seat.beltIndex, xp: seat.xp, focus: seat.focus })),
});

/**
 * Replay `saved` once with the recorder attached. Null when the match no longer replays. `before` sees the live table
 * ahead of each decision; a replay with it is never shared, since its reader may look before every step.
 */
function record(saved: SavedSession, before?: BeforeDecision): PlayedTape | null {
  const session = EngineSession.restore({ ...saved, decisions: [] });
  if (!session) return null;
  const { game } = session;
  const recorded = recordTape(session, { status: tableStatus }) as Tape;
  const tape: TableTape = { start: { ...recorded.start, status: tableStatus(game) }, records: recorded.records as TableRecord[] };
  for (const [at, decision] of saved.decisions.entries()) {
    before?.(decision, at, game);
    if (!(decision.kind === "choice" ? session.choose(decision.optionId) : session.act(decision.action))) return null;
  }
  return { session, game, tape };
}

const played = new WeakMap<SavedSession, PlayedTape | null>();

/**
 * The tape of a saved match, recorded once per save object and shared by every reader (the reel, the frames, the
 * Incident Report): readers only read it, never step its session.
 */
export function replayTape(saved: SavedSession): PlayedTape | null {
  if (!played.has(saved)) played.set(saved, record(saved));
  return played.get(saved) ?? null;
}

/** A private replay that shows `before` the table ahead of each decision (Sensei's Review). */
export const replayTapeWatching = (saved: SavedSession, before: BeforeDecision): PlayedTape | null => record(saved, before);

/** The events one decision produced: the slice of the game's log between the record before it and its own. */
export function eventsOf(played: PlayedTape, index: number) {
  const { tape, game } = played;
  const from = index === 0 ? tape.start.events : tape.records[index - 1].eventsAfter;
  return game.events.slice(from, tape.records[index].eventsAfter);
}

/**
 * Redo the Meeting (lane 25): a finished match cut at decision `decision`, with `seat` played by its person from there.
 * The real earlier controllers stay in the log, so what Auto or the computer played before the cut stays theirs.
 */
export const cutAt = (saved: SavedSession, decision: number, seat = saved.setup.humanSeats[0] ?? 0): SavedSession =>
  cutSaved(saved, decision, seat) as SavedSession;
