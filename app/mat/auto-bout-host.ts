// The one auto-bout host's adapter contract (docs/auto-play.md §6). Every bout that plays itself in the app (the mat's
// pop-up today; Story Ringside, the Ladder reel and the Quarterly Review as their lanes move onto it) is the same host
// (AutoBoutHost, app/mat/live-bout.ts) holding the same session (engine/bout/session.mjs). A mode plugs in a BoutMode:
// what the bout is called, where it files, whether Take over and Hand back are offered, and how it is shown.
// Framework-free: no React, no storage.
import { controlSummary, cutAt } from "../../engine/bout/control.mjs";
import { handToAuto } from "./auto-battle-controls.ts";
import { cutForEvent } from "../../engine/bout/tape.mjs";
import { EngineSession, type Controller, type SavedSession, type SessionSetup } from "./engine-session.ts";
import type { FiledMatch } from "../result/match-filing.ts";

/** The one ledger shape (engine/bout/control.mjs controlSummary): who played the owner's seat, and how it was watched. */
export type ControlSummary = { turns: number; autoTurns: number; unwatchedTurns?: number; watchedSpeeds?: Record<string, number> };
/** How a precomputed tape was watched in a reel: its fastest speed and the share of beats skipped past. */
/** How a reel was watched: `speedRuns`, [speed, beats] in the order watched (or one `speed`), the share skipped, and the
 * seconds the reel played on screen (kept for measurement; Story's level credit goes by speed, earnRules.autoPlay). */
export type WatchRecord = { speed?: number; speedRuns?: [number, number][]; skippedShare?: number; watchedSeconds?: number };
/** A recorded bout (engine/bout/tape.mjs): where it started and one record per decision. */
export type Tape = { start: { events: number; hp: number[]; decisions: number }; records: { seat: number; auto: boolean; eventsAfter: number; hp: number[] }[] };

/**
 * A mode's adapter. `event`: what the result files under (the mode's own run, review or contract), so a bout taken over
 * files like one fought by hand. `presentation`: the modal reel (a precomputed tape played at speed) or the shell's
 * pop-up (a live bout stepped). `file`: file the finished bout once; it is handed the ledger summary of the owner's
 * seat. `onTakeOver`: the mode opens the mat on the cut save (its own launch, with its own event).
 */
export type BoutMode = {
  id: string;
  label: string;
  place?: string;
  event?: SessionSetup["event"];
  allowTakeOver: boolean;
  allowHandBack: boolean;
  presentation: "dialog" | "pop-up";
  file(session: EngineSession, summary: ControlSummary): FiledMatch | null;
  onTakeOver?(saved: SavedSession): void;
};

/** The shell pop-up's adapter: a mat bout handed to Auto and left, filed as the mat files it. */
export function popUpMode(file: (session: EngineSession) => FiledMatch | null): BoutMode {
  return { id: "pop-up", label: "Auto", allowTakeOver: true, allowHandBack: true, presentation: "pop-up", file: (session) => file(session) };
}

/** The ledger summary of the owner's seat (seat 0 when nobody owns one), optionally as a precomputed tape was watched. */
export const summaryOf = (session: EngineSession, watch: WatchRecord | null = null, seat = session.setup.humanSeats[0] ?? 0): ControlSummary =>
  controlSummary(session, seat, watch) as ControlSummary;

/**
 * Take over (the one contract): the session cut where the beat on screen happened, the owner's seat played by its
 * person from there, the real earlier controllers kept in the log. `event` replaces the setup's event (the mode's own).
 * With a tape the cut is a lookup; without one it is the whole bout so far.
 */
export function takeOverAt(session: EngineSession, { tape = null, eventIndex = -1, seat = session.setup.humanSeats[0] ?? 0, event }: { tape?: Tape | null; eventIndex?: number; seat?: number; event?: SessionSetup["event"] } = {}): SavedSession {
  const saved = session.save();
  const cut = tape ? cutForEvent(tape, eventIndex) : saved.decisions.length;
  const taken = cutAt(saved, cut, seat) as SavedSession;
  return event ? { ...taken, setup: { ...taken.setup, event } } : taken;
}

/**
 * Hand back (the one contract): the saved bout rebuilt with `seat` back on the controller it had before the take-over
 * (an Auto style, a coaching plan, the judgement it was watched with). What was played by hand stays the person's.
 * Null when the save no longer replays or the seat never had another controller.
 */
export function handBackSaved(saved: SavedSession, seat = saved.setup.humanSeats[0] ?? 0): { session: EngineSession; controller: Controller } | null {
  const session = EngineSession.restore(saved);
  if (!session || !handToAuto(session, seat)) return null;
  return { session, controller: session.controllerOf(seat) };
}
