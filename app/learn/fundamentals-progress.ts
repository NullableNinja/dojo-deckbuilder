// The Fundamentals' exams passed on this device. Kept apart from the exams so the Wardrobe can read the tally without
// loading the Kata Problems. The store is localStorage (inside the save prefix, so save files carry it).
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
export type FundamentalsProgress = { version: 1; passed: Record<string, string>; attempts: Record<string, number> };
const KEY = saveKey("paper-fu-fundamentals-v1");
export const emptyFundamentals = (): FundamentalsProgress => ({ version: 1, passed: {}, attempts: {} });
function parseFundamentals(raw: unknown): FundamentalsProgress {
  const value = raw as Partial<FundamentalsProgress> | null;
  if (!value || value.version !== 1 || typeof value.passed !== "object") return emptyFundamentals();
  return { version: 1, passed: { ...value.passed }, attempts: typeof value.attempts === "object" && value.attempts ? { ...value.attempts } : {} };
}
export function readFundamentals(): FundamentalsProgress {
  try { return parseFundamentals(JSON.parse(saveStorage.getItem(KEY) ?? "null")); } catch { /* storage blocked or the record unreadable: use the fallback */ return emptyFundamentals(); }
}
/** Files an exam attempt; a win passes it (once). Returns the progress before and after. */
export function fileExam(examinerId: string, won: boolean, now = new Date().toISOString()) {
  const before = readFundamentals();
  const after: FundamentalsProgress = { ...before, attempts: { ...before.attempts, [examinerId]: (before.attempts[examinerId] ?? 0) + 1 }, passed: won && !before.passed[examinerId] ? { ...before.passed, [examinerId]: now } : before.passed };
  try { saveStorage.setItem(KEY, JSON.stringify(after)); } catch { /* storage blocked: lasts this visit */ }
  return { before, after };
}

/** How many exams are passed. */
export const examsPassed = (progress: FundamentalsProgress = readFundamentals()) => Object.keys(progress.passed).length;
