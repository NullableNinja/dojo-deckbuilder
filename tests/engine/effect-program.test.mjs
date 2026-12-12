// The effect-program interpreter (engine/effects/effect-program.mjs) against a small fake host: one test per action family,
// plus conditions, limits, costs, choices that wait and resume, conditional branches and strict inspection.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inspectProgram, normalizeLimit, PENDING, preflightPasses, resume, runTrigger } from "../../engine/effects/effect-program.mjs";

function fakeHost({ answers = [], active = 0, hand = [], deck = [], hp = [20, 20] } = {}) {
  const log = [];
  const state = { hp: [...hp], stacks: [{}, {}], hand: [[...hand], []], deck: [[...deck], []], usage: {}, ready: true };
  const host = {
    log, state,
    isActive: (id) => id === active, isBoss: () => false, phase: () => "Yell",
    hp: (id) => state.hp[id], maxHp: () => 20, hasTempo: () => true, opponentId: (id) => 1 - id, isReserved: () => false, statusSnapshot: (id) => ({ ...(state.statuses?.[id] ?? {}) }),
    statusStacks: (id, name) => state.stacks[id][name] ?? 0,
    periodKey: (period) => period === "round" ? "r1" : "r1t1",
    limitUses: (key) => state.usage[key] ?? 0, useLimit: (key) => { state.usage[key] = (state.usage[key] ?? 0) + 1; },
    cards: (id, zone) => zone === "hand" ? state.hand[id] : [],
    sourceReady: () => state.ready,
    choose: (_run, request) => { log.push(["ask", request.kind]); return answers.length ? answers.shift() : PENDING; },
    contribution: (_run, op) => log.push(["contribution", op.options.handler]),
    applyStatus: (_run, id, status, amount, options) => { state.stacks[id][status] = (state.stacks[id][status] ?? 0) + amount; log.push(["applyStatus", id, status, amount, options.zone]); },
    removeStatus: (_run, id, status, amount) => { state.stacks[id][status] = amount === "all" ? 0 : Math.max(0, (state.stacks[id][status] ?? 0) - amount); log.push(["removeStatus", id, status, amount]); },
    draw: (id, amount) => log.push(["draw", id, amount]),
    gainFocus: (_run, amount, options) => log.push(["gainFocus", amount, options.printed]),
    heal: (id, amount) => { state.hp[id] = Math.min(20, state.hp[id] + amount); log.push(["heal", id, amount]); },
    loseHP: (_run, id, amount) => { state.hp[id] -= amount; log.push(["loseHP", id, amount]); },
    modifyAttackPower: (run, op, amount, scope) => { run.ctx.attackPowerModifier = (run.ctx.attackPowerModifier ?? 0) + amount; log.push(["power", amount, scope]); },
    modifyGuard: (run, op, amount) => log.push(["guard", op.target, amount]),
    piercing: (run, amount) => { run.ctx.piercing = (run.ctx.piercing ?? 0) + amount; log.push(["piercing", amount]); },
    grantFlow: () => log.push(["flow"]),
    exhaustSource: () => { if (!state.ready) return false; state.ready = false; log.push(["exhaust"]); return true; },
    destroySource: () => log.push(["destroySource"]),
    discard: (id, ids) => { state.hand[id] = state.hand[id].filter((card) => !ids.includes(card.instanceId)); log.push(["discard", ...ids]); },
    bottomDeck: (id, ids) => log.push(["bottomDeck", ...ids]),
    destroyJunk: (id, ids) => log.push(["destroyJunk", ...ids]),
    lookAtTop: (id, amount) => state.deck[id].slice(0, amount),
    settleLook: (id, seen, taken, remainder) => log.push(["look", seen.length, taken, remainder]),
    repair: (_run, amount) => log.push(["repair", amount]),
  };
  return host;
}

const card = (instanceId, designType = "Attack") => ({ instanceId, designType, subtype: designType });
const runOf = (host, ctx = {}) => ({ host, actorId: 0, sourceId: "src#1", catalogId: "X", ctx, actionKey: 1 });

