import { DUEL_SAVE_KEY } from "./auto-finished.ts";
import { saveStorage } from "../platform/save-store.ts";

type DuelStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readDuelSave(storage: DuelStore | null = saveStorage): string | null {
  try { return storage?.getItem(DUEL_SAVE_KEY) ?? null; } catch { return null; }
}

/** Keep a match that took the slot after the caller read or last wrote it. */
export function updateDuelSave(expected: string | null, next: string | null, storage: DuelStore | null = saveStorage): boolean {
  try {
    if (!storage || storage.getItem(DUEL_SAVE_KEY) !== expected) return false;
    if (next === null) storage.removeItem(DUEL_SAVE_KEY);
    else storage.setItem(DUEL_SAVE_KEY, next);
    return true;
  } catch { return false; }
}
