// The Quarterly Review (app/today/quarterly-review.ts): the weekly boss's week, its seeded table, the bout as an engine
// position, and the milestones that pay once a week (engine/economy/collection.mjs applyWeeklyBoss).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REVIEW, equipmentRule, fightersIn, nextPayWords, reviewCardName, reviewFor, reviewSetup, weekKey } from "../../app/today/quarterly-review.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const fighters = JSON.parse(readFileSync(new URL("../../app/data/cards.json", import.meta.url), "utf8")).cards.filter((card) => card.cardType === "Character");

test("weeks are ISO weeks, Monday to Sunday", () => {
  assert.equal(weekKey(new Date(2026, 11, 5)), "2026-W49");
  assert.equal(weekKey(new Date(2026, 11, 6)), "2026-W49", "Sunday ends the week");
  assert.equal(weekKey(new Date(2026, 11, 7)), "2026-W50", "Monday starts the next");
  assert.equal(weekKey(new Date(2024, 11, 30)), "2025-W01");
  assert.equal(weekKey(new Date(2027, 0, 3)), "2026-W53");
});

test("the week fixes the Regional Manager, its Equipment and the shuffle; you never fight yourself", () => {
  assert.deepEqual(reviewFor("2026-W49"), reviewFor("2026-W49"));
  assert.notDeepEqual(reviewFor("2026-W49"), reviewFor("2026-W50"));
  const { bossId } = reviewFor("2026-W49");
  const setup = reviewSetup("2026-W49", bossId);
  assert.notEqual(setup.opponentId, bossId);
  assert.equal(setup.position.seats[1].hp, REVIEW.bossHp);
  assert.deepEqual(setup.event, { kind: "weekly", id: "2026-W49" });
});

test("an attempt is a normal Quick Duel against a Manager with the review's HP and Equipment", () => {
  const review = reviewFor("2026-W49");
  const fighter = fighters.find((card) => card.catalogId !== review.bossId).catalogId;
  const setup = reviewSetup("2026-W49", fighter);
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [0], rulesVersion: "test", difficulty: setup.difficulty, position: setup.position, table: withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing") });
  const boss = session.game.players[1];
  assert.equal(boss.maxHp, REVIEW.bossHp);
  assert.ok(boss.equipment.some((card) => card.catalogId === review.equipment));
});

// ---------- The Equipment, drawn from the cards the Second Printing deals (docs/second-printing-bosses-plan.md, 3d) ----------

const runtime = JSON.parse(readFileSync(new URL("../../content/editions/second-printing/runtime.json", import.meta.url), "utf8")).cards;
const yearOfWeeks = Array.from({ length: 52 }, (_, index) => `2027-W${String(index + 1).padStart(2, "0")}`);

test("the draw of past weeks does not move: Manager and seed are pinned (the Equipment is the Second Printing's)", () => {
  const pinned = [["2026-W45", "DDB-CHR-CORE-031", 1900864373], ["2026-W46", "DDB-CHR-CORE-011", 1680843382], ["2026-W47", "DDB-CHR-CORE-032", 1460822390], ["2026-W48", "DDB-CHR-CORE-002", 466169967], ["2026-W49", "DDB-CHR-CORE-023", 246148975], ["2026-W50", "DDB-CHR-CORE-014", 838465068]];
  for (const [week, bossId, seed] of pinned) {
    assert.deepEqual(reviewFor(week), reviewFor(week, "second-printing"), "the Second Printing is the default");
    const review = reviewFor(week);
    assert.deepEqual([review.bossId, review.seed], [bossId, seed], week);
  }
});

test("the Equipment follows the content rule: a Second Printing card of those subtypes, never a hand-picked ID", () => {
  for (const week of yearOfWeeks) {
    const review = reviewFor(week);
    const card = runtime.find((entry) => entry.catalogId === review.equipment);
    assert.ok(card, `${week}: ${review.equipment} is dealt in the Second Printing`);
    assert.ok(REVIEW.bossEquipment.subtypes.includes(card.subtype), `${week}: ${card.subtype}`);
    assert.equal(reviewCardName(review.equipment), card.name);
    assert.equal(reviewSetup(week, "DDB-CHR-CORE-001").edition, "second-printing", "the setup carries its printing");
  }
  assert.ok(new Set(yearOfWeeks.map((week) => reviewFor(week).equipment)).size > 1, "the weeks deal different Equipment");
});

