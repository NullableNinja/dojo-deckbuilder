// Boss rules revision 3 (docs/bosses-v3.md): encounters given by the setup, the Boss's own Arsenal, answers that crack
// Composure, Flustered turns, wind-ups, the boss-memo condition and procedure family, and fairness. The encounters here
// are test fixtures built from shipped Boss cards, not the V3 roster.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { SecondPrintingBossV3Game } from "../../engine/bosses/boss-v3-game.mjs";
import { arsenalErrors, encounterHp, validateEncounterV3 } from "../../engine/bosses/v3/encounter.mjs";
import { actedTurnPassed, crack, createComposure, flusteredTurnPassed, refill } from "../../engine/bosses/v3/composure.mjs";
import { fairnessProblemsV3, fairnessTable } from "../../engine/bosses/v3/fairness.mjs";
import { inspectProgram } from "../../engine/effects/effect-program.mjs";
import { replayGame, replayMatches } from "../../engine/replay.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";

const data = await loadSecondPrintingGameData();

/** A Rival fixture: posted strikes, a Guard, a wind-up, then a deadline phase at half HP. */
const RIVAL = Object.freeze({
  id: "fixture-rival", profile: "DDB-BPR-CORE-002", stage: "rival", hp: 36, composure: 2,
  arsenal: ["DDB-BAT-CORE-002", "DDB-BAT-CORE-004", "DDB-BAT-CORE-001", "DDB-BDF-CORE-005"],
  phases: [
    { id: "posted", name: "Posted", turns: [[{ verb: "strike", zone: "High" }], [{ verb: "guardUp" }, { verb: "strike", zone: "Mid" }], [{ verb: "strike", zone: "Low", notice: 2, interrupt: 5 }]] },
    { id: "clock", name: "Clock", trigger: { hpFractionAtMost: 0.5 }, attackBonus: 1,
      start: [{ verb: "deadline", id: "filing", turns: 2, postpone: { damage: 5, times: 1 }, due: { nextStrikePower: 2 } }], turns: [[{ verb: "strike" }]] },
  ],
});
/** A Final Boss fixture with an armor part. */
const PLATED = Object.freeze({
  id: "fixture-plated", profile: "DDB-BPR-CORE-010", stage: "final-boss", hp: 75, coopHp: 100, composure: 3,
  arsenal: ["DDB-BAT-CORE-003", "DDB-BAT-CORE-016", "DDB-BAT-CORE-008"],
  phases: [
    { id: "boxed", name: "Boxed", start: [{ verb: "armorPart", id: "plating", hp: 6, reduction: 2 }], turns: [[{ verb: "strike" }]] },
    { id: "open", name: "Open", trigger: { partBroken: "plating" }, turns: [[{ verb: "strike" }, { verb: "strike" }]] },
  ],
});

const fight = (encounter = RIVAL, seed = 7, extra = {}) => createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: [structuredClone(encounter)], ...extra });
const statusRules = fight().statusRules;
const rngState = (game) => JSON.stringify(game.rng);
const kinds = (game, type) => game.events.filter((event) => event.type === type);
/** One decision by the engine's own defaults (what Game.run does each step). */
function step(game) {
  game.advanceAutomaticEvents();
  if (game.pendingChoice) return game.resolveChoice(game.defaultChoice());
  return game.applyAction(game.defaultAction(game.getLegalActions()));
}
function stepUntil(game, done, limit = 4000) {
  for (let at = 0; at < limit && game.winner === null && !done(); at += 1) step(game);
}

