// A persisted on/off preference shared between Settings and the mat (Commentary Desk and similar), as a tiny
// external store. Browser storage only; a blocked store keeps the choice for this visit.
import { useSyncExternalStore } from "react";

export type ToggleStore = { get(): boolean; set(value: boolean): void; use(): boolean };

export function toggleStore(key: string, fallback: boolean): ToggleStore {
  let value: boolean | null = null;
  const listeners = new Set<() => void>();
  const get = () => {
    if (value !== null) return value;
    try { const saved = window.localStorage.getItem(key); value = saved === null ? fallback : saved === "1"; } catch { value = fallback; }
    return value;
  };
  const set = (next: boolean) => {
    value = next;
    try { window.localStorage.setItem(key, next ? "1" : "0"); } catch { /* storage blocked */ }
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
  return { get, set, use: () => useSyncExternalStore(subscribe, get, () => fallback) };
}

/** The Ringside Commentary Desk on the mat (on by default). */
export const commentaryEnabled = toggleStore("paper-fu-commentary-v1", true);
