// Redo the Meeting (docs/cleanup/pages-combo-ideas.md idea 2, plan.md §2.7): take over a finished bout from any of its
// decisions, as practice. The cut is the engine's own (`cutAt`, engine/bout/control.mjs, through app/replay/replay-tape.ts):
// the decisions up to the cut stay with whoever made them, the player's seat is theirs from there. The redo is filed
// under its own event kind, `redo`, stamped `practice: true`, so it is a detached copy of its match: it never files into
// the Ladder run, the Story board or the Daily Bout it came from, and the one earn gate (engine/economy/earn-rules.mjs)
// says it pays nothing and changes no stamp, record or run. The redos are listed under Learn → Kata Problems.
// Framework-free, so Node tests read it.
import { earnGate } from "../../engine/economy/earn-rules.mjs";
import { cutAt } from "../replay/replay-tape.ts";
import { eventIsPractice, eventLabel } from "./match-events.ts";
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";
import type { SavedSession, SessionSetup } from "../mat/engine-session.ts";
import { guardUnreadable, isJsonList } from "../platform/unreadable-saves.ts";

export const REDO_EVENT = "redo";
/**
 * The mode whose Clearance Level gate Redo the Meeting sits behind (owner, Dec 13: Kata Problems, Level 6): its redos
 * are listed there, so the result, Sensei's Review and Instant Replay offer a redo only once Kata is open.
 */
export const REDO_GATE_MODE = "kata";
const KEY = saveKey("paper-fu-redos-v1");
const KEEP = 12;

type Store = Pick<Storage, "getItem" | "setItem">;

/** One moment the player took over again: where it was cut, the cut save, and how the latest try went. */
export type RedoEntry = {
  id: string;
  /** What the match it came from was called (a Corporate Ladder floor, a Story bout, a Quick Duel). */
  from: string;
  fighters: string[];
  seat: number;
  /** The decision the redo starts at, and the round it falls in. */
  at: number;
  round: number;
  save: SavedSession;
  tries: number;
  /** The latest finished try's result id and outcome, once one finished. */
  last?: { resultId: string; won: boolean };
  /** When it was last started (ISO). */
  when: string;
};

/** Whether a match is practice (a redo): the earn gate files nothing for it. */
export function isPractice(setup: Pick<SessionSetup, "event"> | null | undefined): boolean {
  const event = setup?.event;
  return !earnGate({ practice: event?.practice === true || eventIsPractice(event?.kind) }).records;
}

/**
 * A finished match cut at decision `at` and handed to the player's seat from there, as a practice redo. A redo of a
 * redo keeps where the first one came from. Null for a match that belongs to more than one person (friends).
 */
export function redoSave(saved: SavedSession, at: number, seat = saved.setup.humanSeats[0] ?? 0): SavedSession | null {
  if (saved.setup.humanSeats.length > 1) return null;
  const cut = cutAt(saved, at, seat);
  const origin = saved.setup.event;
  const from = origin?.kind === REDO_EVENT ? origin.from : origin?.kind;
  const event = { kind: REDO_EVENT, id: `${saved.setup.mode}:${saved.setup.seed}@${cut.decisions.length}`, practice: true as const, ...(from ? { from } : {}) };
  return { ...cut, setup: { ...cut.setup, event } };
}

/** What a redo's match is called on the list: its origin's event label, or its mode. */
function redoFrom(save: SavedSession): string {
  const from = save.setup.event?.from;
  return eventLabel(from) ?? (save.setup.mode === "quick-duel" ? "Quick Duel" : save.setup.mode.replace(/-/g, " "));
}

function readLog(storage: Store | null): RedoEntry[] {
  try {
    const parsed = JSON.parse(storage?.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry?.id === "string" && entry.save?.setup) : [];
  } catch (error) { softFailure("redo-list-read", error); return []; }
}

function writeLog(storage: Store | null, entries: RedoEntry[]) {
  // Storage blocked or full: the redo still plays, it is only missing from the list.
  guardUnreadable(storage ?? null, KEY, "your practice redos", isJsonList);
  try { storage?.setItem(KEY, JSON.stringify(entries.slice(-KEEP))); } catch (error) { softFailure("redo-list-write", error); }
}

/** The redos on this device, the latest first. */
export function readRedos(storage: Store | null = saveStorage): RedoEntry[] {
  return readLog(storage).reverse();
}

/** Note that a redo started: a new moment joins the list, a known one counts another try. */
export function noteRedoStart(save: SavedSession, round: number, storage: Store | null = saveStorage, when = new Date().toISOString()): RedoEntry {
  const id = save.setup.event?.id ?? "";
  const log = readLog(storage);
  const known = log.find((entry) => entry.id === id);
  const seat = save.setup.humanSeats[0] ?? 0;
  const entry: RedoEntry = known ? { ...known, tries: known.tries + 1, when } : { id, from: redoFrom(save), fighters: save.setup.fighters, seat, at: save.decisions.length, round, save, tries: 1, when };
  writeLog(storage, [...log.filter((item) => item.id !== id), entry]);
  return entry;
}

/** Note how a redo's try ended. Idempotent by result id; a redo the list no longer holds is left alone. */
export function noteRedoResult(id: string, resultId: string, won: boolean, storage: Store | null = saveStorage) {
  const log = readLog(storage);
  const known = log.find((entry) => entry.id === id);
  if (!known || known.last?.resultId === resultId) return;
  writeLog(storage, log.map((entry) => (entry === known ? { ...entry, last: { resultId, won } } : entry)));
}

/** Take a redo off the list. */
export function removeRedo(id: string, storage: Store | null = saveStorage) {
  writeLog(storage, readLog(storage).filter((entry) => entry.id !== id));
}

/** The decision each round starts at (the redo picker's "From the start of a round"), from each decision's round. */
export function roundStarts(rounds: number[]): { round: number; at: number }[] {
  const starts: { round: number; at: number }[] = [];
  rounds.forEach((round, at) => { if (round > 0 && !starts.some((entry) => entry.round === round)) starts.push({ round, at }); });
  return starts;
}