test("allOpponents loses HP opponent by opponent, and stops once a hit ends the match", () => {
  const host = { ...fakeHost({ hp: [20, 1, 5] }), opponentIds: () => [1, 2] };
  const program = [{ trigger: "afterResolve", action: "loseHP", target: "allOpponents", amount: 1 }];
  runTrigger(runOf(host), program, "afterResolve");
  assert.deepEqual(host.log, [["loseHP", 1, 1], ["loseHP", 2, 1]], "a host without isOver: every opponent is hit");
  const ending = { ...fakeHost({ hp: [20, 1, 5] }), opponentIds: () => [1, 2] };
  ending.isOver = () => ending.state.hp[1] <= 0; // the first opponent's K.O. decides this match
  runTrigger(runOf(ending), program, "afterResolve");
  assert.deepEqual(ending.log, [["loseHP", 1, 1]], "nothing lands after the match is decided");
});

test("simple actions run in order through the host", () => {
  const host = fakeHost();
  const program = [
    { trigger: "onPlay", action: "applyStatus", target: "opponent", amount: 2, status: "Ink Blot" },
    { trigger: "onPlay", action: "loseHP", target: "self", amount: 1 },
    { trigger: "onPlay", action: "draw", target: "self", amount: 2 },
    { trigger: "onPlay", action: "gainFocus", target: "self", amount: 1 },
    { trigger: "onPlay", action: "heal", target: "self", amount: 3, options: { capAtMaxHP: true, cannotRevive: true } },
    { trigger: "onHit", action: "draw", target: "self", amount: 9 },
  ];
  assert.deepEqual(inspectProgram(program), []);
  assert.equal(runTrigger(runOf(host), program, "onPlay").done, true);
  assert.deepEqual(host.log, [["applyStatus", 1, "Ink Blot", 2, null], ["loseHP", 0, 1], ["draw", 0, 2], ["gainFocus", 1, false], ["heal", 0, 3]]);
});

test("strike modifiers land on the strike's context", () => {
  const host = fakeHost();
  const ctx = { attackCard: { tags: [] } };
  runTrigger(runOf(host, ctx), [
    { trigger: "onPlay", action: "piercing", target: "opponent", amount: 3, duration: "thisStrike" },
    { trigger: "onPlay", action: "modifyAttackPower", target: "source", amount: 2, duration: "thisStrike" },
    { trigger: "onPlay", action: "modifyAttackPower", target: "self", amount: 1, options: { scope: "nextAttackFirstStrikeThisYell", consumeOnNextAttackEvenIfIneligible: true } },
    { trigger: "onPlay", action: "modifyGuard", target: "opponent", amount: -1, options: { component: "playedDefenseOnly", floor: 0, duration: "currentStrike" } },
    { trigger: "onPlay", action: "grantFlow", target: "self", options: { normalSharedFlowLimit: true } },
  ], "onPlay");
  assert.equal(ctx.piercing, 3);
  assert.deepEqual(host.log.filter(([kind]) => kind === "power"), [["power", 2, "strike"], ["power", 1, "nextAttack"]]);
  assert.ok(host.log.some(([kind]) => kind === "flow"));
});

test("conditions decide whether an operation happens; a conditional picks then or else", () => {
  const host = fakeHost();
  host.state.stacks[1].Scorch = 1;
  const program = [
    { trigger: "onBlock", action: "conditional", conditions: [{ kind: "attackTag", value: "Kick" }], then: [{ action: "applyStatus", target: "opponent", amount: 1, status: "Crumpled" }], else: [{ action: "draw", target: "self", amount: 1 }] },
    { trigger: "onBlock", action: "draw", target: "self", amount: 5, conditions: [{ kind: "hasStatus", status: "Scorch", target: "opponent" }] },
    { trigger: "onBlock", action: "draw", target: "self", amount: 7, conditions: [{ kind: "ownTurn", value: false }] },
  ];
  runTrigger(runOf(host, { attackCard: { tags: ["Kick"] } }), program, "onBlock");
  runTrigger(runOf(host, { attackCard: { tags: ["Punch"] } }), program, "onBlock");
  assert.deepEqual(host.log, [["applyStatus", 1, "Crumpled", 1, null], ["draw", 0, 5], ["draw", 0, 1], ["draw", 0, 5]]);
});

