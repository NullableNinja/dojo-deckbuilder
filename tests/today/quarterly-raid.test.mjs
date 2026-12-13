// The Quarterly Review as a weekly raid (docs/quarterly-review-v2.md; app/today/quarterly-raid.ts): the content is
// valid and fair, the week deals the same raid to everyone, phases move only when their gate holds, the mechanics
// tally counts what the players handled, and the classic review is untouched while the flag is off.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { fairnessProblems, fairnessTable } from "../../engine/bosses/boss-v2-fairness.mjs";
import { triggerHolds } from "../../engine/bosses/boss-v2-encounter.mjs";
import { mechanicsHandled } from "../../engine/bosses/boss-v2-tally.mjs";
import { rosterFits } from "../../engine/bosses/boss-v2-content.mjs";
import { coachedPolicy, validateGamePlan } from "../../engine/bots/difficulty.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { RAID, cycleOrder, raidBossFor, raidFor, raidProblems, raidSetup, raidTeam, weekOrdinal } from "../../app/today/quarterly-raid.ts";
import { REVIEW, fileDamage, raidActive, readReview } from "../../app/today/quarterly-review.ts";
import { COACHING, PLANS, callRounds, coach, planById, playStretch, reviewDamage, reviewDone, reviewPhase, startReview, takeOverReview } from "../../app/today/quarterly-coaching.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { memoryStorage } from "../equivalence/harness.mjs";
import { resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";

const data = await loadSecondPrintingGameData();
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
/** The first week of 2027 that deals this raid Boss. */
const weekOf = (boss) => Array.from({ length: 8 }, (_, index) => `2027-W${String(index + 1).padStart(2, "0")}`).find((week) => raidBossFor(week).id === boss.id);

/** A raid fight on the engine alone: the week's Boss and team, played by `policy` to the end. */
function engineRaid(week, fighterId, policy = policyFor({ level: "certified" })) {
  const setup = raidSetup(week, fighterId);
  const game = createSecondPrintingModeGame(data, { seed: setup.seed, mode: "dojo-drama", rosters: setup.rosters, bossProfiles: setup.bossProfiles, stagePlan: setup.bossStages, bossRevision: setup.bossRevision, bossEncounters: setup.bossEncounters });
  game.run({ policy, maxSteps: 80000 });
  return { setup, game };
}

/** A coached raid through the app's loop: the calls in order (the last repeats), to the end. */
function coachedRaid(week, fighterId, calls) {
  const setup = raidSetup(week, fighterId);
  const { mode, seed, fighters, rosters, bossProfiles, bossStages, bossRevision, bossEncounters, difficulty, event } = setup;
  const review = startReview({ mode, seed, fighters, rosters, table: TABLE, difficulty, event, bossProfiles, bossStages, bossRevision, bossEncounters }, RAID.coaching);
  const stretches = [playStretch(review)];
  const phases = [reviewPhase(review)];
  while (!stretches.at(-1).done) { coach(review, calls[Math.min(stretches.length - 1, calls.length - 1)]); stretches.push(playStretch(review)); phases.push(reviewPhase(review)); }
  return { review, stretches, phases, damage: stretches.at(-1).damage };
}

// ---------- Validity ----------

test("the raid is off by default; only raidRevision 2 deals it", () => {
  assert.equal(raidActive(), false, "content ships with the Regional Manager");
  assert.equal(REVIEW.raidRevision, 1);
  assert.equal(raidActive(2), true);
  for (const flag of [1, "2", true, undefined, null]) assert.equal(raidActive(flag), false, String(flag));
});

test("the raid content is valid: four Bosses, each a revision 2 encounter with its own HP and one coaching plan per phase", () => {
  const { statusRules } = createSecondPrintingModeGame(data, { seed: 1, mode: "dojo-drama", bossRevision: 2, stagePlan: [RAID.stage], bossProfiles: [RAID.bosses[0].encounter.profile] });
  assert.deepEqual(raidProblems(RAID, { statusRules, takenPlanIds: PLANS.map((plan) => plan.id) }), []);
  assert.equal(RAID.bosses.length, 4);
  for (const boss of RAID.bosses) {
    assert.equal(boss.encounter.phases.length, 3, `${boss.id}: three phases`);
    assert.ok(rosterFits(boss.encounter.profile, RAID.stage), `${boss.id}: its Profile fits the raid's stage`);
    assert.ok(boss.encounter.phases.slice(1).every((phase) => phase.trigger), `${boss.id}: every later phase is gated`);
    assert.ok(boss.encounter.phases.some((phase) => (phase.start ?? []).length), `${boss.id}: it brings a mechanic to handle`);
    for (const plan of boss.phasePlans) assert.equal(planById(plan.id), plan, `${plan.id} resolves on replay`);
  }
  const broken = structuredClone(RAID);
  broken.bosses[1].phasePlans.pop();
  broken.bosses[2].phasePlans[0].id = PLANS[0].id;
  broken.bosses[3].phasePlans[1].habits = { aimAtParts: "yes" };
  broken.bosses[0].encounter.hp = 0;
  const problems = raidProblems(broken, { statusRules, takenPlanIds: PLANS.map((plan) => plan.id) }).join(" | ");
  for (const reason of ["one each", "is taken", "aimAtParts cannot be", "hp must be a whole number"]) assert.ok(problems.includes(reason), reason);
});

test("every raid Boss is fair: no Boss turn can K.O. a fighter from full HP, high pressure has a counter", () => {
  const table = fairnessTable(data);
  for (const boss of RAID.bosses) assert.deepEqual(fairnessProblems(table, boss.encounter), [], boss.id);
});

// ---------- The week's raid ----------

test("ISO weeks count on across a year's end", () => {
  assert.equal(weekOrdinal("2027-W01") - weekOrdinal("2026-W53"), 1);
  assert.equal(weekOrdinal("2026-W50") - weekOrdinal("2026-W49"), 1);
  assert.equal(weekOrdinal("1970-W02"), 0);
  assert.throws(() => weekOrdinal("2026-50"), /Not an ISO week/);
});

test("the Bosses rotate: each once per cycle of four weeks, never the same Boss two weeks running", () => {
  const ids = RAID.bosses.map((boss) => boss.id);
  const start = weekOrdinal("2026-W01");
  let previous = null;
  for (let cycle = Math.floor(start / ids.length); cycle < Math.floor(start / ids.length) + 60; cycle += 1) {
    const order = cycleOrder(cycle);
    assert.deepEqual([...order].sort(), ids.map((_, index) => index), `cycle ${cycle} deals every Boss once`);
    for (const index of order) { assert.notEqual(index, previous, `cycle ${cycle}`); previous = index; }
  }
});

test("the week fixes the raid for everyone: Boss, seed, loaned crew; your fighter always leads", () => {
  assert.deepEqual(raidFor("2026-W50"), raidFor("2026-W50"));
  assert.notEqual(raidFor("2026-W50").seed, raidFor("2026-W51").seed);
  assert.deepEqual(raidBossFor("2026-W50"), raidFor("2026-W50").boss);
  const team = raidTeam("2026-W50", "DDB-CHR-CORE-004");
  assert.equal(team.length, RAID.teamSize);
  assert.equal(team[0], "DDB-CHR-CORE-004");
  assert.equal(new Set(team).size, team.length, "no fighter twice");
  for (const lead of team) assert.equal(raidTeam("2026-W50", lead)[0], lead);
  const setup = raidSetup("2026-W50", "DDB-CHR-CORE-004");
  assert.deepEqual(setup.event, { kind: "weekly", id: "2026-W50" });
  assert.equal(setup.bossRevision, 2);
  assert.deepEqual(setup.bossEncounters[0], raidBossFor("2026-W50").encounter);
});

test("the draw of these weeks does not move: Boss and seed are pinned", () => {
  // Recorded once from the seeded rotation; a change to it would move every player's week.
  const pinned = [["2026-W50", "annual-audit", 841336040], ["2026-W51", "trolley-inspection", 1890626169], ["2026-W52", "board-meeting", 792432651], ["2026-W53", "trolley-inspection", 1841722780], ["2027-W01", "recall-notice", 1029630496], ["2027-W02", "annual-audit", 29243756]];
  for (const [week, id, seed] of pinned) assert.deepEqual([raidFor(week).boss.id, raidFor(week).seed], [id, seed], week);
});

// ---------- The fight ----------

test("a raid is a one-stage Boss Blitz under revision 2: the encounter's HP, the carried encounter stamped on the setup", () => {
  const { setup, game } = engineRaid("2026-W50", "DDB-CHR-CORE-004");
  const encounter = setup.bossEncounters[0];
  assert.equal(game.setup.bossRevision, 2);
  assert.equal(game.boss.maxHp, encounter.hp);
  assert.deepEqual(game.setup.bossEncounters, [encounter]);
  assert.equal(game.events.find((event) => event.type === "boss-encounter").encounter, encounter.id);
  assert.ok(game.winner !== null, "it plays to a finish");
  const mismatched = { ...structuredClone(encounter), profile: RAID.bosses.find((boss) => boss.encounter.profile !== encounter.profile).encounter.profile };
  assert.throws(() => createSecondPrintingModeGame(data, { seed: 1, mode: "dojo-drama", bossRevision: 2, stagePlan: [RAID.stage], bossProfiles: [encounter.profile], bossEncounters: [mismatched] }), /is written for/);
});

test("seeded determinism: the same week, fighter and calls give the same raid, tally and all", () => {
  for (const week of ["2026-W50", "2026-W51"]) {
    const first = coachedRaid(week, "DDB-CHR-CORE-001", ["all-out", "cover-up"]);
    const again = coachedRaid(week, "DDB-CHR-CORE-001", ["all-out", "cover-up"]);
    assert.equal(first.damage, again.damage, week);
    assert.deepEqual(first.review.session.decisions, again.review.session.decisions, week);
    assert.deepEqual(mechanicsHandled(first.review.session.game.events), mechanicsHandled(again.review.session.game.events), week);
  }
});

test("phase gating: a phase begins only when its gate holds, forward only, and the coach is called at each new phase", () => {
  for (const boss of RAID.bosses) {
    const setup = raidSetup(weekOf(boss), "DDB-CHR-CORE-004");
    const game = createSecondPrintingModeGame(data, { seed: setup.seed, mode: "dojo-drama", rosters: setup.rosters, bossProfiles: setup.bossProfiles, stagePlan: setup.bossStages, bossRevision: 2, bossEncounters: setup.bossEncounters });
    // Every phase entry after the first, with the facts the gate reads at that moment.
    const entries = [];
    const enter = game.enterV2Phase.bind(game);
    game.enterV2Phase = (index) => { entries.push({ index, facts: structuredClone(game.v2Facts()) }); enter(index); };
    game.run({ policy: coachedPolicy("certified", { aimAtParts: true }), maxSteps: 80000 });
    assert.ok(entries.length >= 1, `${boss.id}: the raid reaches a second phase`);
    entries.forEach(({ index, facts }, at) => {
      assert.ok(index > (entries[at - 1]?.index ?? 0), `${boss.id}: phases move forward`);
      assert.ok(triggerHolds(boss.encounter.phases[index].trigger, facts), `${boss.id}: ${boss.encounter.phases[index].id} begins only when its gate holds`);
    });
    const { review, stretches, phases } = coachedRaid(weekOf(boss), "DDB-CHR-CORE-004", boss.phasePlans.map((plan) => plan.id));
    for (let index = 1; index < phases.length; index += 1) assert.ok(phases[index] >= phases[index - 1], `${boss.id}: the coach never sees a phase go back`);
    assert.ok(stretches.length <= RAID.coaching.calls + boss.encounter.phases.length + 1, `${boss.id}: calls stay bounded`);
    assert.ok(reviewDone(review));
  }
  const gate = RAID.bosses[0].encounter.phases[1].trigger;
  const maxHp = RAID.bosses[0].encounter.hp;
  const at = Math.floor(maxHp * gate.hpFractionAtMost);
  assert.equal(triggerHolds(gate, { hp: at + 1, maxHp, round: 1, brokenParts: [], firedDeadlines: [] }), false);
  assert.equal(triggerHolds(gate, { hp: at, maxHp, round: 1, brokenParts: [], firedDeadlines: [] }), true);
});

test("the mechanics tally counts parts broken and deadlines pushed back, from the events alone", () => {
  const events = [{ type: "boss-phase", index: 0, revision: 2 }, { type: "boss-deadline-postponed", id: "x" }, { type: "boss-part-broken", part: "p" }, { type: "boss-deadline-postponed", id: "x" }, { type: "boss-phase", index: 2, revision: 2 }, { type: "boss-part-hit" }];
  assert.deepEqual(mechanicsHandled(events), { partsBroken: 1, deadlinesPushedBack: 2, handled: 3, deepestPhase: 2 });
  assert.deepEqual(mechanicsHandled([]), { partsBroken: 0, deadlinesPushedBack: 0, handled: 0, deepestPhase: -1 });
  // A real raid with a part: the "break it" habit breaks it; the plain judgement never aims at it.
  const withPart = RAID.bosses.find((boss) => (boss.encounter.phases[0].start ?? []).some((step) => step.verb === "armorPart"));
  const week = weekOf(withPart);
  const aimed = engineRaid(week, "DDB-CHR-CORE-004", coachedPolicy("certified", { aimAtParts: true }));
  const plain = engineRaid(week, "DDB-CHR-CORE-004");
  assert.ok(mechanicsHandled(aimed.game.events).partsBroken >= 1, "aiming breaks the part");
  assert.equal(mechanicsHandled(plain.game.events).partsBroken, 0, "Auto never aims at a part on its own");
  assert.equal(mechanicsHandled(aimed.game.events).partsBroken, aimed.game.v2.brokenParts.length);
});

test("aimAtParts is a game-plan habit: validated, and off it changes nothing", () => {
  assert.deepEqual(validateGamePlan({ aimAtParts: true }), []);
  assert.match(validateGamePlan({ aimAtParts: 1 })[0], /cannot be/);
  const withPart = RAID.bosses.find((boss) => (boss.encounter.phases[0].start ?? []).some((step) => step.verb === "armorPart"));
  const off = engineRaid(weekOf(withPart), "DDB-CHR-CORE-001", coachedPolicy("certified", { aimAtParts: false }));
  const plain = engineRaid(weekOf(withPart), "DDB-CHR-CORE-001");
  assert.deepEqual(off.game.events, plain.game.events, "the habit off plays exactly the level's own game");
});

test("a raid save replays from itself, and Take over hands the seat to the person on the same fight", () => {
  const { review } = coachedRaid("2026-W50", "DDB-CHR-CORE-004", ["by-the-book"]);
  const saved = review.session.save();
  const replayed = EngineSession.restore(saved);
  assert.ok(replayed);
  assert.equal(replayed.game.events.length, review.session.game.events.length);
  assert.equal(reviewDamage(review), replayed.game.boss.maxHp - replayed.game.boss.hp);
  const fresher = startReview({ ...raidSetup("2026-W50", "DDB-CHR-CORE-004"), table: TABLE }, RAID.coaching);
  playStretch(fresher);
  const taken = EngineSession.restore(takeOverReview(fresher, null, "2026-W50"));
  assert.ok(taken && !taken.over);
  assert.equal(taken.game.boss.maxHp, raidBossFor("2026-W50").encounter.hp, "the raid Boss keeps its raid HP");
  assert.deepEqual(taken.setup.event, { kind: "weekly", id: "2026-W50" });
  assert.equal(taken.canAuto(0), false);
});

test("the raid's calls: its own rounds, and the classic review's are unchanged", () => {
  assert.deepEqual(callRounds(RAID.coaching).slice(0, 2), [RAID.coaching.firstRound, RAID.coaching.firstRound + RAID.coaching.every]);
  assert.deepEqual(callRounds(), callRounds(COACHING));
});

// ---------- Personal records ----------

test("a raid files its mechanics as a personal best of their own; the classic record never gains the field", () => {
  const storage = memoryStorage();
  setSaveBackend("local", () => storage);
  try {
    const key = saveKey("paper-fu-quarterly-review-v1");
    fileDamage("2026-W50", 40, "DDB-CHR-CORE-004");
    assert.equal("bestHandled" in JSON.parse(storage.getItem(key)), false, "the classic review files no tally");
    let filed = fileDamage("2026-W50", 30, "DDB-CHR-CORE-004", 3);
    assert.deepEqual([filed.improved, filed.handledImproved, filed.record.best, filed.record.bestHandled], [false, true, 40, 3]);
    filed = fileDamage("2026-W50", 55, "DDB-CHR-CORE-001", 1);
    assert.deepEqual([filed.improved, filed.handledImproved, filed.record.best, filed.record.bestHandled], [true, false, 55, 3]);
    assert.equal(readReview("2026-W50").bestHandled, 3);
    assert.equal(readReview("2026-W51").bestHandled, undefined, "a new week starts its records fresh");
  } finally { resetSaveBackends(); }
});
