// A finished match as the Personnel record files it (app/career/personnel.ts fileMatch): its save, the events the record
// reads, who won, how many rounds and the seat filed. Framework-free and import-light, so the bout worker can build one
// for a Quick-filed Story bout and the main thread files it, exactly as mat Auto files a match.
import type { EngineEvent, SavedSession } from "../mat/engine-session.ts";

/**
 * The event types fileMatch reads (damage dealt, biggest hit); the others are not sent across from the worker. A test
 * files a match both with every event and with these only, so a type fileMatch starts reading cannot be dropped here.
 */
export const PERSONNEL_EVENT_TYPES: readonly string[] = ["attack"];

export type PersonnelFiling = { id: string; saved: SavedSession; events: EngineEvent[]; winner: number | null; rounds: number; seat: number };

/**
 * Whether a match counts toward its fighter's Personnel File: any match that starts from the opening, and a match from a
 * position only when its event opts in (a Story bout; a Kata Problem, Field Test or Daily Bout position never files).
 */
export const filesPersonnel = (setup: Pick<SavedSession["setup"], "position" | "event">) => !setup.position || setup.event?.filesPersonnel === true;

type FinishedSession = { save(): SavedSession; game: { events: EngineEvent[]; winner: number | null; round: number } };

/**
 * A finished session's filing for `seat`, or null for a match the record never files (filesPersonnel). The id is the bout's own: its event and seed, so filing it again (a reload, a
 * second close) files it once.
 */
export function personnelFiling(session: FinishedSession, seat = 0): PersonnelFiling | null {
  const saved = session.save();
  if (!filesPersonnel(saved.setup)) return null;
  const event = saved.setup.event;
  return {
    id: `${event?.kind ?? saved.setup.mode}:${event?.id ?? ""}:${saved.setup.seed}`,
    saved,
    events: session.game.events.filter((entry) => PERSONNEL_EVENT_TYPES.includes(entry.type)),
    winner: session.game.winner,
    rounds: session.game.round,
    seat,
  };
}
