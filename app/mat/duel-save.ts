// The device's one saved Quick Duel slot. A write is a compare-and-set: it only replaces the match the caller last
// saw, so two tabs (or a live bout and an auto runner) never overwrite each other's match.
import { DUEL_SAVE_KEY } from "./auto-finished.ts";
import { saveStorage } from "../platform/save-store.ts";
import { guardUnreadable } from "../platform/unreadable-saves.ts";
import { softFailure } from "../platform/soft-failure.ts";

type DuelStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readDuelSave(storage: DuelStore | null = saveStorage): string | null {
  try { return storage?.getItem(DUEL_SAVE_KEY) ?? null; } catch { return null; }
}

/** A stored slot text this build reads as a mat save (format 1 or 2, with a setup). */
export function isMatSave(text: string): boolean {
  try { const saved = JSON.parse(text); return (saved?.format === 1 || saved?.format === 2) && typeof saved.setup === "object" && saved.setup !== null; } catch (error) { softFailure("duel-save-not-json", error); return false; }
}

/**
 * Keep a match that took the slot after the caller read or last wrote it. A slot text this build can't read is kept
 * aside before a new match replaces it (app/platform/unreadable-saves.ts); removing it is the player's own choice.
 */
export function updateDuelSave(expected: string | null, next: string | null, storage: DuelStore | null = saveStorage): boolean {
  try {
    if (!storage || storage.getItem(DUEL_SAVE_KEY) !== expected) return false;
    if (next === null) storage.removeItem(DUEL_SAVE_KEY);
    else { guardUnreadable(storage, DUEL_SAVE_KEY, "a saved match", isMatSave); storage.setItem(DUEL_SAVE_KEY, next); }
    return true;
  } catch { return false; }
}
