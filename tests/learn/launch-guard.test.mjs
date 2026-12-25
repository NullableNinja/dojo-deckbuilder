// A queued launch is kept where the player can edit it, so the mat checks it again: a kind this build launches, its
// mode open at this Clearance Level, and for the clock-keyed paying kinds today's day or week and the seed it deals.
// First, before any module reads the date: "today" is one fixed day, so two reads never straddle a midnight
// (tests/helpers/fixed-today.mjs).
import "../helpers/fixed-today.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { launchRefusal } from "../../app/play/launch-guard.ts";
import { dailyChallenge } from "../../app/today/daily-challenge.ts";

const dailySeed = (day) => dailyChallenge(day).seed;
import { localDayNumber } from "../../app/today/local-day.ts";
import { reviewFor, weekKey } from "../../app/today/quarterly-review.ts";
import { economy } from "../../app/career/career.ts";

const open = { status: "everything", state: null, restoredFromBackup: false };
const newCareer = { status: "career", state: economy.migrateToOneCollection(economy.newCareer({ profileId: "p", createdAt: "2026-12-01T00:00:00Z", rngSeed: 3 })).state, restoredFromBackup: false };

test("the Daily Bout launches only as today's bout, with today's seed", () => {
  const today = localDayNumber();
  assert.equal(launchRefusal({ seed: dailySeed(today), event: { kind: "daily", day: today } }, open), null);
  assert.equal(launchRefusal({ seed: dailySeed(today - 3), event: { kind: "daily", day: today - 3 } }, open), "not-today");
  assert.equal(launchRefusal({ seed: 12345, event: { kind: "daily", day: today } }, open), "wrong-seed", "today's bout with another seed");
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

test("the mat starts a refused launch as an ordinary match: no paying event, no chosen seed", async () => {
  const { checkedLaunch } = await import("../../app/mat/mat-session.ts");
  const forged = { fighterId: "F1", opponentId: "F2", seed: dailySeed(localDayNumber() - 5), event: { kind: "daily", day: localDayNumber() - 5 }, difficulty: "certified" };
  const checked = checkedLaunch(forged);
  assert.equal(checked.event, undefined);
  assert.equal(checked.seed, undefined);
  assert.equal(checked.fighterId, "F1");
  const today = { ...forged, seed: dailySeed(localDayNumber()), event: { kind: "daily", day: localDayNumber() } };
  assert.equal(checkedLaunch(today), today, "today's bout starts as launched");
  const plain = { fighterId: "F1", opponentId: "F2" };
  assert.equal(checkedLaunch(plain), plain);
});