test("limits are shared per player and catalog entry, per action, turn or round", () => {
  assert.deepEqual(normalizeLimit({ scope: "player+catalog", period: "turn", max: 1, survivesMovementReadyAndReplay: true }), { period: "turn", max: 1, ability: "" });
  assert.deepEqual(normalizeLimit({ count: 1, period: "round", scope: "playerCatalog" }), { period: "round", max: 1, ability: "" });
  assert.match(normalizeLimit({ scope: "round", sharedBy: "team+catalogId", count: 1 }), /shared by/);
  // A Boss's own limit is its actor's; "once per player" on a Boss Rule is counted for the event's player.
  assert.deepEqual(normalizeLimit({ scope: "round", sharedBy: "boss+catalogId", count: 1 }), { period: "round", max: 1, ability: "" });
  assert.deepEqual(normalizeLimit({ scope: "round", sharedBy: "eventPlayer+catalogId", count: 1 }), { period: "round", max: 1, ability: "", seat: "eventPlayer" });
  assert.deepEqual(normalizeLimit({ scope: "round", sharedBy: "eventDefendingPlayer+catalogId", count: 1 }), { period: "round", max: 1, ability: "", seat: "eventDefender" });
  const host = fakeHost();
  const program = [{ trigger: "onPlay", action: "draw", target: "self", amount: 1, limit: { scope: "player+catalog", period: "turn", max: 1 } }];
  runTrigger(runOf(host), program, "onPlay");
  runTrigger({ ...runOf(host), sourceId: "another-copy#2" }, program, "onPlay");
  assert.equal(host.log.filter(([kind]) => kind === "draw").length, 1, "a second copy shares the limit");
});

test("a labelled choice offers only payable options, pays costs before effects, and waits when unanswered", () => {
  // The fixed 2026-12-05 example: DDB-ATK-PPR-001 is rewritten in the live pack (see tests/fixtures/SECOND-PRINTING-REGRESSION.md).
  const program = JSON.parse(readFileSync(new URL("../fixtures/second-printing-programs-2026-12-05.json", import.meta.url), "utf8")).programs["DDB-ATK-PPR-001"];
  const host = fakeHost();
  // No Scorch on the target: only "Decline" can be taken, so nothing is asked.
  runTrigger(runOf(host, { attackCard: { tags: [] } }), program, "onPlay");
  assert.equal(host.log.some(([kind]) => kind === "ask"), false);
  host.state.stacks[1].Scorch = 2;
  const ctx = { attackCard: { tags: [] } };
  const outcome = runTrigger(runOf(host, ctx), program, "onPlay");
  assert.equal(outcome.done, false);
  assert.deepEqual(outcome.continuation.request.options.map((option) => option.label), ["Cash one toasted corner", "Decline"]);
  assert.doesNotThrow(() => JSON.stringify(outcome.continuation), "a waiting choice is plain JSON");
  resume(runOf(host, ctx), outcome.continuation, 0);
  assert.deepEqual(host.log.slice(-2), [["removeStatus", 1, "Scorch", 1], ["power", 2, "strike"]]);
  assert.equal(ctx.attackPowerModifier, 2);
});

test("card selections: discard, bottom of the deck and looking at the top", () => {
  const hand = [card("a#1", "Kata"), card("b#2", "Attack"), card("src#1", "Kata")];
  const host = fakeHost({ hand, deck: [card("d#1", "Defense"), card("d#2", "Attack"), card("d#3", "Defense")], answers: [["d#3"]] }); // the discard has one legal card, so only the look asks
  const program = [
    { trigger: "activate", action: "discard", target: "self", amount: 1, options: { from: "hand", filter: { type: "Kata" }, otherThanSource: true, role: "mandatoryCost", preflight: true } },
    { trigger: "activate", action: "inspect", target: "self", amount: 3, options: { reshuffle: false, choose: { max: 1, filter: { type: "Defense" }, destination: "hand" }, remainder: "deckBottom", countsAsDraw: false } },
  ];
  assert.deepEqual(inspectProgram(program), []);
  assert.equal(preflightPasses({ ...runOf(host), trigger: "activate" }, program), true);
  runTrigger(runOf(host), program, "activate");
  assert.deepEqual(host.log.filter(([kind]) => kind !== "ask"), [["discard", "a#1"], ["look", 3, ["d#3"], "deckBottom"]]);
  assert.equal(preflightPasses({ ...runOf(host), trigger: "activate" }, program), false, "no other Kata left to pay with");
});