test("the fixtures validate, and every malformed shape is refused with a reason", () => {
  for (const encounter of [RIVAL, PLATED]) {
    assert.deepEqual(validateEncounterV3(encounter, { statusRules }), [], encounter.id);
    assert.deepEqual(arsenalErrors(encounter, data.byId), [], encounter.id);
  }
  const broken = structuredClone(RIVAL);
  broken.colour = "red";
  broken.phases[0].attackBonus = 3;
  broken.phases[0].turns.push([{ verb: "strike", notice: 2 }], [{ verb: "strike" }, { verb: "strike" }, { verb: "strike" }]);
  broken.phases[1].turns = [[{ verb: "status", status: "Wet Floor", answer: "none" }]];
  broken.phases[1].start = [];
  const errors = validateEncounterV3(broken, { statusRules }).join(" | ");
  for (const reason of ['unknown field "colour"', "attackBonus must be -1 to 2", "a wind-up needs both notice and interrupt", "at most 2 strikes a turn", "needs at least one answerable step", 'unknown field "answer"']) assert.ok(errors.includes(reason), reason);
  const arsenal = { ...structuredClone(RIVAL), arsenal: ["DDB-BAT-CORE-002", "DDB-ATK-CORE-001", "DDB-NOPE-001"] };
  arsenal.phases[0].turns[0] = [{ verb: "strike", card: "DDB-BAT-CORE-009" }];
  const arsenalReasons = arsenalErrors(arsenal, data.byId).join(" | ");
  for (const reason of ["DDB-NOPE-001 is not dealt", "not a Boss Attack or Boss Defense", "a guardUp step needs a Boss Defense", "DDB-BAT-CORE-009 is not in the arsenal"]) assert.ok(arsenalReasons.includes(reason), reason);
});

test("Composure: answers crack pips, the last Flusters, a recovering Boss acts once before it can be Flustered again", () => {
  const composure = createComposure(2);
  assert.deepEqual(crack(composure), { cracked: 1, flustered: false });
  assert.deepEqual(crack(composure), { cracked: 1, flustered: true });
  assert.deepEqual(crack(composure), { cracked: 0, flustered: false }, "nothing more to crack while Flustered");
  flusteredTurnPassed(composure);
  assert.deepEqual(composure, { max: 2, left: 2, flustered: false, recovering: true });
  crack(composure, 2);
  assert.equal(composure.flustered, false, "the recovery turn keeps the Boss acting");
  assert.equal(actedTurnPassed(composure), true, "pips gone during recovery Fluster it once it has acted");
  const phased = createComposure(3);
  crack(phased);
  refill(phased);
  assert.equal(phased.left, 3);
});

