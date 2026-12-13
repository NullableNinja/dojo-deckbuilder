// A persisted on/off preference shared between Settings and the mat (Commentary Desk and similar), as a tiny
// external store. Browser storage only; a blocked store keeps the choice for this visit.
import { useSyncExternalStore } from "react";
import { saveStorage } from "./save-store.ts";

import { saveKey } from "./save-manifest.ts";
type ToggleStore = { get(): boolean; set(value: boolean): void; use(): boolean };

function toggleStore(key: string, fallback: boolean): ToggleStore {
  let value: boolean | null = null;
  const listeners = new Set<() => void>();
  const get = () => {
    if (value !== null) return value;
    try { const saved = saveStorage.getItem(key); value = saved === null ? fallback : saved === "1"; } catch { /* storage blocked or the record unreadable: use the fallback */ value = fallback; }
    return value;
  };
  const set = (next: boolean) => {
    value = next;
    try { saveStorage.setItem(key, next ? "1" : "0"); } catch { /* storage blocked */ }
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
  return { get, set, use: () => useSyncExternalStore(subscribe, get, () => fallback) };
}

/** The Ringside Commentary Desk on the mat (on by default). */
export const commentaryEnabled = toggleStore(saveKey("paper-fu-commentary-v1"), true);

/** Second Printing Combo offers: a Breakthrough waits as a quiet chip (off, the default) or opens its sheet at once. */
export const comboOffersOpenAtOnce = toggleStore(saveKey("combo-offers-open-v1"), false);

/** Reminders (app/today/use-app-reminders.ts): one local notification a day about open work. Off until the player opts in. */
export const remindersEnabled = toggleStore(saveKey("reminders-v1"), false);
