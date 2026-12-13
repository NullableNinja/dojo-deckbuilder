// Boss rules revision 2 (docs/boss-encounter-v2.md): one stored plan per Boss Turn, five generic verbs, forward-only
// phases at announcement boundaries, and the three pilot encounters in content/bosses/.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { SecondPrintingBossV2Game } from "../../engine/bosses/boss-v2-game.mjs";
import { VERBS } from "../../engine/bosses/boss-v2-verbs.mjs";
import { BOSS_ENCOUNTERS, BOSS_LADDERS } from "../../engine/bosses/boss-v2-content.mjs";
import { phaseIndexFor, validateEncounterV2 } from "../../engine/bosses/boss-v2-encounter.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";

const data = await loadSecondPrintingGameData();
const PILOT = BOSS_LADDERS.find((ladder) => ladder.id === "v2-pilot").profiles;
const STAGES = ["rival", "mini-boss", "final-boss"];
/** A V2 Boss fight on one pilot stage (its Profile is the pilot's for that stage). */
const pilot = (stage, seed = 7, extra = {}) => createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 2, stagePlan: [stage], bossProfiles: [PILOT[STAGES.indexOf(stage)]], ...extra });
const rngState = (game) => JSON.stringify(game.rng);
/** One decision by the engine's own defaults (what Game.run does each step). */
function step(game) {
  game.advanceAutomaticEvents();
  if (game.pendingChoice) return game.resolveChoice(game.defaultChoice());
  return game.applyAction(game.defaultAction(game.getLegalActions()));
}

test("every pilot encounter validates, and a malformed one is refused with a reason", () => {
  const context = { statusRules: pilot("rival").statusRules };
  for (const encounter of BOSS_ENCOUNTERS) assert.deepEqual(validateEncounterV2(encounter, context), [], encounter.id);
  const broken = structuredClone(BOSS_ENCOUNTERS[0]);
  broken.phases[0].turns[0].push({ verb: "strike", zone: "Sideways" }, { verb: "status", status: "Sneezing" }, { verb: "deadline", id: "x" });
  broken.phases[1].trigger = { partBroken: "nothing" };
  const errors = validateEncounterV2(broken, context).join(" | ");
  for (const reason of ["zone must be High, Mid or Low", "status must be a registered status", "verb must be one of strike, guardUp, status", "which no earlier phase starts"]) assert.ok(errors.includes(reason), reason);
});

