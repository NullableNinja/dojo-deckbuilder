// The Daily Bout record on this device: one official result per day, streaks derived from it.
import { useSyncExternalStore } from "react";
import { emptyRecord, parseRecord, withResult, type DailyRecord, type DailyResult } from "./daily-bout.ts";

const KEY = "paper-fu-daily-v1";
const listeners = new Set<() => void>();
let cached: DailyRecord | null = null;

export function readDailyRecord(): DailyRecord {
  if (cached) return cached;
  try { cached = parseRecord(JSON.parse(window.localStorage.getItem(KEY) ?? "null")); } catch { cached = emptyRecord(); }
  return cached;
}

/** Files a finished Daily Bout. Returns whether it was the day's official result. */
export function fileDailyResult(result: DailyResult) {
  const { record, official } = withResult(readDailyRecord(), result);
  if (!official) return false;
  cached = record;
  try { window.localStorage.setItem(KEY, JSON.stringify(record)); } catch { /* storage blocked: kept for this visit */ }
  for (const listener of listeners) listener();
  return true;
}

export function useDailyRecord() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, readDailyRecord, emptyRecord);
}
