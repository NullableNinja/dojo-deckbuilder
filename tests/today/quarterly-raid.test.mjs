// The Quarterly Review on Bosses V3 (app/today/quarterly-raid.ts, docs/bosses-v3.md §5): behind the same switch as
// Boss Blitz (content/bosses/v3/roster.json `live`). Off, the review is today's Quick Duel. On (in the Second Printing),
// your team of three meets the week's Regional Manager raid: its agenda drawn by the week's seed, its Equipment, the
// same for everyone that week. The coached auto-battle and its scoring are unchanged.
import assert from "node:assert/strict";
import test from "node:test";
import { attemptLive, raidBench, weeklySetup } from "../../app/today/quarterly-raid.ts";
import { REVIEW, reviewFor, reviewSetup } from "../../app/today/quarterly-review.ts";
import { coach, playStretch, reviewDamage, reviewDone, startReview } from "../../app/today/quarterly-coaching.ts";
import { agendaEncounter } from "../../engine/bosses/v3/content.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { LEGACY_EDITION, withEdition } from "../../app/play/editions.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const WEEK = "2026-W51";
const LEAD = "DDB-CHR-CORE-004";
const OWNED = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-004", "DDB-CHR-CORE-007", "DDB-CHR-CORE-012"];
const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");

test("the switch off, or a review outside the Second Printing, keeps today's Quick Duel", () => {
  const quick = reviewSetup(WEEK, LEAD, "second-printing");
  assert.deepEqual(weeklySetup(WEEK, LEAD, OWNED, "second-printing", false), { ...quick, mode: "quick-duel", fighters: [quick.fighterId, quick.opponentId] });
  assert.equal(weeklySetup(WEEK, LEAD, OWNED, LEGACY_EDITION, true).mode, "quick-duel", "V3 deals only in the Second Printing");
});

test("your fighter leads two fighters you own, in catalog order; a short collection is topped up from the catalog", () => {
  assert.deepEqual(raidBench(LEAD, OWNED), ["DDB-CHR-CORE-001", "DDB-CHR-CORE-007"]);
  const short = raidBench(LEAD, [LEAD]);
  assert.equal(short.length, 2);
  assert.ok(!short.includes(LEAD));
});

test("switched on, the review is the week's Regional Manager raid: its agenda, its Equipment, your team of three", () => {
  const setup = weeklySetup(WEEK, LEAD, OWNED, "second-printing", true);
  const week = reviewFor(WEEK, "second-printing");
  assert.equal(setup.mode, "dojo-drama");
  assert.deepEqual(setup.rosters, [[LEAD, ...raidBench(LEAD, OWNED)]]);
  assert.equal(setup.bossRevision, 3);
  assert.deepEqual(setup.bossEncounters, [agendaEncounter(week.seed)]);
  assert.deepEqual(setup.position.seats[1], { equipment: [week.equipment] });
  assert.deepEqual(setup.event, { kind: "weekly", id: WEEK });
  assert.equal(setup.opponentId, week.bossId, "the reel shows this week's fighter as the Manager");
  assert.deepEqual(weeklySetup(WEEK, "DDB-CHR-CORE-001", OWNED, "second-printing", true).bossEncounters, setup.bossEncounters, "the same agenda for everyone that week");
});

test("a coached raid plays to a finish on V3, scores the damage dealt, and its save replays it", () => {
  const { opponentId: _shown, fighterId: _lead, edition: _edition, ...setup } = weeklySetup(WEEK, LEAD, OWNED, "second-printing", true);
  const review = startReview({ ...setup, table });
  assert.equal(review.session.game.constructor.name, "SecondPrintingBossV3Game");
  let stretch = playStretch(review);
  for (let call = 0; !stretch.done && call < 10; call += 1) { coach(review, "all-out"); stretch = playStretch(review); }
  assert.ok(reviewDone(review));
  const boss = review.session.game.boss;
  assert.equal(reviewDamage(review), REVIEW.bossHp - boss.hp, "the score is the Manager's HP lost");
  assert.ok(reviewDamage(review) > 0);
  const replayed = EngineSession.restore(review.session.save());
  assert.equal(replayed.game.boss.hp, boss.hp);
});

