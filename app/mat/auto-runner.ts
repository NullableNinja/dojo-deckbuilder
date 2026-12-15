// Finishing a match without its player (docs/auto-battle-plan.md §3.7). When the player hands their seat to Auto and
// leaves (another app, a hidden tab, another page, a closed app), the bout is played to its end from its save and filed
// at once, and a card waits for them: "Your fighter finished the bout." Because Auto plays from the seed and its style,
// the bout ends exactly as it would have on screen. Framework-free: the mat and the app shell call it.
import { eventReturn } from "../result/match-events.ts";
import { EngineSession, type SavedSession } from "./engine-session.ts";
import { fileFinishedMatch, type FiledMatch } from "../result/match-filing.ts";
import { skipToResult } from "./auto-battle-controls.ts";
import { DUEL_SAVE_KEY, keepFinishedAway, type FinishedAway } from "./auto-finished.ts";
import { finishedFacts } from "./auto-finished-facts.ts";
import definition from "../data/game-definition.json" with { type: "json" };
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

/** The calls these records need; app/platform/save-store.ts provides them in the browser, a test hands in its own. */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The rules the mat plays today: a save made under other rules is never finished here (the mat discards it). */
export const CURRENT_RULES = (definition as unknown as { rulesRevision: string }).rulesRevision;

export { clearFinishedAway, DUEL_SAVE_KEY, readFinishedAway, type FinishedAway } from "./auto-finished.ts";
/** Hidden this long or longer with Auto on counts as away; a shorter glance (a notification) does not. */
export const AWAY_GRACE_MS = 3000;

/** The save marked to be finished without its player. */
export const markUnattended = (saved: SavedSession): SavedSession => ({ ...saved, unattended: true });

/**
 * Play a saved match to its end on Auto and file it. Null when the save no longer replays, when an owned seat is not on
 * Auto (a person would have to act), or when the match cannot finish (an engine fault stops it).
 */
export function finishUnattended(saved: SavedSession, file: (session: EngineSession) => FiledMatch | null = fileFinishedMatch): FinishedAway | null {
  const session = EngineSession.restore(saved);
  if (!session || !session.allOnAuto() || !playsToEnd(session)) return null;
  return finishedAwayOf(session, file(session));
}

/** The record the result waits in ("Your fighter finished the bout"), for a match that is over and was filed. */
export function finishedAwayOf(session: EngineSession, filed: FiledMatch | null): FinishedAway {
  const seat = session.setup.humanSeats[0] ?? 0;
  return { saved: session.save(), facts: finishedFacts(session.game, seat, filed?.payroll), filed, returnTo: eventReturn(session.setup.event?.kind), at: new Date().toISOString() };
}

/** Play on to the end; an engine fault is a match that cannot finish, never a crash at launch or on return. */
export function playsToEnd(session: EngineSession) {
  try { return skipToResult(session); } catch (error) { softFailure("auto-run-to-end", error); return false; }
}

/** The device's save store (app/platform/save-store.ts): every record goes through the adapter and is listed in app/platform/save-manifest.ts. */
const browserStorage = (): Store | null => saveStorage;

/**
 * At launch or on return: if the mat's saved duel was left to Auto, finish it, file it, clear the save and keep the
 * card. Returns the finished bout, or null when there was nothing to finish (no save, a save a person is playing, one
 * already finished, or one made under other rules than `rulesVersion`, which the mat would not resume either). Calling
 * it again finds no save, so a bout is never finished or filed twice.
 */
export function finishSavedDuel(storage: Store | null = browserStorage(), file?: (session: EngineSession) => FiledMatch | null, { rulesVersion }: { rulesVersion?: string } = {}): FinishedAway | null {
  let saved: SavedSession | null = null;
  try { saved = JSON.parse(storage?.getItem(DUEL_SAVE_KEY) ?? "null"); } catch { return null; }
  if (!saved?.unattended) return null;
  if (rulesVersion !== undefined && saved.setup?.rulesVersion !== rulesVersion) return null;
  const finished = finishUnattended(saved, file);
  if (!finished) return null;
  try { storage?.removeItem(DUEL_SAVE_KEY); } catch { /* storage blocked: the result was still filed, and filing is idempotent */ }
  keepFinishedAway(finished, storage);
  return finished;
}

/**
 * The mat's watch on a hidden page while Auto has the seat: `hidden(now)` when the page hides, `shown(now)` when it
 * returns. A return within the grace period carries on as if nothing happened; a longer absence finishes the bout.
 * `due(now)` lets a hidden desktop tab's throttled timer finish it without waiting to be shown.
 */
export class AwayClock {
  private hiddenAt: number | null = null;
  private readonly graceMs: number;
  constructor(graceMs = AWAY_GRACE_MS) { this.graceMs = graceMs; }
  hidden(now: number) { this.hiddenAt ??= now; }
  due(now: number) { return this.hiddenAt !== null && now - this.hiddenAt >= this.graceMs; }
  shown(now: number): "carry-on" | "finish" {
    const verdict = this.due(now) ? "finish" : "carry-on";
    this.hiddenAt = null;
    return verdict;
  }
}