test("every week of a year builds on the Second Printing, with the Manager holding its Equipment", () => {
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  for (const week of yearOfWeeks) {
    const setup = reviewSetup(week, "DDB-CHR-CORE-004", "second-printing");
    const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [0], rulesVersion: "test", difficulty: setup.difficulty, position: setup.position, table });
    assert.equal(session.setup.edition, "second-printing", week);
    const boss = session.game.players[1];
    assert.equal(boss.maxHp, REVIEW.bossHp, week);
    assert.ok(boss.equipment.some((card) => card.catalogId === setup.position.seats[1].equipment[0]), `${week}: the Manager holds ${setup.position.seats[1].equipment[0]}`);
  }
});

test("milestones pay once a week each: a better attempt pays only the milestones it newly reaches", () => {
  const economy = loadEconomy({ packs, stamps: null });
  const milestones = packs.earnRules.weeklyBoss.milestones;
  let state = economy.newCareer({ profileId: "qr", createdAt: "2026-12-05T00:00:00Z", rngSeed: 2 });
  const first = economy.applyWeeklyBoss(state, { week: "2026-W49", damage: milestones[1].damage });
  assert.equal(first.payroll.lines.length, 2);
  state = first.state;
  assert.equal(economy.applyWeeklyBoss(state, { week: "2026-W49", damage: milestones[1].damage }).payroll.reason, "already-paid");
  const better = economy.applyWeeklyBoss(state, { week: "2026-W49", damage: milestones[3].damage });
  assert.deepEqual(better.payroll.lines.map((line) => line.times), [milestones[2].damage, milestones[3].damage]);
  assert.equal(economy.applyWeeklyBoss(better.state, { week: "2026-W50", damage: milestones[0].damage }).payroll.lines.length, 1, "a new week pays again");
});

test("a week whose milestone table changes mid-week (V2 filed, then a V3 attempt) pays each rank once", () => {
  const economy = loadEconomy({ packs, stamps: null });
  const v2 = packs.earnRules.weeklyBoss.milestones;
  const v3 = packs.earnRules.weeklyBoss.milestonesByBossRevision["3"];
  let state = economy.newCareer({ profileId: "qr-flip", createdAt: "2026-12-05T00:00:00Z", rngSeed: 2 });
  state = economy.applyWeeklyBoss(state, { week: "2026-W52", damage: v2[2].damage }).state;
  const v3Attempt = economy.applyWeeklyBoss(state, { week: "2026-W52", damage: v3[2].damage, bossRevision: 3 });
  assert.equal(v3Attempt.payroll.reason, "already-paid", "V3's first three ranks are the three V2 already paid");
  const better = economy.applyWeeklyBoss(state, { week: "2026-W52", damage: v3[3].damage, bossRevision: 3 });
  assert.deepEqual(better.payroll.lines.map((line) => line.times), [v3[3].damage], "only rank 4 pays");
  assert.equal(better.payroll.merit, v3[3].merit ?? 0);
  assert.equal(economy.applyWeeklyBoss(better.state, { week: "2026-W53", damage: v3[0].damage, bossRevision: 3 }).payroll.lines.length, 1, "a new week pays rank 1 again");
});

test("W2-08: the line under Start names the next milestone and what it pays", () => {
  assert.equal(nextPayWords({ damage: 20, merit: 40 }), "Next: 20 damage → 40 Merit");
  assert.equal(nextPayWords({ damage: 40, merit: 60, "ticket-stub": 1 }), "Next: 40 damage → 60 Merit + a Ticket Stub");
  assert.equal(nextPayWords({ damage: 90, merit: 100, "booster-ticket": 1 }), "Next: 90 damage → 100 Merit + a Booster Ticket");
  assert.equal(nextPayWords(undefined), "Every milestone paid this week");
});

test("W2-08: the equipment chip shows the card's first rule, without its Hands cost", () => {
  assert.equal(equipmentRule("2 Hands. High / Mid Armor DEF 2 while equipped. Discard it when broken."), "High / Mid Armor DEF 2 while equipped.");
  assert.equal(equipmentRule("1 Hand. Draw a card"), "Draw a card.");
  assert.equal(equipmentRule(undefined), "");
});