test("costs: exhausting the source and the remaining cost actions", () => {
  const host = fakeHost({ hand: [card("j#1", "Junk")], answers: [0] });
  const program = [{ trigger: "activate", action: "choice", options: [
    { label: "Use it", costs: [{ action: "exhaustSource", target: "source" }], effects: [{ action: "draw", target: "self", amount: 1 }, { action: "destroyJunk", target: "self", options: { from: "hand" } }, { action: "repair", target: "chosenEquipment", amount: 15, options: { equipped: true, unbroken: true, cap: 100, revealCondition: false } }, { action: "destroySource", target: "source" }] },
    { label: "Decline", effects: [] },
  ] }];
  assert.deepEqual(inspectProgram(program), []);
  runTrigger(runOf(host), program, "activate");
  assert.deepEqual(host.log.filter(([kind]) => kind !== "ask"), [["exhaust"], ["draw", 0, 1], ["destroyJunk", "j#1"], ["repair", 15], ["destroySource"]]);
  host.log.length = 0;
  runTrigger(runOf(host), program, "activate");
  assert.equal(host.log.length, 0, "already exhausted: only Decline is left, so nothing happens");
});

test("equipment contributions go to the host", () => {
  const host = fakeHost();
  runTrigger(runOf(host), [{ trigger: "passive", action: "choice", target: "self", options: { handler: "paperfu.weaponContribution", amount: 1, component: "WeaponATK", scope: "whileEquipped", positiveContributionQualifiesForWear: true, remainsWhileExhausted: true } }], "passive");
  assert.deepEqual(host.log, [["contribution", "paperfu.weaponContribution"]]);
});

test("inspection is strict: unknown options, handlers, procedures and conditions block a card", () => {
  assert.deepEqual(inspectProgram([{ trigger: "onPlay", action: "draw", amount: 1, options: { mystery: true } }]), ["draw option mystery"]);
  assert.deepEqual(inspectProgram([{ trigger: "onPlay", action: "choice", options: { handler: "paperfu.moveSelectedCard" } }]), ["handler paperfu.moveSelectedCard"]);
  assert.deepEqual(inspectProgram([{ trigger: "passive", action: "conditional", options: { procedure: "retainedCoreBossStage" } }]), ["procedure retainedCoreBossStage"]);
  assert.deepEqual(inspectProgram([{ trigger: "onPlay", action: "draw", amount: 1, conditions: [{ kind: "locationEvent", value: "weatherChanged" }] }]), ["condition locationEvent weatherChanged"], "a scene event the game does not report yet");
  assert.deepEqual(inspectProgram([{ trigger: "onPlay", action: "applyStatus", status: "Stapled", target: "opponent", amount: 1 }]), ["applyStatus Stapled without a printed zone"]);
  assert.deepEqual(inspectProgram([]), ["no effect program"]);
});

test("optional costed uses: offered only in their window, costs first, then the printed benefit", () => {
  const program = [{ trigger: "onHit", action: "choice", target: "self", limit: { count: 1, period: "round", scope: "playerCatalog" },
    options: { handler: "paperfu.optionalCostedUse", optional: true, costs: [{ action: "exhaustSource", target: "source", trigger: "onHit" }], validateAllCostsBeforePayment: true, reserveLimitAtCommit: true, window: "onHit", eligibility: "ownHighAttackHit" },
    then: [{ action: "draw", target: "self", amount: 1, trigger: "onHit" }] }];
  assert.deepEqual(inspectProgram(program), []);
  const host = fakeHost({ answers: [0, 0] });
  runTrigger(runOf(host, { role: "attacker", damage: 2, zone: "Mid", attackCard: { tags: [] } }), program, "onHit");
  assert.equal(host.log.length, 0, "a Mid Hit is not eligible");
  runTrigger(runOf(host, { role: "attacker", damage: 2, zone: "High", attackCard: { tags: [] } }), program, "onHit");
  assert.deepEqual(host.log, [["ask", "option"], ["exhaust"], ["draw", 0, 1]]);
  host.state.ready = true;
  runTrigger(runOf(host, { role: "attacker", damage: 2, zone: "High", attackCard: { tags: [] } }), program, "onHit");
  assert.equal(host.log.length, 3, "once per round");
});