test("only bossRevision 3 deals V3; the setup records the encounters; HP, ATK and the Arsenal are the encounter's", () => {
  assert.equal(createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama" }).constructor, SecondPrintingBossGame);
  assert.throws(() => createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama", bossRevision: 3 }), /revision 3 needs bossEncounters/);
  assert.throws(() => fight({ ...RIVAL, stage: "mini-boss" }, 3, { stagePlan: ["rival"] }), /written for mini-boss/);
  const game = fight();
  assert.ok(game instanceof SecondPrintingBossV3Game);
  assert.equal(game.setup.bossRevision, 3);
  assert.deepEqual(game.setup.bossEncounters, [RIVAL]);
  assert.deepEqual(game.setup.bossProfiles, [RIVAL.profile]);
  assert.equal(game.boss.maxHp, 36);
  assert.equal(game.boss.atk, Number(data.byId.get(RIVAL.profile).stats.ATK), "no Stage card ATK bonus in revision 3");
  assert.ok(!game.ongoingSources().includes(game.boss.character), "the Profile's printed rule does not run");
  const arsenal = [...game.boss.deck, ...game.v3.plan.steps.map((entry) => entry.card)].map((card) => card.catalogId).sort();
  assert.deepEqual(arsenal, [...RIVAL.arsenal].sort(), "the Boss holds only its own Arsenal");
  assert.equal(encounterHp(PLATED, true), 100);
  assert.equal(encounterHp(RIVAL, true), Math.round(36 * 1.4));
});

test("every Boss Turn plays its announced plan, in order (wind-up landings included), and the Profile rule never runs", () => {
  for (const encounter of [RIVAL, PLATED]) for (const seed of [1, 2, 3, 4, 5]) {
    const game = fight(encounter, seed);
    const { events } = game.run({ policy: baselinePolicy, maxSteps: 60000 });
    let plan = null; let at = 0;
    for (const event of events) {
      if (event.type === "boss-plan") { plan = event; at = 0; continue; }
      if (event.type !== "boss-step") continue;
      const announced = plan.steps[at]; at += 1;
      assert.equal(event.verb, announced.verb, `${encounter.id} seed ${seed}`);
      assert.equal(event.card, announced.cardId ?? null, `${encounter.id} seed ${seed}`);
    }
    assert.ok(!events.some((event) => event.type === "boss-mark" && event.card === encounter.profile), "the Profile rule left no marker");
  }
});

test("a Block of a posted strike is an answer; a Flustered Boss loses its next turn, then acts and refills", () => {
  let blocks = 0; let lostTurns = 0; let watchedTurns = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const game = fight(RIVAL, seed);
    const { events } = game.run({ policy: baselinePolicy, maxSteps: 60000 });
    events.forEach((event, at) => {
      if (event.type === "boss-answered" && event.answer === "block") {
        blocks += 1;
        const attack = events.slice(0, at).findLast((entry) => entry.type === "attack");
        assert.equal(attack.damage, 0, "a block answer follows a strike that dealt nothing");
      }
      if (event.type !== "boss-flustered-turn") return;
      lostTurns += 1;
      const next = events.slice(at + 1).findIndex((entry) => entry.type === "boss-plan");
      // No later plan: the lost turn runs to the end of the bout, so the rest of it is checked rather than nothing.
      const end = next < 0 ? events.length : at + 1 + next;
      if (end > at + 1) watchedTurns += 1;
      assert.ok(!events.slice(at + 1, end).some((entry) => entry.type === "attack" && entry.attacker === game.boss.id), "no Boss strike on a lost turn");
    });
  }
  assert.ok(blocks > 0, "the sweep saw Blocks answer");
  assert.ok(lostTurns > 0, "the sweep saw Flustered turns");
  assert.ok(watchedTurns > 0, "and some lost turn had play after it to check for a Boss strike");
});

test("Flustered drops the Guard and the wind-up, tears up the next turn, and the Boss acts on the turn after", () => {
  const game = fight(RIVAL, 7);
  stepUntil(game, () => Boolean(game.boss.guardCard) && Boolean(game.v3.windup));
  game.v3.composure.left = 1;
  game.answer("test");
  assert.equal(game.v3.composure.flustered, true);
  assert.equal(game.boss.guardCard, null);
  assert.equal(game.v3.windup, null);
  assert.ok(kinds(game, "boss-windup-cancelled").some((event) => event.reason === "flustered"));
  const seen = game.events.length;
  stepUntil(game, () => game.events.slice(seen).some((event) => event.type === "boss-flustered-turn"));
  assert.deepEqual({ ...game.v3.composure, flustered: false }, { max: 2, left: 2, flustered: false, recovering: true });
  const lost = game.events.length;
  stepUntil(game, () => game.events.slice(lost).some((event) => event.type === "boss-step"));
  assert.ok(game.events.slice(lost).some((event) => event.type === "boss-step"), "the Boss acts on the turn after");
});

test("a wind-up is announced a turn early; enough damage before it lands interrupts it (an answer)", () => {
  // The first seed whose fight reaches a live wind-up (a Flustered turn may cancel one before it is seen).
  const game = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => { const tried = fight(RIVAL, seed); stepUntil(tried, () => tried.v3.windup !== null); return tried; }).find((tried) => tried.v3.windup);
  assert.ok(game, "some seed reaches a wind-up");
  const windup = game.v3.windup;
  assert.equal(game.bossV3View().windup.interrupt, 5);
  assert.ok(game.bossMemoShows(["windup"]));
  const before = game.v3Stats.answers;
  game.boss.hp -= 5;
  game.noteBossDamage();
  assert.equal(game.v3.windup, null);
  assert.ok(windup.entry.cancelled || windup.landing?.cancelled, "the strike will not land");
  assert.equal(game.v3Stats.answers, before + 1);
  assert.equal(kinds(game, "boss-answered").at(-1).answer, "interrupt");
});