// ---------- The coached auto-battle (owner decision 185) ----------
import { coachedPolicy, validateGamePlan } from "../../engine/bots/difficulty.mjs";
import { COACHING, PLANS, callRounds, coach, playStretch, reviewDone, startReview, takeOverReview } from "../../app/today/quarterly-coaching.ts";
import { controlSummary } from "../../engine/bout/control.mjs";
import { isPerson } from "../../engine/seat-control.mjs";
import { fileDamage, readReview, spendAttempt } from "../../app/today/quarterly-review.ts";
import { memoryStorage } from "../equivalence/harness.mjs";
import { resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";

const coachTable = (edition = "first-printing") => withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, edition);
function coachedRun(week, fighterId, calls, edition = "first-printing") {
  const setup = reviewSetup(week, fighterId, edition);
  const review = startReview({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], table: coachTable(edition), difficulty: setup.difficulty, position: setup.position, event: setup.event });
  const stretches = [playStretch(review)];
  while (!stretches.at(-1).done) { coach(review, calls[Math.min(stretches.length - 1, calls.length - 1)]); stretches.push(playStretch(review)); }
  return { review, session: review.session, stretches, damage: stretches.at(-1).damage };
}

test("every coaching plan is a valid game plan, and bad habits are refused", () => {
  assert.ok(PLANS.some((plan) => plan.id === COACHING.opening));
  for (const plan of PLANS) assert.deepEqual(validateGamePlan(plan.habits), [], plan.id);
  assert.match(validateGamePlan({ cheat: true })[0], /unknown habit/);
  assert.match(validateGamePlan({ skipDefenseChance: 2 })[0], /cannot be/);
  assert.throws(() => coachedPolicy("master", { market: "everything" }));
});

test("a coached review pauses at the call rounds, ends on a finish and scores the damage dealt", () => {
  const { review, session, stretches, damage } = coachedRun("2026-W49", "DDB-CHR-CORE-004", ["cover-up"]);
  assert.ok(reviewDone(review));
  assert.deepEqual(callRounds().slice(0, 2), [COACHING.firstRound, COACHING.firstRound + COACHING.every]);
  assert.ok(stretches.length <= COACHING.calls + 1, "never more calls than the content allows");
  for (const stretch of stretches.slice(0, -1)) assert.equal(stretch.beats.at(-1).kind, "break");
  assert.equal(stretches.at(-1).beats.at(-1).kind, "finish");
  assert.equal(damage, REVIEW.bossHp - session.game.players[1].hp);
  assert.deepEqual(review.calls.slice(0, 2), [COACHING.opening, "cover-up"]);
});

test("the same calls give the same bout; the calls can change it", () => {
  const calls = ["all-out", "cover-up"];
  assert.equal(coachedRun("2026-W48", "DDB-CHR-CORE-001", calls).damage, coachedRun("2026-W48", "DDB-CHR-CORE-001", calls).damage);
  const outcomes = new Set(["by-the-book", "all-out", "cover-up"].map((plan) => coachedRun("2026-W48", "DDB-CHR-CORE-007", [plan]).damage));
  assert.ok(outcomes.size > 1, "the plans make a difference");
});

test("a coached review plays to a finish on the Second Printing at Master difficulty", () => {
  const { review, session, stretches, damage } = coachedRun("2026-W49", "DDB-CHR-CORE-004", ["all-out", "cover-up"], "second-printing");
  assert.ok(reviewDone(review));
  assert.equal(session.setup.edition, "second-printing");
  assert.equal(session.setup.difficulty, REVIEW.difficulty);
  assert.equal(stretches.at(-1).beats.at(-1).kind, "finish");
  assert.equal(damage, REVIEW.bossHp - session.game.players[1].hp);
});

test("a fighter dropped in later never changes a past week's Manager, and can be drawn from its added week on", () => {
  // As content:check --assign records it (content/additions/fighter-ids.json addedWeek) and game:generate files it.
  const added = "2027-W10";
  const grown = [...FIGHTER_CARDS, { catalogId: "DDB-CHR-CORE-099", name: "Temp Examiner", cardType: "Character", deck: "Character Deck", addedWeek: added }];
  const weeks = [...Array.from({ length: 52 }, (_, index) => `2026-W${String(index + 1).padStart(2, "0")}`), ...Array.from({ length: 9 }, (_, index) => `2027-W0${index + 1}`)];
  for (const week of weeks) {
    assert.equal(fightersIn(week, grown).includes("DDB-CHR-CORE-099"), false, week);
    assert.deepEqual(reviewFor(week, "second-printing", grown), reviewFor(week), `${week} keeps its Manager, Equipment and seed`);
  }
  assert.ok(fightersIn(added, grown).includes("DDB-CHR-CORE-099"), "present from its added week");
  const later = Array.from({ length: 400 }, (_, index) => weekKey(new Date(2027, 2, 8 + index * 7, 12)));
  assert.ok(later.every((week) => week >= added));
  assert.ok(later.some((week) => reviewFor(week, "second-printing", grown).bossId === "DDB-CHR-CORE-099"), "drawn in some week from then on");
});