test("only a session stamped with the revision deals V2; default Boss Blitz is the unchanged game", () => {
  const legacy = createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama" });
  assert.equal(legacy.constructor, SecondPrintingBossGame);
  assert.ok(!legacy.events.some((event) => event.type === "boss-plan"));
  assert.equal(legacy.setup.bossRevision, undefined);
  const v2 = createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama", bossRevision: 2, bossProfiles: PILOT });
  assert.ok(v2 instanceof SecondPrintingBossV2Game);
  assert.equal(v2.setup.bossRevision, 2);
  assert.throws(() => createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama", bossRevision: 3 }), /revision 3/);
  // The roster's stageFit, not the printed words: the Rival Profile cannot be planned for the Final Boss stage.
  assert.throws(() => createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama", bossRevision: 2, stagePlan: ["final-boss"], bossProfiles: [PILOT[0]] }), /does not fit/);
});

test("strike: reserves a legal Arsenal Attack and plays exactly the announced card, zone, Power and target", () => {
  const game = pilot("rival", 11);
  const entry = game.bossV2View().plan.steps.find((step) => step.verb === "strike");
  assert.equal(entry.zone, "High", "Captain Cone's first turn strikes High");
  const card = data.byId.get(entry.cardId);
  assert.equal(card.subtype, "Boss Attack");
  assert.equal(card.zone, entry.zone);
  assert.ok(!game.boss.deck.includes(game.v2.plan.steps.find((planned) => planned.verb === "strike").card), "the reserved card is set aside");
  assert.equal(entry.power, Number(card.stats["Attack Power"]) + game.boss.atk + entry.bonus);
  const result = game.run({ policy: baselinePolicy, maxSteps: 60000 });
  const attack = result.events.find((event) => event.type === "attack" && event.attacker === game.boss.id);
  assert.deepEqual([attack.card, attack.zone, attack.defender, attack.attack], [entry.cardId, entry.zone, entry.targetId, entry.power]);
});

test("every Boss Turn plays its announced plan, in order, on every pilot (seeded sweep)", () => {
  for (const stage of STAGES) for (const seed of [1, 2, 3, 4]) {
    const game = pilot(stage, seed);
    const { events } = game.run({ policy: baselinePolicy, maxSteps: 60000 });
    let plan = null; let at = 0;
    for (const event of events) {
      if (event.type === "boss-plan") { plan = event; at = 0; continue; }
      if (event.type !== "boss-step") continue;
      const announced = plan.steps[at]; at += 1;
      assert.equal(event.verb, announced.verb, `${stage} seed ${seed}`);
      assert.equal(event.card, announced.cardId ?? null, `${stage} seed ${seed}`);
    }
  }
});

test("guardUp: the announced Boss Defense becomes the Boss Guard by the normal Guard path", () => {
  const game = pilot("rival", 5);
  const entry = game.v2.plan.steps.find((step) => step.verb === "guardUp");
  assert.equal(entry.zone, "Low");
  assert.equal(entry.reduction, game.guardRule(entry.card).reduction);
  game.bossTurn = { attacks: 0, firstTargetId: null, zones: [] };
  VERBS.guardUp.execute(game, entry);
  assert.equal(game.boss.guardCard, entry.card);
  assert.equal(game.events.findLast((event) => event.type === "boss-guard").card, entry.cardId);
});

test("status: a registered status, stacks capped, with its own duration, on the announced fighter", () => {
  const game = pilot("rival", 5);
  const cap = game.statusRules.caps.Scorch;
  assert.deepEqual(VERBS.status.validate({ verb: "status", status: "Scorch", stacks: cap + 1 }, { statusRules: game.statusRules }), [`stacks must be 1 to ${cap} (the cap of Scorch)`]);
  const entry = VERBS.status.plan(game, { verb: "status", status: "Scorch", stacks: cap + 3 }, []);
  assert.deepEqual([entry.stacks, entry.cap, entry.duration, entry.targetId], [cap, cap, "ticks at the next two Honors", game.players[0].id]);
  VERBS.status.execute(game, entry);
  assert.equal(game.statusStacks(game.players[0], "Scorch"), cap);
});

test("deadline: ticks each Boss Turn, 3 actual damage postpones it once, and expiry gives the next strike +2 Power", () => {
  const clock = VERBS.deadline.start({ id: "filing", turns: 2, postpone: { damage: 3, times: 1 }, due: { nextStrikePower: 2 }, repeat: true });
  assert.equal(VERBS.deadline.damaged(clock, 2), false);
  assert.equal(VERBS.deadline.damaged(clock, 1), true, "3 damage in all postpones it");
  assert.equal(clock.left, 3);
  assert.equal(VERBS.deadline.damaged(clock, 9), false, "only once");
  assert.deepEqual([VERBS.deadline.tick(clock), VERBS.deadline.tick(clock), VERBS.deadline.tick(clock)], [false, false, true]);
  assert.equal(clock.left, 2, "a repeating clock starts again");
  // In play: Clipwell's clock fires after two Boss Turns unless postponed, and the next announced strike shows +2.
  const game = pilot("mini-boss", 9);
  game.v2.clocks[0].postponesLeft = 0; // keep the clock on time for this test
  const fired = () => game.events.findIndex((event) => event.type === "boss-deadline-fired");
  game.run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.ok(fired() >= 0, "the deadline fired");
  const plan = game.events.slice(fired()).find((event) => event.type === "boss-plan");
  const strike = plan.steps.find((step) => step.verb === "strike");
  assert.equal(strike.due, 2);
  assert.equal(game.events.slice(fired()).find((event) => event.type === "boss-phase")?.phase, "overdue", "firing moves Clipwell to its next phase at the boundary");
});

test("armorPart: reduces core strikes by up to 2, takes aimed strikes (excess discarded), and breaking it queues the phase", () => {
  const game = pilot("final-boss", 4);
  const part = game.v2.parts[0];
  assert.deepEqual([part.id, part.hp, part.reduction], ["plating", 8, 2]);
  const boss = game.boss; const card = { instanceId: "probe" };
  assert.equal(game.trainingDamage(game.players[0], boss, card, 5), 3, "a core strike loses 2");
  assert.equal(game.trainingDamage(game.players[0], boss, card, 1), 0, "never below 0");
  game.v2.aim = { cardId: "probe", part: "plating" };
  assert.equal(game.trainingDamage(game.players[0], boss, card, 6), 0, "an aimed strike spends itself on the part");
  assert.equal(part.hp, 2);
  assert.equal(game.trainingDamage(game.players[0], boss, card, 7), 0);
  assert.equal(game.events.findLast((event) => event.type === "boss-part-hit").discarded, 5, "excess damage is discarded");
  assert.ok(part.broken);
  assert.equal(game.v2.phase, 0, "the phase waits for the announcement boundary");
  game.v2.turns += 1; game.announce();
  assert.equal(game.v2Phase().id, "void");
  assert.equal(game.trainingDamage(game.players[0], boss, { instanceId: "next" }, 5), 5, "a broken part reduces nothing");
});

test("aiming at a part is a legal action while it holds, and a played aimed Attack hits the part", () => {
  const game = pilot("final-boss", 6);
  const aimedAction = () => game.activePlayer === 0 && game.phase === "Yell" && !game.pendingChoice && game.getLegalActions(0).find((action) => action.type === "play-attack" && action.part === "plating");
  for (let guard = 0; guard < 400 && !aimedAction(); guard += 1) step(game);
  const aimed = aimedAction();
  const hp = game.boss.hp;
  assert.ok(aimed, "an aimed Attack is offered");
  assert.equal(game.applyAction({ ...aimed, part: "nothing" }), false, "a part that is not there is refused");
  assert.ok(game.applyAction(aimed));
  game.advanceAutomaticEvents();
  for (let guard = 0; guard < 50 && game.pendingChoice; guard += 1) game.resolveChoice(game.defaultChoice());
  assert.ok(game.events.some((event) => event.type === "boss-part-hit"));
  assert.equal(game.boss.hp, hp, "the core took nothing");
});

test("reading the plan never advances the RNG, and phases only move forward", () => {
  const game = pilot("final-boss", 8);
  const before = rngState(game);
  for (let read = 0; read < 5; read += 1) game.bossV2View();
  assert.equal(rngState(game), before);
  const encounter = BOSS_ENCOUNTERS.find((entry) => entry.id === "warranty-void-final");
  const facts = { hp: 10, maxHp: 60, round: 1, brokenParts: [], firedDeadlines: [] };
  assert.equal(phaseIndexFor(encounter, facts, 0), 2, "the deepest phase whose trigger holds");
  assert.equal(phaseIndexFor(encounter, { ...facts, hp: 60 }, 2), 2, "never back");
  assert.equal(phaseIndexFor({ phases: [{}, { trigger: { round: 3 } }] }, { ...facts, round: 3 }, 0), 1, "a round trigger");
});

test("the result and setup carry the Boss rules revision (no new reward path)", () => {
  const game = pilot("rival", 2);
  const result = game.run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.equal(game.setup.bossRevision, 2);
  assert.equal(game.result().boss.revision, 2);
  assert.ok(result.events.length > 0);
});

test("the roster covers every Boss Profile on file, its stageFit agrees with the printed Stage Fit, and each fitted stage has an encounter", async () => {
  const { BOSS_ROSTER } = await import("../../engine/bosses/boss-v2-content.mjs");
  const { stageFits } = await import("../../engine/bosses/boss-seat.mjs");
  const ladder = data.definition.modes.find((mode) => mode.id === "dojo-drama").boss.stages;
  const profiles = data.cards.filter((card) => card.subtype === "Boss Profile");
  assert.deepEqual(BOSS_ROSTER.map((entry) => entry.profile).sort(), profiles.map((card) => card.catalogId).sort());
  for (const entry of BOSS_ROSTER) {
    const printed = ladder.filter((stage) => stageFits(data.byId.get(entry.profile), stage)).map((stage) => stage.id);
    assert.deepEqual(entry.stageFit, printed, entry.profile);
    assert.deepEqual(Object.keys(entry.encounters).sort(), [...entry.stageFit].sort(), `${entry.profile} has an encounter on every stage it fits`);
  }
});

test("every roster encounter plays its announced plan, in order (two seeds each)", () => {
  for (const encounter of BOSS_ENCOUNTERS) for (const seed of [1, 2]) {
    const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 2, stagePlan: [encounter.stage], bossProfiles: [encounter.profile] });
    const { events } = game.run({ policy: baselinePolicy, maxSteps: 60000 });
    let plan = null; let at = 0;
    for (const event of events) {
      if (event.type === "boss-plan") { plan = event; at = 0; continue; }
      if (event.type !== "boss-step") continue;
      const announced = plan.steps[at]; at += 1;
      assert.deepEqual([event.verb, event.card], [announced.verb, announced.cardId ?? null], `${encounter.id} seed ${seed}`);
    }
    assert.ok(events.some((event) => event.type === "boss-step"), `${encounter.id} took a Boss turn`);
  }
});

