// A queued launch is kept where the player can edit it, so the mat checks it again: a kind this build launches, its
// mode open at this Clearance Level, and for the clock-keyed paying kinds today's day or week and the seed it deals.
import assert from "node:assert/strict";
import test from "node:test";
import { launchRefusal } from "../../app/play/launch-guard.ts";
import { daySeed } from "../../app/today/daily-bout.ts";
import { localDayNumber } from "../../app/today/local-day.ts";
import { reviewFor, weekKey } from "../../app/today/quarterly-review.ts";
import { economy } from "../../app/career/career.ts";

const open = { status: "everything", state: null, restoredFromBackup: false };
const newCareer = { status: "career", state: economy.migrateToOneCollection(economy.newCareer({ profileId: "p", createdAt: "2026-12-01T00:00:00Z", rngSeed: 3 })).state, restoredFromBackup: false };

test("the Daily Bout launches only as today's bout, with today's seed", () => {
  const today = localDayNumber();
  assert.equal(launchRefusal({ seed: daySeed(today), event: { kind: "daily", day: today } }, open), null);
  assert.equal(launchRefusal({ seed: daySeed(today - 3), event: { kind: "daily", day: today - 3 } }, open), "not-today");
  assert.equal(launchRefusal({ seed: 12345, event: { kind: "daily", day: today } }, open), "not-today");
});

test("the Quarterly Review launches only for this week, with its seed", () => {
  const week = weekKey();
  assert.equal(launchRefusal({ seed: reviewFor(week).seed, event: { kind: "weekly", id: week } }, open), null);
  assert.equal(launchRefusal({ seed: reviewFor("2026-W01").seed, event: { kind: "weekly", id: "2026-W01" } }, open), "not-today");
});

test("an unknown kind is refused, and a mode sealed at this level is refused at launch", () => {
  assert.equal(launchRefusal({ seed: 1, event: { kind: "free-money" } }, open), "unknown-kind");
  assert.equal(launchRefusal({ seed: 1, event: { kind: "contract", id: "x" } }, newCareer), "locked");
  assert.equal(launchRefusal({ seed: 1, event: { kind: "orientation" } }, newCareer), null);
  assert.equal(launchRefusal({ seed: 1, event: { kind: "hotseat", id: "d1" } }, open), null);
});
