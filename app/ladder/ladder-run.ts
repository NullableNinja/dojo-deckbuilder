// The Corporate Ladder's run, app side: a thin adapter over the run rules in engine/ladder/run.mjs (types in
// engine/ladder/run.d.mts). Every rule (the walk, the deals, offers, incidents, forks, the merchant, the Infirmary,
// bouts and the career record) lives in the engine; this file adds only the save, which needs the browser's storage.
import { FIELD_TEST_KEY } from "./ladder-status.ts";
import { saveStorage } from "../platform/save-store.ts";
import { nextBest, readSavedRecord, savedForm, type FieldRun, type SavedLadder } from "../../engine/ladder/run.mjs";
import { clearedGrade, gradePay } from "../../engine/ladder/pay-grades.mjs";
import { recordPayGrade } from "../career/personnel.ts";
import { careerStore } from "../career/career.ts";
import packs from "../../content/packs.json" with { type: "json" };

export * from "../../engine/ladder/run.mjs";
export type { Boon, Offer } from "../../engine/ladder/kit.mjs";

// ---------- Storage ----------

const KEY = FIELD_TEST_KEY;

export function readFieldTest(): SavedLadder {
  try { return readSavedRecord(JSON.parse(saveStorage.getItem(KEY) ?? "null")); } catch { /* unreadable: start clean */ }
  return readSavedRecord(null);
}

/**
 * Save `run`. `base` is the run the page last read or wrote: when the save no longer holds it (another tab played on,
 * or a cloud restore landed), nothing is written and the saved record comes back, so a page that fell behind can never
 * undo a finished run, replay a stop or count a run twice. Without storage the run lasts the visit, unguarded.
 */
export function writeFieldTest(run: FieldRun | null, base?: FieldRun | null): SavedLadder {
  const saved = readFieldTest();
  if (base !== undefined && saveStorage.available && savedForm(saved.run) !== savedForm(base)) return saved;
  const best = nextBest(saved.best, saved.run, run);
  try { saveStorage.setItem(KEY, JSON.stringify({ run, best })); } catch { /* storage blocked: the run lasts this visit */ }
  // A won graded run files its Pay Grade on the fighter's Personnel File (every way a run ends saves through here).
  if (run && clearedGrade(run)) fileClearedGrade(run.fighterId, clearedGrade(run));
  return { run, best };
}

/**
 * A cleared Pay Grade: stamped on the Personnel File, and its first clear per fighter paid through the career's one-time
 * grant (receipt `pay-grade:<fighter>:<grade>`, so it pays once however often the run is saved). The pay is the
 * `pay-grades` idea rule; while that rule is off it pays nothing.
 */
function fileClearedGrade(fighterId: string, grade: number) {
  recordPayGrade(fighterId, grade);
  const merit = gradePay(packs.earnRules, grade).merit ?? 0;
  if (merit > 0) careerStore.grantRewards({ receiptId: `pay-grade:${fighterId}:${grade}`, mode: "field-test", rewards: [{ kind: packs.levelTrack.currency, count: merit }] });
}