test("a used Consumable returns to the Supply after it resolves", () => {
  const host = fakeHost();
  host.returnSourceToSupply = () => host.log.push(["supply"]);
  const program = [{ trigger: "onPlay", action: "draw", target: "self", amount: 1 }, { trigger: "afterResolve", action: "choice", options: { operation: "returnSourceToSupply", afterSourceCardResolution: true } }];
  assert.deepEqual(inspectProgram(program), []);
  runTrigger(runOf(host), program, "onPlay");
  runTrigger(runOf(host), program, "afterResolve");
  assert.deepEqual(host.log, [["draw", 0, 1], ["supply"]]);
});

// ---- Boss plan, step 2: the vocabulary the Boss cards use, on fixture programs ----
const DESCRIBED = { automatic: true, descriptiveOnly: true };
const procedure = (name, options) => ({ trigger: "onPlay", action: "conditional", target: "self", options: { procedure: name, ...DESCRIBED, ...options } });

test("Boss host procedures run only in their exact shape, and the host performs them", () => {
  const arm = procedure("armNextBossAttackPower", { stacking: "replaceSameCatalogMarker", amount: 2, strike: "first", consume: "nextBossAttackDeclaration", expires: "nextHonor" });
  assert.deepEqual(inspectProgram([arm]), []);
  assert.deepEqual(inspectProgram([{ ...arm, options: { ...arm.options, expires: "nextMonday" } }]), ["procedure armNextBossAttackPower"]);
  assert.deepEqual(inspectProgram([{ ...arm, options: { ...arm.options, extra: 1 } }]), ["procedure armNextBossAttackPower"]);
  const { descriptiveOnly: _dropped, ...undescribed } = arm.options;
  assert.deepEqual(inspectProgram([{ ...arm, options: undescribed }]), ["procedure armNextBossAttackPower"]);
  // A procedure's native effect is part of its shape (combat.modifyDefense is not a native effect elsewhere).
  assert.deepEqual(inspectProgram([procedure("modifyBossProfileDEF", { stacking: "replaceSameCatalogMarker", nativeEffect: "combat.modifyDefense", amount: -1, floor: 0, expires: "nextHonor", beforeNormalReversal: true, affectsBossGuardReduction: false })]), []);
  const performed = [];
  const host = { ...fakeHost(), performProcedure: (_run, options) => performed.push(options.procedure) };
  runTrigger(runOf(host), [arm], "onPlay");
  assert.deepEqual(performed, ["armNextBossAttackPower"]);
  runTrigger(runOf(fakeHost()), [arm], "onPlay"); // a host without a Boss seat performs nothing
});

test("Boss conditions are answered by the host; without a Boss seat they never hold", () => {
  const program = [{ trigger: "afterResolve", action: "heal", target: "self", amount: 1, conditions: [{ kind: "teamAttackCardOrdinalAgainstBossThisRound", operator: "==", value: 3 }] }];
  assert.deepEqual(inspectProgram(program), []);
  assert.deepEqual(inspectProgram([{ ...program[0], conditions: [{ kind: "hasFaceUpBossGuard", operator: "==", value: true, zone: "High" }] }]), ["condition hasFaceUpBossGuard (zone)"]);
  const asked = (value) => { const host = { ...fakeHost({ hp: [10, 20] }), bossFact: (_run, kind) => kind === "teamAttackCardOrdinalAgainstBossThisRound" ? value : null }; runTrigger(runOf(host), program, "afterResolve"); return host.state.hp[0]; };
  assert.equal(asked(3), 11);
  assert.equal(asked(2), 10);
  const plain = fakeHost({ hp: [10, 20] });
  runTrigger(runOf(plain), program, "afterResolve");
  assert.equal(plain.state.hp[0], 10);
});

