// Department Case Files: Boss Blitz ladders with chosen Bosses, a briefing and a table twist, opened in order.
// The last case opens once the others are closed. Progress lives on this device.
import casesJson from "../../content/case-files.json" with { type: "json" };
import type { TableOptions } from "../mat/engine-session.ts";
import { saveStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { isJsonObject, writeGuarded } from "../platform/unreadable-saves.ts";
export type CaseFile = { id: string; number: string; title: string; bosses: [string, string, string]; briefing: string; twist: string; table: TableOptions; team: [string, string, string] };
export const CASE_FILES = casesJson.cases as unknown as CaseFile[];

export type CaseProgress = Record<string, { closed: boolean; bestStage: number; attempts: number }>;
const KEY = saveKey("paper-fu-cases-v1");

export function readCaseProgress(): CaseProgress {
  try { const parsed = JSON.parse(saveStorage.getItem(KEY) ?? "{}"); return parsed && typeof parsed === "object" ? parsed : {}; } catch { /* storage blocked or the record unreadable: use the fallback */ return {}; }
}

/** Cases open in order; the finale (the last one) opens when every other case is closed. */
export function caseOpen(index: number, progress: CaseProgress) {
  if (index === 0) return true;
  if (index === CASE_FILES.length - 1) return CASE_FILES.slice(0, -1).every((entry) => progress[entry.id]?.closed);
  return Boolean(progress[CASE_FILES[index - 1].id]?.closed);
}

export function fileCaseResult(id: string, closed: boolean, stagesCleared: number) {
  const progress = readCaseProgress();
  const before = progress[id] ?? { closed: false, bestStage: 0, attempts: 0 };
  const next = { ...progress, [id]: { closed: before.closed || closed, bestStage: Math.max(before.bestStage, stagesCleared), attempts: before.attempts + 1 } };
  writeGuarded(saveStorage, KEY, JSON.stringify(next), "Case Files record", isJsonObject); // storage blocked: the case still shows this visit
  return next;
}
