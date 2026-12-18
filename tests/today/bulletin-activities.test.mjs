// The Department Bulletin on Home follows its own rule for the three rotating activities (Weekly Incident, Office
// Pool, Department Rivalry): a notice that leads into a mode the player has not opened is left off the cork. They open
// on Today, so they are gated with the same rule Today's schedule uses, and a gated one is not pinned up.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const memory = new Map();
const localStorage = { get length() { return memory.size; }, key: (index) => [...memory.keys()][index] ?? null, getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key), clear: () => memory.clear() };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => localStorage);

const { bulletinActivities } = await import("../../app/today/activity-schedule.ts");
const { BulletinPreview } = await import("../../app/home/bulletin-board.tsx");
const { weeklyActivity } = await import("../../app/home/weekly-activity.ts");
const { noteFinishedBout } = await import("../../app/result/finished-bouts.ts");
const { utcDay } = await import("../../app/today/daily-bout.ts");

const now = Date.UTC(2026, 11, 18, 12);
// The test loader omits portrait images, so give the Weekly Incident a result independent of its fighter art.
noteFinishedBout({ kind: "incident", id: weeklyActivity(utcDay(now)).id, winner: 0, human: 0, seats: [] });

test("the Bulletin's activities are gated with the same rule as Today's", () => {
  const rows = bulletinActivities(now, () => false);
  assert.equal(rows.length, 3);
  for (const row of rows) assert.equal(row.state, "gated", `${row.label} is gated while Today is closed`);
});

test("an open Today leaves them as they were", () => {
  const rows = bulletinActivities(now, () => true);
  assert.deepEqual(rows, bulletinActivities(now));
  assert.ok(rows.every((row) => row.state !== "gated"));
});

test("a gated notice is left off the cork; an open one links to its activity", () => {
  const [, gatedPool] = bulletinActivities(now, () => false);
  const [, openPool] = bulletinActivities(now, () => true);
  assert.equal(renderToStaticMarkup(h(BulletinPreview, { activity: gatedPool, style: "pool" })), "");
  assert.match(renderToStaticMarkup(h(BulletinPreview, { activity: openPool, style: "pool" })), /Open Office Pool/);
});