test("an encounter's hp replaces the Stage card's for revision 2 (co-op scales it), and is validated", () => {
  const encounter = BOSS_ENCOUNTERS.find((entry) => entry.hp);
  if (!encounter) return; // nothing names its own HP
  const solo = createSecondPrintingModeGame(data, { seed: 3, mode: "dojo-drama", bossRevision: 2, stagePlan: [encounter.stage], bossProfiles: [encounter.profile] });
  assert.deepEqual([solo.boss.hp, solo.boss.maxHp], [encounter.hp, encounter.hp]);
  assert.match(validateEncounterV2({ ...encounter, hp: 5 }, { statusRules: solo.statusRules }).join(" "), /hp must be 10 to 200/);
});

test("armorPart with a zone protects the core only against strikes declared there", () => {
  const part = VERBS.armorPart.start({ verb: "armorPart", id: "lock", hp: 8, reduction: 3, zone: "Mid" });
  assert.deepEqual(VERBS.armorPart.strike(part, 5, false, "Mid"), { core: 2, part: 0, absorbed: 3, broke: false });
  assert.deepEqual(VERBS.armorPart.strike(part, 5, false, "High"), { core: 5, part: 0, broke: false }, "another zone goes around it");
  assert.equal(VERBS.armorPart.strike(part, 9, true, "High").part, 8, "aimed at, it takes the strike whatever the zone");
  assert.deepEqual(VERBS.armorPart.validate({ verb: "armorPart", id: "x", hp: 4, reduction: 1, zone: "Side" }), ["zone must be High, Mid or Low"]);
});

