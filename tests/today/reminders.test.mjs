import { test } from "node:test";
import assert from "node:assert/strict";
import { reminderDue, reminderFor } from "../../app/today/reminders.ts";
import copy from "../../content/reminders.json" with { type: "json" };

const task = (id) => ({ id, place: "x", label: id });

test("no open work, no reminder", () => {
  assert.equal(reminderFor([], "2026-12-13"), null);
});

test("the first open task picks the event, and one day always reads the same variant", () => {
  const first = reminderFor([task("job-board"), task("daily-bout")], "2026-12-13");
  assert.equal(first.id, "job-board");
  assert.deepEqual(reminderFor([task("job-board")], "2026-12-13"), first);
});

test("parked runs use their own reminder events", () => {
  assert.equal(reminderFor([task("story-run")], "2026-12-13").id, "parked-story-run");
  assert.equal(reminderFor([task("ladder-run")], "2026-12-13").id, "parked-ladder-run");
});

test("the variant rotates across days", () => {
  const days = Array.from({ length: 14 }, (_, index) => `2026-12-${String(index + 1).padStart(2, "0")}`);
  const titles = new Set(days.map((day) => reminderFor([task("daily-bout")], day).title));
  assert.ok(titles.size > 1);
  for (const title of titles) assert.ok(copy.reminders.some((entry) => entry.id === "daily-bout" && entry.title === title));
});

test("an unknown event falls back to the generic copy", () => {
  assert.equal(reminderFor([task("something-new")], "2026-12-13").id, "generic");
});

test("at most one a day, only when on, granted and with open work", () => {
  const base = { on: true, granted: true, openCount: 2, lastDay: "2026-12-12", dayKey: "2026-12-13" };
  assert.equal(reminderDue(base), true);
  assert.equal(reminderDue({ ...base, lastDay: "2026-12-13" }), false);
  assert.equal(reminderDue({ ...base, on: false }), false);
  assert.equal(reminderDue({ ...base, granted: false }), false);
  assert.equal(reminderDue({ ...base, openCount: 0 }), false);
});
