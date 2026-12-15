import test from "node:test";
import assert from "node:assert/strict";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { activityHandoff, activitySaveKey, eventReturn } from "../../app/result/match-events.ts";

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

test("the event schedule and exact Job posting keep their routes through a result return", () => {
  const incident = "#today/schedule/weekly-incident";
  for (const hash of ["#today", "#today/schedule", incident, "#today/schedule/office-pool", "#today/schedule/rivalry", "#today/jobs/2026-12-14/job-01"]) {
    assert.equal(serializeRoute(parseRoute(hash)), hash);
  }
  assert.equal(eventReturn("daily", "#today")?.hash, "#today");
  assert.equal(eventReturn("daily", "#home")?.hash, "#today/daily");
  assert.equal(eventReturn("incident", incident)?.hash, incident);
  assert.equal(eventReturn("incident")?.hash, "#home/weekly-incident");
});
