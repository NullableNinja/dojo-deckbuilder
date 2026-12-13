// One shape for a mode's progress on this device: a stored record, the tally the rewards read, and filing a change
// that reports the progress before and after (so a verdict can say "passed now" or "card full"). Framework-free.
//
// The record underneath is `StoredRecord<T>`: the read/write/update shape of lane 10's `defineRecord<T>` (app/platform).
// Until that lands, any object with the same three methods works; once it does, a tracker is
// `defineProgress({ record: defineRecord({ key, version, parse, empty }), tally })` with no change here.
//
// Adopt where the shape is equal (Simple Design rule 4; Clean Code sweep lanes 41-46, one folder at a time), keeping
// each save key, its bytes and its parser:
// - app/learn/kata-progress.ts (readKataProgress, recordAttempt, kataTally)
// - app/learn/fundamentals-progress.ts (readFundamentals, fileExam, examsPassed)
// - app/today/job-progress.ts (readJobProgress, writeJobProgress, jobTally)
// Not trackers of this shape: app/career/belt-progress.ts reads the live engine seat (nothing stored), and
// app/collection/series-progress.ts derives its tally from the career store; leave both as they are.

/** A stored record: lane 10's `defineRecord` result, or anything with the same shape. */
export interface StoredRecord<T> {
  read(): T;
  write(value: T): void;
  update(change: (value: T) => T): T;
}

/** What filing a change reports: the progress before it and after it. */
export type Filed<T> = { before: T; after: T };

export interface ProgressTracker<T, Tally> {
  /** The progress on this device (the record's fallback when storage is blocked or unreadable). */
  read(): T;
  /** The counts the rewards and the Wardrobe read, from the stored progress or the given one. */
  tally(progress?: T): Tally;
  /** Apply a pure change and store it; reports before and after. A change that returns its input writes nothing. */
  file(change: (progress: T) => T): Filed<T>;
}

export function defineProgress<T, Tally>({ record, tally }: { record: StoredRecord<T>; tally: (progress: T) => Tally }): ProgressTracker<T, Tally> {
  return {
    read: () => record.read(),
    tally: (progress = record.read()) => tally(progress),
    file(change) {
      const before = record.read();
      const after = change(before);
      if (after !== before) record.write(after);
      return { before, after };
    },
  };
}