// ---------- Coaching calls in the control log, and Take over (lane 18, docs/auto-play.md) ----------
const SP = "second-printing";

test("the coaching calls are control entries: the review replays from its save alone", () => {
  const { review, session } = coachedRun("2026-W49", "DDB-CHR-CORE-004", ["all-out", "cover-up"], SP);
  const changes = review.calls.filter((plan, index) => index > 0 && plan !== review.calls[index - 1]);
  assert.ok(changes.length >= 1, "at least one call changed the plan");
  const saved = JSON.parse(JSON.stringify(session.save()));
  assert.equal(saved.format, 2);
  assert.deepEqual(saved.setup.controllers[0].plan, COACHING.opening, "your agent starts on the opening plan");
  assert.deepEqual(saved.control.filter((entry) => entry.seat === 0).map((entry) => entry.controller.plan), changes);
  assert.ok(saved.control.every((entry) => entry.controller.kind === "auto"), "a call is auto { style, plan }, never a computer steer");
  const restored = EngineSession.restore(saved);
  assert.ok(restored);
  assert.deepEqual(restored.decisions, session.decisions);
  assert.deepEqual(restored.game.players.map((player) => player.hp), session.game.players.map((player) => player.hp));
  assert.equal(restored.game.winner, session.game.winner);
  assert.deepEqual(restored.control, session.control, "the log alone says which plan made each decision");
  // Cut before the last call and played on with nobody steering, the restored bout follows the calls up to the cut.
  const last = saved.control.at(-1);
  const before = EngineSession.restore({ ...saved, decisions: saved.decisions.slice(0, last.at), control: saved.control.slice(0, -1) });
  before.steer(0, last.controller);
  before.runToEnd();
  assert.deepEqual(before.decisions, session.decisions, "the call's control entry plays the same bout");
});

test("take over cuts at the beat on screen: your seat is yours from the cut, filed under the week's review", () => {
  const week = "2026-W49";
  const setup = reviewSetup(week, "DDB-CHR-CORE-004", SP);
  const review = startReview({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], table: coachTable(SP), difficulty: setup.difficulty, position: setup.position, event: setup.event });
  playStretch(review);
  coach(review, "all-out");
  const from = review.shown;
  const stretch = playStretch(review);
  const beat = stretch.beats.find((entry) => "at" in entry && entry.kind === "attack");
  const eventIndex = from + beat.at;
  const saved = takeOverReview(review, eventIndex, week);
  assert.deepEqual(saved.setup.event, { kind: "weekly", id: week });
  assert.deepEqual(saved.setup.humanSeats, [0]);
  assert.equal(saved.control.at(-1).seat, 0);
  assert.ok(isPerson(saved.control.at(-1).controller), "coaching ends at the cut");
  assert.ok(saved.decisions.length < review.session.decisions.length);
  const taken = EngineSession.restore(saved);
  assert.ok(taken && !taken.over);
  assert.ok(taken.game.events.length > eventIndex, "the beat on screen has happened");
  assert.equal(taken.game.players[1].maxHp, REVIEW.bossHp, "the Regional Manager keeps its review HP");
  assert.ok(taken.personToAct() || taken.waitingOn() !== 0 || taken.game.pendingChoice, "the mat waits on its person or the Manager");
  assert.equal(taken.canAuto(0), false, "the mat offers no Auto: nothing hands the seat back to a plan");
  const summary = controlSummary(taken, 0);
  assert.ok(summary.autoTurns >= 1 && summary.turns >= summary.autoTurns, "the turns before the cut are still the agent's");
});

