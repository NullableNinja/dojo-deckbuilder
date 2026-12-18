// Mutation sweep 2 (docs/decisions/test-integrity-mutation-sweep-2.md): when a saved Corporate Ladder run moved on
// (app/ladder/ladder-objective-pay.ts noteDirectedRepeat), its directed repeat is prepared against the career; a run
// that did not move, or a profile with no career, reads nothing and leaves the run as it is.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const { noteDirectedRepeat } = await import("../../app/ladder/ladder-objective-pay.ts");

/** A store that counts what was read: `get` for the career, `timesheet` for a repeat being prepared. */
function storeFor(status) {
  const reads = { get: 0, timesheet: 0 };
  const store = {
    get: () => { reads.get += 1; return status === "career" ? { status, state: { claimedGrants: [], receipts: [] } } : { status, state: null }; },
    timesheet: () => { reads.timesheet += 1; return { full: false }; },
  };
  return { store, reads };
}
const before = { id: "run-1", stop: 3, status: "active", directedChoiceTimes: [1] };

test("a run that did not move reads no career", () => {
  const { store, reads } = storeFor("career");
  const same = { ...before };
  assert.equal(noteDirectedRepeat(before, same, store), same);
  assert.deepEqual(reads, { get: 0, timesheet: 0 });
});

test("a run that moved a stop, or only changed status, is prepared against the career", () => {
  for (const after of [{ ...before, stop: 4 }, { ...before, status: "won" }]) {
    const { store, reads } = storeFor("career");
    assert.equal(noteDirectedRepeat(before, after, store), after, "no full timesheet: nothing to add");
    assert.deepEqual(reads, { get: 1, timesheet: 1 }, JSON.stringify(after));
  }
});

test("a profile with no career leaves the run as it is", () => {
  const { store, reads } = storeFor("guest");
  const after = { ...before, stop: 4 };
  assert.equal(noteDirectedRepeat(before, after, store), after);
  assert.deepEqual(reads, { get: 1, timesheet: 0 });
});