test("a raid attempt keeps its team, so a resumed attempt replays the same bout whatever you collect meanwhile", async () => {
  const { memoryStorage } = await import("../equivalence/harness.mjs");
  const { resetSaveBackends, setSaveBackend } = await import("../../app/platform/save-store.ts");
  const { readReview, startCoachedAttempt } = await import("../../app/today/quarterly-review.ts");
  const storage = memoryStorage();
  setSaveBackend("local", () => storage);
  try {
    const team = [LEAD, ...raidBench(LEAD, OWNED)];
    startCoachedAttempt(WEEK, LEAD, "second-printing", "2026-12-16", team);
    assert.deepEqual(readReview(WEEK).active.team, team);
    const resumed = weeklySetup(WEEK, LEAD, [LEAD], "second-printing", true, readReview(WEEK).active.team);
    assert.deepEqual(resumed.rosters, [team], "the saved team, not today's collection");
  } finally { resetSaveBackends(); }
});

test("a paused attempt keeps the Boss rules it was dealt when the V3 switch flips (lead review of the Bosses V3 stack, P3)", async () => {
  const { memoryStorage } = await import("../equivalence/harness.mjs");
  const { resetSaveBackends, setSaveBackend } = await import("../../app/platform/save-store.ts");
  const { readReview, startCoachedAttempt, closeCoachedAttempt } = await import("../../app/today/quarterly-review.ts");
  const storage = memoryStorage();
  setSaveBackend("local", () => storage);
  try {
    // Started with the switch off: today's Quick Duel. Resumed with it on: still the same Quick Duel.
    const quick = weeklySetup(WEEK, LEAD, OWNED, "second-printing", attemptLive(undefined, false));
    const paused = startCoachedAttempt(WEEK, LEAD, "second-printing", "2026-12-16", undefined, quick.bossRevision);
    const active = readReview(WEEK).active;
    assert.equal(active.bossRevision, undefined);
    assert.deepEqual(weeklySetup(WEEK, LEAD, OWNED, "second-printing", attemptLive(active, true), active.team), quick);
    closeCoachedAttempt(WEEK, paused.id);
    // Started with the switch on: the raid. Resumed with it off: still the raid.
    const raid = weeklySetup(WEEK, LEAD, OWNED, "second-printing", attemptLive(undefined, true));
    startCoachedAttempt(WEEK, LEAD, "second-printing", "2026-12-16", raid.rosters[0], raid.bossRevision);
    const raiding = readReview(WEEK).active;
    assert.equal(raiding.bossRevision, 3);
    assert.deepEqual(weeklySetup(WEEK, LEAD, OWNED, "second-printing", attemptLive(raiding, false), raiding.team), raid);
  } finally { resetSaveBackends(); }
});

test("Next milestone shows the table the attempt is paid on, whichever way the switch is set (economy lane's P2, wired after #278)", async () => {
  const { attemptMilestones } = await import("../../app/today/quarterly-raid.ts");
  const { reviewMilestones } = await import("../../app/today/quarterly-review.ts");
  const quickTable = reviewMilestones(null), raidTable = reviewMilestones(3);
  assert.notDeepEqual(quickTable, raidTable, "the two rules pay on different tables (the case is not vacuous)");
  for (const live of [true, false]) {
    assert.deepEqual(attemptMilestones("second-printing", { edition: "second-printing" }, live), quickTable, `a paused Quick Duel attempt (switch ${live})`);
    assert.deepEqual(attemptMilestones("second-printing", { edition: "second-printing", bossRevision: 3 }, live), raidTable, `a paused raid (switch ${live})`);
  }
  assert.deepEqual(attemptMilestones("second-printing", undefined, true), raidTable, "a new attempt follows the switch");
  assert.deepEqual(attemptMilestones("second-printing", undefined, false), quickTable);
});
