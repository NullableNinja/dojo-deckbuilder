// First-visit cards and briefings already read (Overhaul v2: the Story and Ladder hero cards, the Ladder's Floor 1
// briefing). One small record of ids; a blocked store shows the card again next visit, which is harmless.
import { useSyncExternalStore } from "react";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

const KEY = saveKey("first-visits-v1");
const listeners = new Set<() => void>();
let cache: string | null = null;

function read(): string {
  if (cache !== null) return cache;
  try { cache = saveStorage.getItem(KEY) ?? "[]"; } catch (error) { softFailure("first-visits", error); cache = "[]"; }
  return cache;
}

const seenIds = (): string[] => { try { const ids = JSON.parse(read()); return Array.isArray(ids) ? ids : []; } catch (error) { softFailure("first-visits", error); return []; } };

/** Files `id` as seen. */
export function markSeen(id: string) {
  const ids = seenIds();
  if (ids.includes(id)) return;
  cache = JSON.stringify([...ids, id]);
  try { saveStorage.setItem(KEY, cache); } catch (error) { softFailure("first-visits", error); }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** [firstVisit, dismiss]: true until the player dismisses this card once. */
export function useFirstVisit(id: string): [boolean, () => void] {
  const seen = useSyncExternalStore(subscribe, () => seenIds().includes(id), () => true);
  return [!seen, () => markSeen(id)];
}
