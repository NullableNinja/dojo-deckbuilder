// Former Employees, app side (ideas 7 + 8): the local file of your own past Ladder runs as ghosts, and the staffing a
// new run takes from it and the Temp Agency. The rules (which bouts a ghost takes, how it is seated, which files a win
// closes) live in engine/ladder/ghost-staffing.mjs; this file adds only the save. Every finished or lost run files a
// ghost (cap FILE_CAP, oldest out); beating one on a later run closes its file. Cloud ghosts come later (lane 39).
import { defineRecord, type RecordStore } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { floorReached, stopsFor, type FieldRun } from "../../engine/ladder/run.mjs";
import { beatenFiles, ghostKey, legalGhosts, staffRun, type Ghost } from "../../engine/ladder/ghost-staffing.mjs";

/** How many of your own former employees the file keeps; the oldest goes first. */
export const FILE_CAP = 20;
/** The handle your own ghosts carry (the cloud's ghosts carry profile handles instead). */
export const OWN_HANDLE = "Former Employee";

export type FormerEmployees = { files: Ghost[] };

/** The file: only legal ghosts are kept (an edited or outdated save drops the bad ones), newest last, capped. */
export const formerEmployeesRecord = defineRecord<FormerEmployees>({ label: "Former Employees record",
  key: saveKey("paper-fu-former-employees-v1"),
  version: 1,
  parse: (value) => (value && typeof value === "object" ? { files: legalGhosts((value as { files?: unknown }).files).slice(-FILE_CAP) } : null),
  empty: () => ({ files: [] }),
});

/** The ghost a finished run leaves: its fighter, the cards it added, the floor it reached. Null while it is active. */
export function ghostOfRun(run: FieldRun): Ghost | null {
  if (run.status === "active") return null;
  return legalGhosts([{ handle: OWN_HANDLE, fighter: run.fighterId, deck: run.added.slice(0, 40), floor: floorReached(run), seed: run.seed }])[0] ?? null;
}

/** The file after a save of `next` (the run before it was `previous`): a run that just finished is filed, and every
 * former employee it beat at a staffed stop is closed. Pure. */
export function nextFiles(files: Ghost[], previous: FieldRun | null | undefined, next: FieldRun | null): Ghost[] {
  if (!next) return files;
  const closed = new Set(beatenFiles(previous, next));
  let kept = closed.size ? files.filter((ghost) => !closed.has(ghostKey(ghost))) : files;
  const finishedNow = next.status !== "active" && !(previous?.id === next.id && previous.status !== "active");
  const ghost = finishedNow ? ghostOfRun(next) : null;
  if (ghost && !kept.some((file) => ghostKey(file) === ghostKey(ghost))) kept = [...kept, ghost].slice(-FILE_CAP);
  return kept;
}

/** File the save of `next` (called by the Ladder's save, app/ladder/ladder-run.ts). Writes only when the file changes. */
export function fileFormerEmployees(previous: FieldRun | null | undefined, next: FieldRun | null, store?: RecordStore | null) {
  const current = formerEmployeesRecord.read(store);
  const files = nextFiles(current.files, previous, next);
  if (files !== current.files) formerEmployeesRecord.write({ files }, store);
}

/** A new run with its staff picked: your own former employees first, then the Temp Agency. Unstaffed, it is unchanged. */
export function withStaff(run: FieldRun, store?: RecordStore | null): FieldRun {
  const staff = staffRun({ seed: run.seed, fighterId: run.fighterId, stops: stopsFor(run), own: formerEmployeesRecord.read(store).files });
  return staff.length ? { ...run, staff } : run;
}