test("a new phase calls off a wind-up that has not landed: the memo shows it called off, beside at most two live strikes (lead review #299 F1)", () => {
  const game = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => { const tried = fight(RIVAL, seed); stepUntil(tried, () => tried.v3.windup !== null); return tried; }).find((tried) => tried.v3.windup && tried.v3.phase === 0);
  assert.ok(game, "some seed reaches the first phase's wind-up");
  const held = game.v3.windup.entry.cardId;
  const answers = game.v3Stats.answers;
  // The next announcement boundary, reached below half HP without dealing damage (so nothing interrupts the wind-up).
  game.boss.hp = 17; game.v3.lastHp = 17;
  const from = game.events.length;
  game.announce();
  const plan = game.events.slice(from).find((event) => event.type === "boss-plan");
  assert.equal(plan.phase, 1, "the next plan is the new phase's");
  assert.deepEqual(game.events.slice(from).filter((event) => event.type === "boss-windup-cancelled").map((event) => [event.card, event.reason]), [[held, "new-phase"]]);
  assert.ok(plan.steps.find((entry) => entry.windup)?.cancelled, "the landing is on the memo, called off");
  assert.ok(plan.steps.filter((entry) => entry.verb === "strike" && !entry.cancelled).length <= 2);
  assert.equal(game.v3.windup, null);
  assert.equal(game.v3Stats.answers, answers, "a phase change is not the player's answer");
  const arsenal = [...game.boss.deck, ...game.boss.discard, ...game.v3.plan.steps.map((entry) => entry.card).filter(Boolean)];
  assert.ok(arsenal.some((card) => card.catalogId === held), "its card is back in the Arsenal at once, so the new phase may reserve it");
});

test("a called-off landing takes no due Power and no target: a deadline due at the boundary rides on the first live strike (lead re-review #299 R1)", () => {
  const game = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => { const tried = fight(RIVAL, seed); stepUntil(tried, () => tried.v3.windup !== null); return tried; }).find((tried) => tried.v3.windup && tried.v3.phase === 0);
  game.boss.hp = 17; game.v3.lastHp = 17;
  game.v3.duePower = 2; // a deadline fired this turn
  const from = game.events.length;
  game.announce();
  const plan = game.events.slice(from).find((event) => event.type === "boss-plan");
  const [landing, ...rest] = plan.steps;
  assert.ok(landing.windup && landing.cancelled);
  assert.equal(landing.due, 0);
  assert.equal(landing.targetId, null);
  assert.equal(rest.find((entry) => entry.verb === "strike" && !entry.cancelled)?.due, 2, "the first live strike carries the due Power");
  // The shown-only line has no card: a Block against the turn's live strikes still finds its own step.
  const live = game.v3.plan.steps.find((entry) => entry.verb === "strike" && !entry.cancelled);
  assert.doesNotThrow(() => game.onBossAttackBlocked(game.players[0], { defense: null }, live.card));
  const result = game.run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.notEqual(result.winner, null, "the bout plays on to the end");
});

test("a deadline delayed by damage, a broken part and a broken Guard are answers", () => {
  const clock = fight(RIVAL, 5);
  clock.boss.hp = 18; clock.v3.lastHp = 18;
  stepUntil(clock, () => clock.v3.clocks.length > 0);
  clock.boss.hp -= 5;
  clock.noteBossDamage();
  assert.equal(kinds(clock, "boss-answered").at(-1).answer, "deadline");
  assert.equal(clock.v3.clocks[0].postponesLeft, 0);

  const plated = fight(PLATED, 5);
  plated.strikePart(plated.v3.parts[0], 9);
  assert.equal(kinds(plated, "boss-answered").at(-1).answer, "part");
  assert.deepEqual(plated.v3.brokenParts, ["plating"]);

  const guarded = fight(RIVAL, 7);
  stepUntil(guarded, () => guarded.v3.guardToBreak !== null);
  guarded.spendGuard(guarded.boss.guardCard);
  assert.equal(kinds(guarded, "boss-answered").at(-1).answer, "guard");
  assert.equal(guarded.bossV3View().guard, null);
});

test("setup + decisions replays a V3 fight move for move, and reading the memo never advances the RNG", () => {
  const original = fight(RIVAL, 9).run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.ok(replayMatches(original, replayGame(data, original)));
  const game = fight(RIVAL, 9);
  const before = rngState(game);
  game.bossV3View(); game.bossMemoShows(["strike", "guard", "deadline", "part", "windup"], "Low"); game.isFlustered();
  assert.equal(rngState(game), before);
});

test("replayGame rebuilds a revision-stamped Boss fight on its own revision (2 and 3)", () => {
  const v2 = createSecondPrintingModeGame(data, { seed: 4, mode: "dojo-drama", bossRevision: 2, stagePlan: ["rival"], bossProfiles: ["DDB-BPR-CORE-002"] }).run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.ok(replayMatches(v2, replayGame(data, v2)), "revision 2");
  const v3 = fight(PLATED, 4).run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.ok(replayMatches(v3, replayGame(data, v3)), "revision 3");
});

