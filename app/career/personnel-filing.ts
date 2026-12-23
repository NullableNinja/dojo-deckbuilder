// A finished match as the Personnel record files it (app/career/personnel.ts fileMatch): its save, the events the record
// reads, who won, how many rounds, the seat filed, and whether it continues a match already filed. Framework-free and
// import-light, so the bout worker can build one for a Quick-filed Story bout and the main thread files it.
import type { EngineEvent, SavedSession } from "../mat/engine-session.ts";
import { matchIdFor } from "./match-id.ts";

/**
 * The event types fileMatch reads (damage dealt, biggest hit); the others are not sent across from the worker. A test
 * files a match both with every event and with these only, so a type fileMatch starts reading cannot be dropped here.
 */
export const PERSONNEL_EVENT_TYPES: readonly string[] = ["attack"];

/**
 * `continues`: the match picks up a knockout already filed (a Spare Uniform retry: the opponent starts below their max
 * HP). It is the same match, so it adds no match played and no fast win toward the Gold Seal; its win still counts.
 */
export type PersonnelFiling = { id: string; saved: SavedSession; events: EngineEvent[]; winner: number | null; rounds: number; seat: number; continues?: true };

/**
 * Whether a match counts toward its fighter's Personnel File: any match that starts from the opening, and a match from a
 * position only when its event opts in (a Story bout). A Kata Problem or a Daily Bout position never files; the Corporate
 * Ladder files its bouts through its own filing (app/ladder/ladder-auto-battle.ts), unchanged by this rule.
 */
export const filesPersonnel = (setup: Pick<SavedSession["setup"], "position" | "event">) => !setup.position || setup.event?.filesPersonnel === true;

type Seat = { hp?: unknown; maxHp?: unknown };
/** A position whose opponent starts hurt: a match going on from a knockout (a Spare Uniform retry). */
const continuesMatch = (position: unknown) => ((position as { seats?: Seat[] } | undefined)?.seats ?? []).slice(1)
  .some((seat) => typeof seat?.hp === "number" && typeof seat?.maxHp === "number" && seat.hp < seat.maxHp);

type FinishedSession = { save(): SavedSession; game: { events: EngineEvent[]; winner: number | null; round: number } };

/**
 * The id the Personnel record files a match under: a bout from a position goes by its match id (the career's: mode,
 * seed, fighters), so every way of playing one Story bout (the mat, Watch, Brief, Quick-file) files it once; a match
 * from the opening goes by its result id (app/result/result-id.ts) when its caller has one. The result sheet's banter
 * reads the same id, so it sees the win Personnel already counted. Keep position bouts on the match id: a result id
 * differs from route to route, so one Story bout would be filed once per way it was played.
 */
export const personnelIdOf = (setup: Pick<SavedSession["setup"], "position" | "mode" | "seed" | "fighters">, resultId?: string) =>
  (setup.position || !resultId ? matchIdFor(setup) : resultId);

/**
 * A finished session's filing for `seat`, or null for a match the record never files (filesPersonnel). A bout from a
 * position is filed under its match id (the career's: mode, seed, fighters), so every way of playing one Story bout (the
 * mat, Watch, Brief, Quick-file) files it once; a match from the opening keeps the id its caller files it under.
 */
export function personnelFiling(session: FinishedSession, seat = 0, openingId?: string): PersonnelFiling | null {
  const saved = session.save();
  if (!filesPersonnel(saved.setup)) return null;
  return {
    id: personnelIdOf(saved.setup, openingId),
    saved,
    events: session.game.events.filter((entry) => PERSONNEL_EVENT_TYPES.includes(entry.type)),
    winner: session.game.winner,
    rounds: session.game.round,
    seat,
    ...(continuesMatch(saved.setup.position) ? { continues: true as const } : {}),
  };
}
