// The device's one saved Quick Duel slot. A write is a compare-and-set: it only replaces the match the caller last
// saw, so two tabs (or a live bout and an auto runner) never overwrite each other's match.
import { DUEL_SAVE_KEY, REEL_RELEASED_EVENT } from "./auto-finished.ts";
import { saveStorage } from "../platform/save-store.ts";
import { writeGuarded } from "../platform/unreadable-saves.ts";
import { isMatSave } from "./saved-match.ts";

type DuelStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** The last slot text this device wrote itself: it needs no readability check before the next write. */
let written: string | null = null;

export function readDuelSave(storage: DuelStore | null = saveStorage): string | null {
  try { return storage?.getItem(DUEL_SAVE_KEY) ?? null; } catch { return null; }
}

/**
 * Keep a match that took the slot after the caller read or last wrote it. A slot text this build can't resume is kept
 * aside before a new match replaces it (app/platform/unreadable-saves.ts); removing it is the player's own choice.
 * `resumable` is the mat's resume check (app/mat/resumable-save.ts), passed by the mat, which carries the engine; without
 * it, a slot text that is a mat save in shape counts as readable.
 */
export function updateDuelSave(expected: string | null, next: string | null, storage: DuelStore | null = saveStorage, resumable: (text: string) => boolean = isMatSave): boolean {
  try {
    if (!storage || storage.getItem(DUEL_SAVE_KEY) !== expected) return false;
    if (next === null) { storage.removeItem(DUEL_SAVE_KEY); return true; }
    if (!writeGuarded(storage, DUEL_SAVE_KEY, next, "match", resumable, written)) return false;
    written = next;
    return true;
  } catch { return false; }
}

/**
 * A save marked as the pop-up's (`reel`) that the pop-up could not pick up: retired, unreadable to this build, or refused.
 * It loses the mark and stays an ordinary kept match, and the pages are told, so none waits on the pop-up for it.
 */
export function dropReelMark(raw: string | null, storage: DuelStore | null = saveStorage) {
  if (raw === null) return false;
  let unmarked: string;
  try {
    const { reel: _reel, ...rest } = JSON.parse(raw) as Record<string, unknown>;
    unmarked = JSON.stringify(rest);
  } catch { /* not JSON: it names no bout, so no page waits on it */ return false; }
  if (!updateDuelSave(raw, unmarked, storage)) return false;
  try { if (typeof window !== "undefined") window.dispatchEvent(new Event(REEL_RELEASED_EVENT)); } catch { /* no window events (Node) */ }
  return true;
}
