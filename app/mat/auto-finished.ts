// "Your fighter finished the bout" (docs/auto-battle-plan.md §3.7): what the card says about a bout Auto finished while
// its player was away, and the record that keeps the card waiting under the header of whatever page they are on until
// they open or dismiss it. Tiny and framework-free, with no engine: the app shell reads it on every page, and loads the
// runner (app/mat/auto-runner.ts) only when an unattended save is actually waiting to be finished.
import type { EventReturn } from "../result/match-events.ts";
import type { FiledMatch } from "../result/match-filing.ts";
import { payrollSplitWords } from "../result/merit-split.ts";
import type { SavedSession } from "./engine-session.ts";
import { saveStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
/** The calls these records need; app/platform/save-store.ts provides them in the browser, a test hands in its own. */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The mat's in-progress duel (app/mat/match-table.tsx keeps its save here after every move). */
export const DUEL_SAVE_KEY = saveKey("ddb-engine-duel");
const AWAY_KEY = saveKey("auto-finished-v1");
/** Fired on the window when a bout was finished away, so the page you are on shows the card at once. */
export const AUTO_FINISHED_EVENT = "paper-fu-auto-finished";
/** Fired on the window when a bout moves into the pop-up (app/mat/live-bout.ts), so the shell loads the pop-up at once. */
export const LIVE_BOUT_EVENT = "paper-fu-live-bout";
/** Fired on the window when the pop-up hands its bout back to the mat, so a Play page already open opens the mat on it. */
export const LIVE_RETURN_EVENT = "paper-fu-live-bout-return";

// ---------- What the card says ----------

export type FinishedFacts = { won: boolean; round: number; hp: number; maxHp: number; merit: number | null; split: string | null };

type PayrollLike = { lines?: { id: string; turns?: number; autoTurns?: number; rate?: number }[]; merit?: number; eligible?: boolean } | null | undefined;
type FinishedTable = { winner: number | null; round: number; players: readonly { hp: number; maxHp: number }[] };

/** What the card says about a finished bout: the result, the round, your HP left, what it paid and the Merit split. */
export function finishedFacts(game: FinishedTable, seat: number, payroll?: PayrollLike): FinishedFacts {
  const me = game.players[seat];
  const merit = payroll && payroll.eligible !== false && typeof payroll.merit === "number" ? payroll.merit : null;
  return {
    won: game.winner === seat,
    round: game.round,
    hp: Math.max(0, me?.hp ?? 0),
    maxHp: me?.maxHp ?? 0,
    merit,
    split: payrollSplitWords(payroll?.lines),
  };
}

export const finishedSummary = (facts: FinishedFacts) => `${facts.won ? "Won" : "Lost"} in round ${facts.round}, ${facts.hp} of ${facts.maxHp} HP left${facts.merit !== null ? `, ${facts.merit} Merit` : ""}.`;

/** Whether a finished match can be watched back as a bout reel (one on one; a crowd has no reel). */
export const reelable = (saved: Pick<SavedSession, "setup">) => saved.setup.fighters.length === 2 && !saved.setup.rosters;

// ---------- The record that keeps the card waiting ----------

/** A bout Auto finished while its player was away: the finished save, the card's facts, what was filed, and where its mode lives. */
export type FinishedAway = { saved: SavedSession; facts?: FinishedFacts; filed: FiledMatch | null; returnTo: EventReturn | null; at: string };

/** The device's save store (app/platform/save-store.ts): every record goes through the adapter and is listed in app/platform/save-manifest.ts. */
const browserStorage = (): Store | null => saveStorage;

/** The bout that finished while its player was away, until they open or dismiss its card. */
export function readFinishedAway(storage: Store | null = browserStorage()): FinishedAway | null {
  try {
    const parsed = JSON.parse(storage?.getItem(AWAY_KEY) ?? "null");
    return [1, 2].includes(parsed?.saved?.format) ? parsed as FinishedAway : null;
  } catch { /* storage blocked or the record unreadable: use the fallback */ return null; }
}

/** Keep the card waiting, and tell the page on screen (a storage failure still leaves the result filed). */
export function keepFinishedAway(finished: FinishedAway, storage: Store | null = browserStorage()) {
  try { storage?.setItem(AWAY_KEY, JSON.stringify(finished)); } catch { /* storage blocked: the result was still filed */ }
  try { if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTO_FINISHED_EVENT)); } catch { /* no window events (Node) */ }
}

export function clearFinishedAway(storage: Store | null = browserStorage()) {
  try { storage?.removeItem(AWAY_KEY); } catch { /* storage blocked: nothing kept */ }
}

/** The mat's saved duel, or null (unreadable, blocked or none). */
function storedDuel(storage: Store | null): Partial<SavedSession> | null {
  try { return JSON.parse(storage?.getItem(DUEL_SAVE_KEY) ?? "null"); } catch { /* storage blocked or the record unreadable: use the fallback */ return null; }
}

/** Whether the mat's saved duel was left to Auto (cheap: no engine needed to ask). */
export function unattendedSaveWaiting(storage: Store | null = browserStorage()) {
  return Boolean(storedDuel(storage)?.unattended);
}

/**
 * Whether the saved duel is playing in the pop-up and still to be picked up there (docs/auto-battle-reel-plan.md §3.8):
 * marked `reel`, not left unattended (a hidden or closed tab finishes it instead). Play and Home do not resume it.
 */
export function reelSaveWaiting(storage: Store | null = browserStorage()) {
  const saved = storedDuel(storage);
  return Boolean(saved?.reel && !saved.unattended);
}
