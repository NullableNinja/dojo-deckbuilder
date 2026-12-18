// The Quarterly Review on Bosses V3 (app/today/quarterly-raid.ts, docs/bosses-v3.md §5): behind the same switch as
// Boss Blitz (content/bosses/v3/roster.json `live`). Off, the review is today's Quick Duel. On (in the Second Printing),
// your team of three meets the week's Regional Manager raid: its agenda drawn by the week's seed, its Equipment, the
// same for everyone that week. The coached auto-battle and its scoring are unchanged.
import assert from "node:assert/strict";
import test from "node:test";
import { handoffFighters, raidBench, weeklySetup } from "../../app/today/quarterly-raid.ts";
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
  assert.deepEqual(weeklySetup(WEEK, LEAD, OWNED, "second-printing"), { ...quick, mode: "quick-duel", fighters: [quick.fighterId, quick.opponentId] });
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

test("Take over opens a raid on the mat as the raid it is: its mode, its team, its own lead (lead review of the V3 stack)", () => {
  const raid = weeklySetup(WEEK, LEAD, OWNED, "second-printing", true);
  assert.deepEqual(handoffFighters({ mode: raid.mode, fighters: raid.fighters, rosters: raid.rosters }), { mode: "dojo-drama", fighterId: LEAD, opponentId: LEAD, team: raid.rosters[0] });
  const quick = weeklySetup(WEEK, LEAD, OWNED, "second-printing", false);
  assert.deepEqual(handoffFighters({ mode: quick.mode, fighters: quick.fighters }), { mode: "quick-duel", fighterId: LEAD, opponentId: quick.opponentId });
});