test("the result reports revision 3, answers, Flustered turns, phases reached and the Bosses defeated", () => {
  const result = fight(RIVAL, 1).run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.equal(result.boss.revision, 3);
  assert.ok(Number.isInteger(result.boss.answers) && Number.isInteger(result.boss.flustered));
  assert.equal(result.boss.phasesReached.length, 1);
  assert.deepEqual(result.boss.defeated, result.boss.playersWon ? [RIVAL.profile] : []);
});

test("the boss-memo family: shapes the interpreter accepts, facts from the memo, procedures that do nothing elsewhere", () => {
  const crackOp = { trigger: "onBlock", action: "conditional", target: "self", conditions: [{ kind: "targetIsBoss", operator: "==", value: true }],
    then: [{ action: "conditional", target: "self", options: { procedure: "crackBossComposure", automatic: true, descriptiveOnly: true, amount: 1 } }] };
  const memoOp = { trigger: "onPlay", action: "conditional", target: "self", conditions: [{ kind: "bossMemoShows", what: ["deadline", "windup"], zone: "Low", operator: "==", value: true }, { kind: "targetFlustered", operator: "==", value: false }, { kind: "strikeAimedAtPart", operator: "==", value: false }],
    then: [{ action: "conditional", target: "self", options: { procedure: "postponeBossDeadline", automatic: true, descriptiveOnly: true, turns: 1 } }] };
  assert.deepEqual(inspectProgram([crackOp, memoOp]), []);
  assert.ok(inspectProgram([{ ...memoOp, conditions: [{ kind: "bossMemoShows", what: ["lunch"], operator: "==", value: true }] }]).some((reason) => reason.includes("bossMemoShows what")));
  assert.ok(inspectProgram([{ ...crackOp, then: [{ action: "conditional", target: "self", options: { procedure: "crackBossComposure", automatic: true, descriptiveOnly: true, amount: 4 } }] }]).length > 0);

  const game = fight(RIVAL, 7);
  const host = game.host();
  const player = game.players[0];
  const run = { host, actorId: player.id, sourceId: null, catalogId: "fixture", ctx: { attackCard: null }, trigger: "onPlay" };
  assert.equal(host.bossFact(run, "targetIsBoss", {}), true);
  assert.equal(host.bossFact({ ...run, actorId: game.boss.id }, "targetIsBoss", {}), false);
  assert.equal(host.bossFact(run, "bossMemoShows", { what: ["strike"] }), true, "the first turn posts a strike");
  assert.equal(host.bossFact(run, "bossMemoShows", { what: ["part"] }), false);
  host.performProcedure(run, { procedure: "crackBossComposure", automatic: true, descriptiveOnly: true, amount: 2 });
  assert.equal(host.bossFact(run, "targetFlustered", {}), true, "two pips from a card Fluster a Composure 2 Boss");
  assert.equal(game.v3Stats.answers, 0, "a card's crack is not an answer");

  const legacy = createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama" });
  const legacyHost = legacy.host();
  const legacyRun = { ...run, host: legacyHost };
  assert.equal(legacyHost.bossFact(legacyRun, "bossMemoShows", { what: ["strike"] }), false);
  assert.equal(legacyHost.bossFact(legacyRun, "targetFlustered", {}), false);
  assert.doesNotThrow(() => legacyHost.performProcedure(legacyRun, { procedure: "crackBossComposure", automatic: true, descriptiveOnly: true, amount: 1 }));
});

test("fairness: the fixtures are fair; a full-HP K.O. and an unanswerable high-pressure turn are flagged", () => {
  const table = fairnessTable(data);
  assert.deepEqual(fairnessProblemsV3(table, RIVAL), []);
  assert.deepEqual(fairnessProblemsV3(table, PLATED), []);
  const brutal = structuredClone(PLATED);
  brutal.phases[1].attackBonus = 2;
  brutal.phases[1].turns = [[{ verb: "strike", power: 5, answer: "none" }, { verb: "strike", power: 5, answer: "none" }]];
  const problems = fairnessProblemsV3(table, brutal).join(" | ");
  assert.match(problems, /K\.O\. a fighter from full HP/);
  assert.match(problems, /without a timely answer/);
});