test("a zones deadline is postponed once by hits that cost the Boss HP in two different zones", () => {
  const clock = VERBS.deadline.start({ verb: "deadline", id: "queue", turns: 2, postpone: { zones: 2, times: 1 }, due: { nextStrikePower: 2 } });
  assert.equal(VERBS.deadline.damaged(clock, 9), false, "damage alone never postpones a zones clock");
  assert.equal(VERBS.deadline.hitInZone(clock, "High"), false);
  assert.equal(VERBS.deadline.hitInZone(clock, "High"), false, "the same zone again counts once");
  assert.equal(VERBS.deadline.hitInZone(clock, "Low"), true);
  assert.equal(clock.left, 3);
  assert.equal(VERBS.deadline.hitInZone(clock, "Mid") || VERBS.deadline.hitInZone(clock, "High"), false, "only once");
  assert.match(VERBS.deadline.validate({ verb: "deadline", id: "q", turns: 2, postpone: { zones: 2, damage: 3, times: 1 }, due: { nextStrikePower: 1 } }).join(), /postpone must be/);
});

test("a Profile written for revision 2 is never dealt by the original Boss Blitz, and V2 random ladders draw only Profiles in rotation", async () => {
  const { inRotation } = await import("../../engine/bosses/boss-v2-content.mjs");
  const later = data.cards.filter((card) => card.subtype === "Boss Profile" && card.bossRevision === 2).map((card) => card.catalogId);
  assert.equal(later.length, 4);
  for (let seed = 1; seed <= 25; seed += 1) {
    const legacy = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama" });
    const v2 = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 2 });
    assert.ok(!legacy.bossProfiles.some((card) => later.includes(card.catalogId)), `seed ${seed}: the original rules`);
    assert.ok(v2.bossProfiles.every((card) => inRotation(card.catalogId)), `seed ${seed}: revision 2 draws from the rotation`);
  }
  assert.throws(() => createSecondPrintingModeGame(data, { seed: 1, mode: "dojo-drama", bossProfiles: [later[0], PILOT[1], PILOT[2]] }), /written for Boss rules revision 2/, "the original rules refuse it by name too");
  const named = createSecondPrintingModeGame(data, { seed: 1, mode: "dojo-drama", bossRevision: 2, stagePlan: ["rival"], bossProfiles: [later[0]] });
  assert.equal(named.boss.character.catalogId, later[0], "a named V2 ladder plays it");
});

test("every stage's log entry and boss-stage event carry the encounter's tuned HP (solo and co-op)", () => {
  for (const players of [1, 2]) {
    const game = createSecondPrintingModeGame(data, { seed: 9, mode: "dojo-drama", players, bossRevision: 2, bossProfiles: PILOT });
    for (let index = 1; index < game.stages.length; index += 1) { game.boss.hp = 0; game.defeatBoss(); game.loadStage(index); }
    const expected = game.stages.map((stage, index) => {
      const encounter = BOSS_ENCOUNTERS.find((entry) => entry.profile === PILOT[index] && entry.stage === stage.id);
      const rules = game.stageRuleList[index];
      return players === 1 ? encounter.hp : encounter.coopHp ?? Math.round((encounter.hp * rules.coopHp) / rules.hp);
    });
    assert.deepEqual(game.stageLog.map((entry) => entry.hp), expected, `${players} player(s): the log`);
    assert.deepEqual(game.events.filter((event) => event.type === "boss-stage").map((event) => event.hp), expected, `${players} player(s): the events`);
    assert.equal(game.boss.maxHp, expected.at(-1));
  }
});