test("facts about a recorded fighter and an Attack's target", () => {
  const ifHolds = (condition, host) => { const program = [{ trigger: "onHit", action: "draw", target: "self", amount: 1, conditions: [condition] }]; assert.deepEqual(inspectProgram(program), []); runTrigger(runOf(host), program, "onHit"); return host.log.some(([kind]) => kind === "draw"); };
  const host = (fields = {}) => ({ ...fakeHost({ hp: [20, 0] }), equipment: () => [{}, {}, {}], tempoSpent: () => true, turnBegunThisRound: () => false, targetHandAtDeclaration: () => 6, ...fields });
  assert.equal(ifHolds({ kind: "recordedTargetConscious", operator: "==", value: true }, host()), false, "the target is at 0 HP");
  assert.equal(ifHolds({ kind: "recordedAttackerConscious", operator: "==", value: false }, host()), true);
  assert.equal(ifHolds({ kind: "targetPermanentEquipmentCount", operator: ">=", value: 3 }, host()), true);
  assert.equal(ifHolds({ kind: "targetPermanentEquipmentCount", operator: ">=", value: 3 }, host({ equipment: () => [{}] })), false);
  assert.equal(ifHolds({ kind: "targetTempoUsed", operator: "==", value: true }, host()), true);
  assert.equal(ifHolds({ kind: "targetControllerInitiateBegunThisRound", operator: "==", value: false }, host()), true);
  assert.equal(ifHolds({ kind: "targetControllerHandSizeAtDeclaration", operator: "<=", value: 3 }, host()), false);
  assert.equal(ifHolds({ kind: "actualStrikeHpLoss", operator: ">=", value: 3 }, host()), false, "only the struck side's run");
});

test("an event's player shares a limit; once per whole Attack; the Attack a source heard declared", () => {
  const program = [{ trigger: "onHit", action: "heal", target: "self", amount: 1, limit: { scope: "round", sharedBy: "eventPlayer+catalogId", count: 1 } }];
  const host = fakeHost({ hp: [10, 20] });
  for (const eventPlayer of [1, 1, 2]) runTrigger(runOf(host, { eventSeats: { eventPlayer } }), program, "onHit");
  assert.equal(host.state.hp[0], 12, "once for player 1, once for player 2");
  const whole = [{ trigger: "onBlock", action: "loseHP", target: "opponent", amount: 1, options: { targetFighter: "recordedAttacker", oncePerWholeAttack: true, damageClass: "direct", nativeEffect: "combat.dealDamage" } }];
  assert.deepEqual(inspectProgram(whole), []);
  assert.deepEqual(inspectProgram([{ ...whole[0], options: { ...whole[0].options, targetFighter: "boundWearerOrPlayingFighter" } }]), ["loseHP targetFighter boundWearerOrPlayingFighter"]);
  const struck = fakeHost();
  const attack = card("attack#1");
  for (let strike = 0; strike < 2; strike += 1) runTrigger(runOf(struck, { attackCard: attack }), whole, "onBlock");
  runTrigger({ ...runOf(struck, { attackCard: attack }), actionKey: 2 }, whole, "onBlock");
  assert.equal(struck.state.hp[1], 18, "one per Attack: its two strikes once, a later play of the card again");
  const heard = [{ trigger: "onAttackDeclared", action: "modifyAttackPower", target: "opponent", amount: -2, options: { strike: "first", eventAttack: true } }];
  assert.deepEqual(inspectProgram(heard), []);
  assert.deepEqual(inspectProgram([{ ...heard[0], target: "self" }]), ["modifyAttackPower eventAttack shape"]);
  const declared = fakeHost();
  runTrigger(runOf(declared, { attackCard: attack }), heard, "onAttackDeclared");
  assert.deepEqual(declared.log, [["power", -2, "heardAttack"]]);
});

test("strike procedures run only in their exact shape, and the host performs them", () => {
  const cap = { ...procedure("capCurrentStrikeDamage", { maximum: 3, order: "afterPreCapBonusesBeforeBarrier" }), trigger: "passive" };
  const slot = { ...procedure("exhaustRecordedTargetEquipmentSlot", { slot: "Feet Armor", maximum: 1, ifPresent: true, passiveArmorRemains: true }), trigger: "onHit" };
  assert.deepEqual(inspectProgram([cap, slot]), []);
  assert.deepEqual(inspectProgram([{ ...cap, options: { ...cap.options, order: "afterBarrier" } }]), ["procedure capCurrentStrikeDamage"]);
  assert.deepEqual(inspectProgram([{ ...slot, options: { ...slot.options, slot: "Pocket" } }]), ["procedure exhaustRecordedTargetEquipmentSlot"], "a slot the rules do not have");
  assert.deepEqual(inspectProgram([{ ...slot, options: { ...slot.options, slot: "Feet Weapon" } }]), ["procedure exhaustRecordedTargetEquipmentSlot"]);
  const performed = [];
  const host = { ...fakeHost(), performProcedure: (_run, options) => performed.push(options.procedure) };
  runTrigger(runOf(host), [cap], "passive");
  runTrigger(runOf(host), [slot], "onHit");
  assert.deepEqual(performed, ["capCurrentStrikeDamage", "exhaustRecordedTargetEquipmentSlot"]);
});