test("a one-Attack Arsenal strikes every scripted turn: played cards return before the next plan (Codex #87)", () => {
  const lone = { id: "fixture-lone", profile: "DDB-BPR-CORE-002", stage: "rival", hp: 36, composure: 2, arsenal: ["DDB-BAT-CORE-002"], phases: [{ id: "one", name: "One", turns: [[{ verb: "strike" }]] }] };
  const game = fight(lone, 3);
  game.run({ policy: baselinePolicy, maxSteps: 60000 });
  const plans = kinds(game, "boss-plan");
  assert.ok(plans.length > 2);
  assert.deepEqual(plans.filter((plan) => !plan.steps.some((entry) => entry.verb === "strike")).map((plan) => plan.turn), [], "no plan comes up empty");
});

test("a wind-up keeps answer \"none\" and its target spec through landing (Codex #87)", () => {
  const spec = structuredClone(RIVAL);
  spec.phases[0].turns = [[{ verb: "strike", zone: "Low", notice: 2, interrupt: 12, answer: "none", target: "highestHp" }], [{ verb: "strike", zone: "High" }]];
  const game = fight(spec, 3, { players: 2 });
  const [low, high] = game.livingHumans();
  low.hp = 5;
  stepUntil(game, () => Boolean(game.v3.windup?.landing));
  const landing = game.v3.windup.landing;
  assert.equal(landing.answerable, false, "a pressure wind-up stays unanswerable by a Block");
  assert.equal(landing.targetId, high.id, "highestHp aims at the healthier fighter");
});

test("fairness models one pending wind-up: a second wind-up strikes at once, alongside the landing (Codex #87)", () => {
  const table = fairnessTable(data);
  const stacked = structuredClone(PLATED);
  const heavy = { verb: "strike", zone: "High", power: 5, notice: 2, interrupt: 8 };
  stacked.phases[1].attackBonus = 2;
  stacked.phases[1].turns = [[{ ...heavy }], [{ ...heavy }]];
  assert.match(fairnessProblemsV3(table, stacked).join(" | "), /K\.O\. a fighter from full HP/);
});

test("a Flustered Boss loses a wind-up planned for its lost turn: no landing on the recovery turn (lead review #87)", () => {
  const spec = { id: "fixture-windup-lost", profile: "DDB-BPR-CORE-002", stage: "rival", hp: 36, composure: 2, arsenal: ["DDB-BAT-CORE-002", "DDB-BAT-CORE-004", "DDB-BAT-CORE-001"],
    phases: [{ id: "one", name: "One", turns: [[{ verb: "strike", zone: "High" }], [{ verb: "strike", zone: "Low", notice: 2, interrupt: 12 }], [{ verb: "strike", zone: "Mid" }]] }] };
  const game = fight(spec, 5);
  Object.assign(game.v3.composure, { left: 0, recovering: true }); // turn 0's close Flusters it, before turn 1 is announced
  stepUntil(game, () => kinds(game, "boss-flustered-turn").length > 0);
  assert.equal(game.v3.windup, null, "the wind-up planned for the lost turn is gone");
  const lost = game.events.length;
  stepUntil(game, () => game.events.slice(lost).some((event) => event.type === "boss-plan" && event.turn > 2));
  const after = game.events.slice(lost).filter((event) => event.type === "boss-plan");
  assert.ok(after.length > 0);
  assert.ok(!after.some((plan) => plan.steps.some((entry) => entry.windup)), "nothing lands on the recovery turn");
});

