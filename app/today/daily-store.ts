// The Daily Bout record on this device: one official result per day, streaks derived from it.
import { useSyncExternalStore } from "react";
import { emptyRecord, parseRecord, withResult, type DailyRecord, type DailyResult } from "./daily-bout.ts";
import { defineRecord } from "../platform/save-record.ts";
import { watchRecord } from "../result/watched-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

const dailyRecord = defineRecord<DailyRecord>({ label: "Daily Bout record", key: saveKey("paper-fu-daily-v1"), version: 1, parse: parseRecord, empty: emptyRecord });
const listeners = new Set<() => void>();
let cached: DailyRecord | null = null;
// A cloud merge, a loaded save or another tab may replace the record: read it again, never file over a stale copy.
watchRecord(dailyRecord.key, () => { cached = null; for (const listener of listeners) listener(); });

export function readDailyRecord(): DailyRecord {
  if (cached) return cached;
  cached = dailyRecord.read();
  return cached;
}

/** Files a finished Daily Bout. Returns whether it was the day's official result. */
export function fileDailyResult(result: DailyResult) {
  const { record, official } = withResult(readDailyRecord(), result);
  if (!official) return false;
  cached = record;
  dailyRecord.write(record); // storage blocked: kept for this visit
  for (const listener of listeners) listener();
  return true;
}

export function useDailyRecord() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, readDailyRecord, emptyRecord);
}