test("the review's record (paper-fu-quarterly-review-v1) round-trips: attempts, best and last week survive a reload", () => {
  const storage = memoryStorage();
  setSaveBackend("local", () => storage);
  try {
    const key = saveKey("paper-fu-quarterly-review-v1");
    assert.ok(spendAttempt("2026-W49", "2026-12-05"));
    fileDamage("2026-W49", 42, "DDB-CHR-CORE-004");
    const stored = JSON.parse(storage.getItem(key));
    assert.deepEqual(stored, { week: "2026-W49", best: 42, bestFighter: "DDB-CHR-CORE-004", attempts: { "2026-12-05": 1 }, lastWeek: null });
    assert.deepEqual(readReview("2026-W49"), stored, "read back exactly as written");
    assert.deepEqual(readReview("2026-W50").lastWeek, { week: "2026-W49", best: 42 }, "a new week keeps last week's best");
  } finally { resetSaveBackends(); }
});

test("a completed attempt saves its paid report once and an abandoned attempt stays off the report list", async () => {
  const { closeCoachedAttempt, startCoachedAttempt } = await import("../../app/today/quarterly-review.ts");
  const storage = memoryStorage();
  setSaveBackend("local", () => storage);
  try {
    const week = "2026-W49";
    const day = "2026-12-05";
    const first = startCoachedAttempt(week, "DDB-CHR-CORE-004", SP, day);
    const report = { id: first.id, damage: 42, rounds: 5, match: { merit: 40, counted: 4, tickets: 0, stubs: 0 }, milestones: null };
    assert.equal(closeCoachedAttempt(week, first.id, report), true);
    assert.equal(closeCoachedAttempt(week, first.id, { ...report, damage: 50 }), true);
    assert.deepEqual(readReview(week).reports, [report]);
    assert.equal(readReview(week).active, undefined);
    const second = startCoachedAttempt(week, "DDB-CHR-CORE-004", SP, day);
    assert.equal(closeCoachedAttempt(week, second.id), true);
    assert.equal(readReview(week).attempts[day], 2);
    assert.deepEqual(readReview("2026-W50").reports, [report], "recent reviews survive the next Manager's week");
  } finally { resetSaveBackends(); }
});

test("take over at a call's pause keeps every decision played so far, and none after", () => {
  const week = "2026-W50";
  const setup = reviewSetup(week, "DDB-CHR-CORE-001", SP);
  const review = startReview({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], table: coachTable(SP), difficulty: setup.difficulty, position: setup.position, event: setup.event });
  const first = playStretch(review);
  assert.equal(first.done, false);
  const saved = takeOverReview(review, null, week);
  assert.equal(saved.decisions.length, review.session.decisions.length);
  assert.deepEqual(saved.control, [{ at: saved.decisions.length, seat: 0, controller: { kind: "person" } }]);
  const taken = EngineSession.restore(saved);
  assert.equal(taken.game.events.length, review.session.game.events.length);
});

test("coached weekly match receipts identify Review separately in the Timesheet", async () => {
  const { economy } = await import("../../app/career/career.ts");
  const { matchReceipt } = await import("../../app/career/career-match.ts");
  const week = "2026-W49";
  const { session } = coachedRun(week, "DDB-CHR-CORE-004", ["all-out"], SP);
  const receipt = { ...matchReceipt(session, { auto: true }), day: "2026-12-05" };
  const career = economy.newCareer({ profileId: "coaching-test", createdAt: "2026-12-05", rngSeed: 19 });
  const { payroll, state } = economy.applyMatchResult(career, receipt);
  const charge = payroll.lines.find((line) => line.id === "timesheet");
  assert.ok(payroll.merit > 0);
  assert.equal(charge.source, "quarterly-review");
  assert.equal(state.timesheet.bySource["quarterly-review"], payroll.merit);
  assert.equal(state.timesheet.bySource["ladder-auto"], undefined);
  assert.equal(economy.clearanceWeight("quarterly-review"), economy.clearanceWeight("ladder-auto"));
});

test("a coaching break is captioned before the next round, at the same tape checkpoint", async () => {
  const { captionFor } = await import("../../app/mat/bout-reel.ts");
  const week = "2026-W49";
  const setup = reviewSetup(week, "DDB-CHR-CORE-004", SP);
  const review = startReview({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], table: coachTable(SP), difficulty: setup.difficulty, event: setup.event, position: setup.position });
  const opening = playStretch(review);
  const beat = opening.beats.at(-1);
  assert.equal(beat.kind, "break");
  assert.equal(beat.round, opening.round);
  assert.equal(captionFor(beat, [{ name: "Fighter", maxHp: 25 }, { name: "Regional Manager", maxHp: 250 }], () => ""), `Time out before round ${opening.round}. Fighter looks to the corner.`);
});
