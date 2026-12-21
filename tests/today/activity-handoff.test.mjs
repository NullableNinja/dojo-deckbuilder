import test from "node:test";
import assert from "node:assert/strict";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { activityHandoff, activitySaveKey, eventReturn } from "../../app/result/match-events.ts";
import { modeAccess, modeOfRoute } from "../../app/play/mode-unlocks.ts";

test("event handoff matches an exact date and intent, old Job IDs, and a Review attempt", () => {
  const daily = { kind: "daily", day: 20_799 };
  assert.equal(activityHandoff(daily, daily, false), "start");
  assert.equal(activityHandoff(daily, { ...daily, from: "#today" }, true), "resume");
  assert.equal(activityHandoff(daily, { ...daily, day: daily.day + 1 }, true), "replace");
  assert.equal(activityHandoff(daily, { ...daily, practice: true }, true), "replace");
  assert.equal(activityHandoff(daily, null, true), "replace");
  const older = { kind: "contract", id: "2026-12-14/job-01" };
  assert.equal(activityHandoff(older, { ...older, id: `${older.id}/bout` }, true), "resume");
  assert.notEqual(activitySaveKey({ kind: "weekly", id: "2026-W51", attemptId: "a" }), activitySaveKey({ kind: "weekly", id: "2026-W51", attemptId: "b" }));
});

test("campaign handoffs resume only the exact saved bout", () => {
  for (const kind of ["saga", "field-test", "ladder-grudge", "temp-contract"]) {
    const event = { kind, id: "run:1" };
    assert.equal(activityHandoff(event, { ...event, context: { title: "Bout 1" } }, true), "resume");
    assert.equal(activityHandoff(event, { ...event, id: "run:2" }, true), "replace");
    assert.equal(activityHandoff(event, { ...event, kind: "daily" }, true), "replace");
    assert.equal(activityHandoff(event, event, false), "start");
  }
});

test("a new agent may read reward history without opening Today or its event activities", () => {
  assert.equal(modeOfRoute(parseRoute("#today/schedule/rewards")), null);
  for (const hash of ["#today", "#today/schedule", "#today/schedule/weekly-incident", "#today/schedule/office-pool", "#today/schedule/rivalry"]) {
    const mode = modeOfRoute(parseRoute(hash));
    assert.equal(mode?.id, "today", hash);
    assert.equal(modeAccess(mode, { level: 1, used: new Set(), everything: false, unlockLevel: (id) => id === "today" ? 4 : null }).open, false, hash);
  }
});

test("the event schedule and exact Job posting keep their routes through a result return", () => {
  const incident = "#today/schedule/weekly-incident";
  for (const hash of ["#today", "#today/schedule", incident, "#today/schedule/office-pool", "#today/schedule/rivalry", "#today/schedule/rewards", "#today/jobs/2026-12-14/job-01"]) {
    assert.equal(serializeRoute(parseRoute(hash)), hash);
  }
  assert.equal(eventReturn("daily", "#today")?.hash, "#today");
  assert.equal(eventReturn("daily", "#home")?.hash, "#today/daily");
  assert.equal(eventReturn("incident", incident)?.hash, incident);
  assert.equal(eventReturn("incident")?.hash, "#bulletin/weekly-incident");
});