test("Equipment in one of the target's slots, and the Hands its Equipment occupies", () => {
  const boots = { subtype: "Defense Equipment", stats: { Slot: "Feet" } };
  const charm = { subtype: "Gear", stats: { Slot: "Accessory" } };
  const ifHolds = (condition, equipment, hands = 0) => {
    const program = [{ trigger: "passive", action: "draw", target: "self", amount: 1, conditions: [condition] }];
    assert.deepEqual(inspectProgram(program), []);
    const host = { ...fakeHost(), equipment: (id) => id === 1 ? equipment : [], occupiedHands: (id) => id === 1 ? hands : 0 };
    runTrigger(runOf(host), program, "passive");
    return host.log.some(([kind]) => kind === "draw");
  };
  assert.equal(ifHolds({ kind: "targetHasFeetArmor", operator: "==", value: true }, [boots]), true);
  assert.equal(ifHolds({ kind: "targetHasFeetArmor", operator: "==", value: false }, [charm]), true, "an Accessory is not Feet Armor");
  assert.equal(ifHolds({ kind: "targetEquipmentInSlot", slot: "Accessory", operator: "==", value: true }, [charm]), true, "any Equipment in the slot");
  assert.equal(ifHolds({ kind: "targetEquipmentInSlot", slot: "Feet Gear", operator: "==", value: true }, [boots]), false, "narrowed to Gear");
  assert.equal(ifHolds({ kind: "targetOccupiedHands", operator: "==", value: 2 }, [], 2), true);
  assert.deepEqual(inspectProgram([{ trigger: "passive", action: "draw", amount: 1, conditions: [{ kind: "targetEquipmentInSlot", slot: "Pocket", operator: "==", value: true }] }]), ["condition targetEquipmentInSlot slot Pocket"]);
});

test("the target's controller discards, or makes a choice, as themselves", () => {
  const discard = { trigger: "onHit", action: "discard", target: "opponent", amount: 1, options: { from: "hand", controllerChooses: true, ifAble: true, owner: "originalTargetController" } };
  assert.deepEqual(inspectProgram([discard]), []);
  assert.deepEqual(inspectProgram([{ ...discard, target: "self" }]), ["discard owner originalTargetController"], "only the target's controller");
  assert.deepEqual(inspectProgram([{ ...discard, options: { ...discard.options, owner: "anyone" } }]), ["discard owner anyone", "discard target opponent"]);
  const choice = { trigger: "onHit", action: "choice", target: "self", options: { chooser: "playerController", actingController: "originalTargetController", noCardAvailable: "Keep", optionalCostBeforeBenefit: true,
    options: [{ label: "Pay", costs: [{ action: "discard", target: "self", amount: 1, options: { from: "hand" } }], effects: [] }, { label: "Keep", costs: [], effects: [{ action: "draw", target: "self", amount: 1 }] }] } };
  assert.deepEqual(inspectProgram([choice]), []);
  assert.deepEqual(inspectProgram([{ ...choice, options: { ...choice.options, noCardAvailable: "Pay" } }]), ["choice wrapper noCardAvailable"], "the fallback option must cost nothing");
  assert.deepEqual(inspectProgram([{ ...choice, options: { ...choice.options, actingController: "boss" } }]), ["choice wrapper actingController"]);
  const handed = [];
  const host = { ...fakeHost(), actAsFighter: (run, fighterId, ops) => handed.push([fighterId, ops.map((op) => [op.action, op.target, op.options.owner ?? op.options.actingController ?? null])]) };
  runTrigger(runOf(host), [discard, choice], "onHit");
  assert.deepEqual(handed, [[1, [["discard", "self", null]]], [1, [["choice", "self", null]]]], "handed to the target's controller, who is \"self\" to them");
});