test("a Boss Flustered mid-turn skips the rest of that turn and its memo shows no plan (lead review #87)", () => {
  const spec = { id: "fixture-mid-turn", profile: "DDB-BPR-CORE-002", stage: "rival", hp: 36, composure: 2, arsenal: ["DDB-BAT-CORE-002", "DDB-BAT-CORE-004", "DDB-BDF-CORE-005"],
    phases: [{ id: "one", name: "One", turns: [[{ verb: "strike", zone: "High" }, { verb: "guardUp" }]] }] };
  const game = fight(spec, 5);
  const beginAttack = game.beginAttack.bind(game);
  let flustered = false;
  game.beginAttack = (playerId, card, action) => {
    const paused = beginAttack(playerId, card, action);
    if (!flustered && game.players[playerId] === game.boss) { flustered = true; game.v3.composure.left = 1; game.answer("test"); }
    return paused;
  };
  stepUntil(game, () => flustered && !game.bossTurn);
  assert.equal(game.boss.guardCard, null, "the guardUp after the Fluster never ran");
  assert.ok(!game.events.some((event) => event.type === "boss-guard"), "no Guard was raised");
  assert.equal(game.v3.composure.flustered, true, "the next turn is still the lost one");
  assert.equal(game.bossMemoShows(["strike", "guard", "windup"]), false, "the memo shows no plan while Flustered");
});

test("hardening: every phase needs an answerable turn step, and targetIsBoss is false outside revision 3 (lead review #87)", () => {
  const plateOnly = structuredClone(PLATED);
  plateOnly.phases[1].turns = [[{ verb: "strike", answer: "none" }]];
  plateOnly.phases[1].start = [{ verb: "deadline", id: "late", turns: 2, postpone: { damage: 5, times: 1 }, due: { nextStrikePower: 1 } }];
  assert.ok(validateEncounterV3(plateOnly, { statusRules }).some((error) => error.includes("needs at least one answerable step")));
  const legacy = createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama" });
  const host = legacy.host();
  assert.equal(host.bossFact({ host, actorId: legacy.players[0].id, ctx: {} }, "targetIsBoss", {}), false);
});

test("a phase may start on any of 2-3 triggers (anyOf); a lone, nested or decorated anyOf is refused", () => {
  const spec = structuredClone(RIVAL);
  spec.phases[1].trigger = { anyOf: [{ round: 3 }, { hpFractionAtMost: 0.5 }] };
  assert.deepEqual(validateEncounterV3(spec, { statusRules }), []);
  for (const [trigger, reason] of [
    [{ anyOf: [{ round: 3 }] }, "anyOf needs 2 or 3 triggers"],
    [{ anyOf: [{ round: 3 }, { anyOf: [{ round: 4 }, { round: 5 }] }] }, "anyOf cannot nest"],
    [{ anyOf: [{ round: 3 }, { round: 4 }], round: 2 }, "nothing beside it"],
    [{ anyOf: [{ round: 3 }, { partBroken: "nothing" }] }, "which no earlier phase starts"],
  ]) {
    spec.phases[1].trigger = trigger;
    assert.ok(validateEncounterV3(spec, { statusRules }).some((error) => error.includes(reason)), reason);
  }
});

test("between Boss Blitz stages every living fighter heals the stage's stageHeal, the bench and the active one alike; without it the printed heal stands (owner decision Dec 21)", () => {
  const healing = [RIVAL, PLATED].map((encounter) => ({ ...structuredClone(encounter), stageHeal: 5 }));
  const game = createSecondPrintingModeGame(data, { seed: 7, mode: "dojo-drama", bossRevision: 3, bossEncounters: healing });
  const seat = game.players[0];
  seat.hp = 10; seat.roster.forEach((fighter, index) => { if (index !== seat.activeIndex) fighter.hp = 23; });
  game.boss.hp = 1; game.v3.lastHp = 1;
  const from = game.events.length;
  stepUntil(game, () => game.events.slice(from).some((event) => event.type === "boss-stage-heal"));
  const beat = game.events.slice(from).find((event) => event.type === "boss-stage-heal");
  assert.ok(beat, "the first Boss falls and the team heals");
  assert.equal(beat.amount, 5);
  assert.equal(beat.healed.length, seat.roster.length, "every living fighter, bench included");
  assert.ok(beat.healed.every((entry) => entry.after === Math.min(25, entry.before + 5)), "up to max HP");
  const printed = createSecondPrintingModeGame(data, { seed: 7, mode: "dojo-drama", bossRevision: 3, bossEncounters: [RIVAL, PLATED] });
  printed.boss.hp = 1; printed.v3.lastHp = 1;
  stepUntil(printed, () => printed.stageIndex > 0);
  assert.ok(!printed.events.some((event) => event.type === "boss-stage-heal"), "no stageHeal: the printed Stage heal, no beat");
});
