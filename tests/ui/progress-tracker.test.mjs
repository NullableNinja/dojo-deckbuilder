// defineProgress (app/ui/progress-tracker.ts): one shape for a mode's stored progress. It reads through the record,
// tallies, and files a pure change, reporting before and after; an unchanged result writes nothing.
import assert from "node:assert/strict";
import test from "node:test";
import { defineProgress } from "../../app/ui/progress-tracker.ts";

/** A record in memory with the read/write/update shape of lane 10's defineRecord; it counts writes. */
function memoryRecord(initial) {
  let value = initial;
  const record = { writes: 0, read: () => value, write: (next) => { value = next; record.writes += 1; }, update: (change) => { record.write(change(value)); return value; } };
  return record;
}

const solve = (id) => (progress) => (progress[id] ? progress : { ...progress, [id]: "2026-12-12" });

test("read and tally go through the record", () => {
  const record = memoryRecord({ a: "2026-12-01" });
  const tracker = defineProgress({ record, tally: (progress) => Object.keys(progress).length });
  assert.deepEqual(tracker.read(), { a: "2026-12-01" });
  assert.equal(tracker.tally(), 1);
  assert.equal(tracker.tally({ a: "x", b: "y" }), 2, "a given progress is tallied instead of the stored one");
});

test("file applies the change, stores it and reports before and after", () => {
  const record = memoryRecord({});
  const tracker = defineProgress({ record, tally: (progress) => Object.keys(progress).length });
  const { before, after } = tracker.file(solve("a"));
  assert.deepEqual(before, {});
  assert.deepEqual(after, { a: "2026-12-12" });
  assert.deepEqual(record.read(), after);
  assert.equal(record.writes, 1);
});

test("a change that returns its input writes nothing (filing is idempotent)", () => {
  const record = memoryRecord({ a: "2026-12-01" });
  const tracker = defineProgress({ record, tally: () => 0 });
  const { before, after } = tracker.file(solve("a"));
  assert.equal(before, after);
  assert.equal(record.writes, 0);
});
