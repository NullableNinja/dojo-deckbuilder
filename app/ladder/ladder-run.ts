// The Corporate Ladder's run, app side: a thin adapter over the run rules in engine/ladder/run.mjs (types in
// engine/ladder/run.d.mts). Every rule (the walk, the deals, offers, incidents, forks, the merchant, the Infirmary,
// bouts and the career record) lives in the engine; this file adds only the save, which needs the browser's storage,
// and hands each save to the Former Employees file (app/ladder/former-employees.ts).
import { FIELD_TEST_KEY } from "./ladder-status.ts";
import { saveStorage } from "../platform/save-store.ts";
import { fileDirectedChoice } from "../../engine/ladder/directed-progress.mjs";
import { fileDirectedLadderPay, noteDirectedRepeat } from "./ladder-objective-pay.ts";
import { fileFormerEmployees } from "./former-employees.ts";
import { nextBest, readSavedRecord, savedForm, takeOffer, type FieldRun, type SavedLadder } from "../../engine/ladder/run.mjs";
import type { Offer } from "../../engine/ladder/kit.mjs";
import { clearedGrade } from "../../engine/ladder/pay-grades.mjs";
import { recordPayGrade } from "../career/personnel.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { registerReadable, writeGuarded } from "../platform/unreadable-saves.ts";

export * from "../../engine/ladder/run.mjs";
export type { Boon, Offer } from "../../engine/ladder/kit.mjs";

// ---------- Storage ----------

const KEY = FIELD_TEST_KEY;

export function readFieldTest(): SavedLadder {
  try { return readSavedRecord(JSON.parse(saveStorage.getItem(KEY) ?? "null")); } catch (error) { softFailure("ladder save unreadable", error); /* start clean */ }
  return readSavedRecord(null);
}

/**
 * A stored Ladder record this build can read: a plain object whose run, if any, is this build's run version. A version 1
 * run on an older floor plan reads too: it is retired by design, its bests kept (engine/ladder/career-record.mjs).
 */
function ladderReadable(text: string): boolean {
  try {
    const saved = JSON.parse(text);
    if (saved === null) return true;
    if (typeof saved !== "object" || Array.isArray(saved)) return false;
    return saved.run === null || saved.run === undefined || saved.run.version === 1;
  } catch (error) { softFailure("ladder save unreadable", error); return false; }
}
registerReadable(KEY, "Corporate Ladder record", ladderReadable);

export const directLadderChoice = (before: FieldRun, next: FieldRun) => fileDirectedChoice(before, next, Date.now());
/** A take by the player's own hand: the same call the orders make (takeOffer), filed as the player's choice. */
export const takeByHand = (run: FieldRun, offer: Offer) => directLadderChoice(run, takeOffer(run, offer));

/** A scheduled choice or bout may write only while the run it started from is still current. */
export function fieldRunIsCurrent(run: FieldRun) {
  return !saveStorage.available || savedForm(readFieldTest().run) === savedForm(run);
}

/**
 * Save `run`. `base` is the run the page last read or wrote: when the save no longer holds it (another tab played on,
 * or a cloud restore landed), nothing is written and the saved record comes back, so a page that fell behind can never
 * undo a finished run, replay a stop or count a run twice. Without storage the run lasts the visit, unguarded.
 */
export function writeFieldTest(next: FieldRun | null, base?: FieldRun | null): SavedLadder {
  const saved = readFieldTest();
  if (base !== undefined && saveStorage.available && savedForm(saved.run) !== savedForm(base)) return saved;
  const run = next ? noteDirectedRepeat(saved.run, next) : null;
  const best = nextBest(saved.best, saved.run, run);
  const committed = writeGuarded(saveStorage, KEY, JSON.stringify({ run, best }), "Corporate Ladder record", ladderReadable); // blocked: the run lasts this visit
  if (committed && run?.directedStops?.length) fileDirectedLadderPay(run);
  // A won graded run files its Pay Grade on the fighter's Personnel File (every way a run ends saves through here).
  if (run && clearedGrade(run)) recordPayGrade(run.fighterId, clearedGrade(run));
  // Former Employees: a run that just finished files its ghost; a former employee it beat closes its file.
  fileFormerEmployees(saved.run, run);
  return { run, best };
}

