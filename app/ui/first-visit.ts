// First-visit cards and briefings already read (Overhaul v2: the Story and Ladder hero cards, the Ladder's Floor 1
// briefing), and the fighter who last clocked in on the Ladder (its hero card and picker preselect them). One small
// record, { seen: ids, ladderFighter }; a blocked store shows a card again next visit, which is harmless.
import { useSyncExternalStore } from "react";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";

const KEY = saveKey("first-visits-v1");
const listeners = new Set<() => void>();
let cache: string | null = null;

function read(): string {
  if (cache !== null) return cache;
  try { cache = saveStorage.getItem(KEY) ?? "{}"; } catch (error) { softFailure("first-visits", error); cache = "{}"; }
  return cache;
}

type FirstVisits = { seen: string[]; ladderFighter?: string };

function record(): FirstVisits {
  try { const value = JSON.parse(read()); return { seen: Array.isArray(value?.seen) ? value.seen : [], ...(typeof value?.ladderFighter === "string" ? { ladderFighter: value.ladderFighter } : {}) }; } catch (error) { softFailure("first-visits", error); return { seen: [] }; }
}

function write(next: FirstVisits) {
  cache = JSON.stringify(next);
  try { saveStorage.setItem(KEY, cache); } catch (error) { softFailure("first-visits", error); }
  for (const listener of listeners) listener();
}

const seenIds = () => record().seen;

/** Files `id` as seen. */
export function markSeen(id: string) {
  const now = record();
  if (!now.seen.includes(id)) write({ ...now, seen: [...now.seen, id] });
}

/** The fighter who last clocked in on the Ladder, if any. */
export const lastLadderFighter = (): string | null => record().ladderFighter ?? null;
export const rememberLadderFighter = (fighterId: string) => write({ ...record(), ladderFighter: fighterId });

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** [firstVisit, dismiss]: true until the player dismisses this card once. */
export function useFirstVisit(id: string): [boolean, () => void] {
  const seen = useSyncExternalStore(subscribe, () => seenIds().includes(id), () => true);
  return [!seen, () => markSeen(id)];
}
