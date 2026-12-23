// Second Printing card unlocks, wave 5: Locations (the first half of the 22 that were blocked). Every test plays real
// Location cards from content/editions/second-printing/ through the engine, seeded:
//   Piercing a Location gives the event's Attack (Service Alley Behind Payroll, Corporate Conference Room); "a Flow
//   Attack" (Flow at play, never the Location's own: Indoor Sandbox Wellness Room); a scene counter spent as a payment
//   after a Hit (Rain-Slick Service Corridor); inspect 2 and keep up to 1 on top, and a draw-then-discard after Junk is
//   destroyed (Archive Basement); a played Defense offered back to its deck top (Uniform Laundry Room); a secret zone
//   per player (Corporate Conference Room); a Market purchase paid partly with a discarded Attack (Municipal Budget
//   Hearing Mat); a two-Hand Weapon exhausted and an Attack set aside until after the Hide draw (Bulk Records Pallet Bay).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { inspectProgram } from "../../engine/effects/effect-program.mjs";
import { choicePrompt, choiceTitle } from "../../app/mat/mat-view.ts";
import { fightLog } from "../../app/mat/fight-log.ts";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");

const BAD_HABIT = "DDB-STA-CORE-001", BODY_KICK = "DDB-STA-CORE-002", JAB = "DDB-STA-CORE-003", SHIN_KICK = "DDB-STA-CORE-004", BREATHING_DRILL = "DDB-STA-CORE-005";
const HIGH_GUARD = "DDB-STA-CORE-009", LOW_GUARD = "DDB-STA-CORE-010";
const SHIN_GUARDS = "DDB-DEQ-CORE-038", FOOT_GUARDS = "DDB-DEQ-CORE-015", BIKE_HELMET = "DDB-DEQ-CORE-005", GUILLOTINE = "DDB-WPN-CORE-001", RULER = "DDB-WPN-CORE-004", COFFEE = "DDB-CON-CORE-001";
const SERVICE_ALLEY = "DDB-LOC-CORE-003", SANDBOX = "DDB-LOC-CORE-005", CONFERENCE = "DDB-LOC-CORE-011", LAUNDRY = "DDB-LOC-CORE-024";
const BUDGET = "DDB-LOC-CORE-030", RAIN_SLICK = "DDB-LOC-CORE-040", PALLET_BAY = "DDB-LOC-CORE-052", ARCHIVE = "DDB-LOC-PPR-003", TURNTABLE = "DDB-LOC-CORE-047", PRODUCE = "DDB-LOC-CORE-017";
const NEXT = "DDB-LOC-CORE-053"; // a quiet Location waiting under the one a test is about
const WAVE = [SERVICE_ALLEY, SANDBOX, CONFERENCE, LAUNDRY, BUDGET, RAIN_SLICK, PALLET_BAY, ARCHIVE, TURNTABLE, PRODUCE];

/** A seeded table with no scene in play until a test stages one; both fighters with empty hands and no DEF. */
function newGame(seed = 7) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]] });
  for (const player of game.players) { player.deck.push(...player.hand.splice(0)); player.def = 0; player.hp = 99; player.maxHp = 99; }
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  return game;
}
function toPhase(game, phase) {
  for (let guard = 0; game.phase !== phase && guard < 20; guard += 1) {
    if (game.pendingChoice) settle(game);
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, phase);
  return game.players[game.activePlayer];
}
function stageScene(game, catalogId, next = [NEXT]) {
  for (const id of [...next].reverse()) game.locationDeck.push(game.cardInstance(data.byId.get(id)));
  game.locationDeck.push(game.cardInstance(data.byId.get(catalogId)));
  assert.ok(game.revealLocation());
  assert.equal(game.currentLocation.catalogId, catalogId);
  return game.currentLocation;
}
const instance = (game, catalogId) => game.cardInstance(data.byId.get(catalogId));
const give = (game, seat, catalogId) => { const card = instance(game, catalogId); game.players[seat].hand.push(card); return card; };
const equip = (game, seat, catalogId) => { const card = instance(game, catalogId); game.players[seat].equipment.push(card); game.players[seat].played.push(card); return card; };
const offer = (game, catalogId) => { const card = instance(game, catalogId); game.market.push(card); return card; };
/** Answer every pending choice: the defender plays `defense` (else takes the hit) and declines Reversals; programs take
 * `pick` (an option id, or a function choosing one) or their first option. Returns what was asked. */
function settle(game, { defense = null, pick = null } = {}) {
  const asked = [];
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    asked.push(pending);
    const wanted = typeof pick === "function" ? pick(pending) : pick;
    const id = ["defense", "reaction"].includes(pending.kind) ? (defense && pending.options.some((option) => option.id === defense) ? defense : "pass")
      : pending.kind === "reversal" ? "pass"
      : wanted !== null && wanted !== undefined && pending.options.some((option) => option.id === wanted) ? wanted : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
  return asked;
}
/** Play an Attack card from hand and finish its strike. */
function attack(game, seat, catalogId, options = {}) {
  const card = give(game, seat, catalogId);
  assert.ok(game.applyAction({ type: "play-attack", playerId: seat, cardId: card.instanceId, ...(options.zone ? { zone: options.zone } : {}) }), `attack with ${card.name}`);
  return settle(game, options);
}
const lastAttack = (game) => game.events.findLast((event) => event.type === "attack");
const sceneIs = (game, catalogId) => game.currentLocation?.catalogId === catalogId;
const nextOwnTurn = (game, player, phase = "Yell") => { game.turns += 2; game.startTurn(player); game.phase = phase; };
const labels = (pending) => pending.options.map((option) => option.label);
const optionId = (pending, label) => pending.options.find((option) => option.label === label)?.id;

test("Card unlocks wave 5: every Location this wave unlocks runs and is dealt to the Location deck", () => {
  for (const id of WAVE) assert.deepEqual(inspectProgram(pack.programs[id]), [], id);
  for (const id of WAVE) assert.ok(data.cards.some((card) => card.catalogId === id), `${id} is in the Location deck`);
});

test("Service Alley Behind Payroll: discard an Armor on reveal to draw; the first Low Attack each turn ignores 2 Armor DEF; the third Low Attack ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  const armor = give(game, me.id, SHIN_GUARDS);
  const hand = me.hand.length;
  stageScene(game, SERVICE_ALLEY);
  const asked = settle(game, { pick: (pending) => pending.playerId === me.id ? optionId(pending, "Discard 1 Armor: draw 1") : null });
  assert.deepEqual(labels(asked[0]), ["Discard 1 Armor: draw 1", "Not now"]);
  assert.ok(asked.every((pending) => pending.playerId === me.id), "only a player with an Armor in hand is asked");
  assert.ok(me.discard.includes(armor));
  assert.equal(me.hand.length, hand, "the Armor paid for the draw");
  // The opponent wears Shin Guards (Armor DEF 2, Legs): the first Low Attack ignores it.
  equip(game, them.id, SHIN_GUARDS);
  attack(game, me.id, SHIN_KICK);
  assert.equal(lastAttack(game).breakdown.piercing, 2, "Piercing 2 against the matching Armor");
  attack(game, me.id, SHIN_KICK);
  assert.equal(lastAttack(game).breakdown.piercing, 0, "only the first Low Attack each turn");
  attack(game, me.id, JAB);
  assert.ok(sceneIs(game, SERVICE_ALLEY), "a High Attack does not count");
  nextOwnTurn(game, me);
  attack(game, me.id, SHIN_KICK);
  assert.equal(lastAttack(game).breakdown.piercing, 2, "a new turn, a new first Low Attack");
  assert.ok(sceneIs(game, NEXT), "Scene Change after the third Low Attack card resolves");
});

test("Indoor Sandbox Wellness Room: a Flow Attack after a Kata this Yell gets +1 first-strike Power; Flow from no source does not count; three Flow Attacks end the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, SANDBOX);
  const power = (event) => event.breakdown.attackParts.find((entry) => entry.label === "Location")?.value ?? 0;
  // A plain Attack has no Flow: it neither gets the bonus nor uses the opportunity.
  attack(game, me.id, JAB);
  assert.equal(power(lastAttack(game)), 0);
  // A Flow Attack without a Kata earlier this Yell uses the opportunity and gets nothing.
  me.nextAttackFlow = true;
  attack(game, me.id, JAB);
  assert.equal(power(lastAttack(game)), 0, "no Kata earlier this Yell");
  const drill = give(game, me.id, BREATHING_DRILL);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: drill.instanceId }));
  settle(game);
  me.nextAttackFlow = true;
  attack(game, me.id, JAB);
  assert.equal(power(lastAttack(game)), 0, "the first Flow Attack this turn already used the opportunity");
  // Next turn: Kata first, then a Flow Attack.
  nextOwnTurn(game, me);
  const second = give(game, me.id, BREATHING_DRILL);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: second.instanceId }));
  settle(game);
  me.nextAttackFlow = true;
  attack(game, me.id, JAB);
  assert.equal(power(lastAttack(game)), 1, "+1 Attack Power on its first strike");
  assert.ok(sceneIs(game, NEXT), "Scene Change after the third Flow Attack card resolves");
});

test("Rain-Slick Service Corridor: the puddle is spent at the first Hit of the first Low Attack each Yell to apply Wet Floor; a Wet Floor fighter's Block ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, RAIN_SLICK);
  assert.equal(game.scene().state.puddle, 1, "one shared puddle counter");
  const asked = attack(game, me.id, SHIN_KICK);
  const pay = asked.find((pending) => pending.kind === "sp-program");
  assert.deepEqual(labels(pay), ["Spend the puddle: give the target 1 Wet Floor", "Not now"]);
  assert.equal(game.statusStacks(them, "Wet Floor"), 1, "the still-conscious target gets Wet Floor");
  assert.equal(game.scene().state.puddle, 0, "the puddle is gone");
  // A later Low Attack this Yell is not the first, and the puddle is spent anyway.
  assert.equal(attack(game, me.id, SHIN_KICK).filter((pending) => pending.kind === "sp-program").length, 0);
  // The Wet Floor fighter Blocks a strike: Scene Change.
  const guard = give(game, them.id, LOW_GUARD);
  me.atk = 0;
  attack(game, me.id, SHIN_KICK, { defense: guard.instanceId });
  assert.equal(lastAttack(game).damage, 0, "Blocked");
  assert.ok(sceneIs(game, NEXT), "Scene Change after a fighter with Wet Floor Blocks");
});

test("Rain-Slick Service Corridor: declining the puddle at the first Hit gives no later chance with that Yell's later Low Attacks", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, RAIN_SLICK);
  attack(game, me.id, SHIN_KICK, { pick: "option:1" });
  assert.equal(game.statusStacks(them, "Wet Floor"), 0);
  assert.equal(game.scene().state.puddle, 1, "declined: the puddle stays");
  assert.equal(attack(game, me.id, SHIN_KICK).filter((pending) => pending.kind === "sp-program").length, 0, "the first Low Attack's chance is gone");
});

test("Archive Basement: each player may inspect up to 2 and keep 1 on top (bottoming the rest); after the first actual Junk destruction each round, draw 1 then discard 1", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  const [under, top] = me.deck.slice(-2);
  const [theirUnder, theirTop] = them.deck.slice(-2);
  const deckSize = me.deck.length;
  stageScene(game, ARCHIVE);
  // The opponent answers second, from the choice queue: their looked-at cards are still offered (they are in the deck).
  // Each player first says how many to inspect ("may inspect up to 2"); both take the first answer, 2.
  const all = settle(game, { pick: (pending) => pending.playerId === me.id ? top.instanceId : theirUnder.instanceId });
  const counts = all.filter((pending) => /Inspect how many/.test(pending.prompt));
  assert.deepEqual(counts.map((pending) => [pending.playerId, labels(pending)]), [[me.id, ["Inspect 2", "Inspect 1", "Inspect none"]], [them.id, ["Inspect 2", "Inspect 1", "Inspect none"]]]);
  const asked = all.filter((pending) => !counts.includes(pending));
  assert.match(asked[0].prompt, /^Archive Basement: You may put 1 back on top/);
  assert.ok(asked[0].options.some((option) => option.id === "done"), "keeping none is allowed");
  assert.equal(me.deck.length, deckSize, "not a draw");
  assert.equal(me.deck.at(-1), top, "the kept card is on top");
  assert.equal(me.deck[0], under, "the other went to the bottom");
  assert.deepEqual(asked[1].options.map((option) => option.id), [theirTop.instanceId, theirUnder.instanceId, "done"], "the second player chooses from their own two cards");
  assert.equal(them.deck.at(-1), theirUnder, "the second player's kept card is on top");
  assert.equal(them.deck[0], theirTop, "and their other card went to the bottom");
  // Junk actually destroyed: the optional cycle, once per round.
  const junk = give(game, me.id, BAD_HABIT);
  const jab = give(game, me.id, JAB);
  game.host().destroyJunk(me.id, [junk.instanceId]);
  const cycle = settle(game, { pick: (pending) => pending.options.some((option) => option.label === "Draw 1, then discard 1") ? optionId(pending, "Draw 1, then discard 1") : jab.instanceId });
  assert.deepEqual(labels(cycle[0]), ["Draw 1, then discard 1", "Not now"]);
  assert.ok(me.discard.includes(jab), "drew, then discarded the chosen card");
  const second = give(game, me.id, BAD_HABIT);
  game.host().destroyJunk(me.id, [second.instanceId]);
  assert.equal(game.pendingChoice, null, "once per round");
});

test("Uniform Laundry Room: bottom-deck a Defense on reveal to draw; the first Defense played each round may go to the deck top after the strike; two top-decks end the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  const spare = give(game, them.id, HIGH_GUARD);
  stageScene(game, LAUNDRY);
  const asked = settle(game, { pick: (pending) => pending.playerId === them.id ? optionId(pending, "Bottom-deck 1 Defense: draw 1") : null });
  assert.deepEqual(labels(asked.find((pending) => pending.playerId === them.id)), ["Bottom-deck 1 Defense: draw 1", "Not now"]);
  assert.equal(them.deck[0], spare, "bottom-decked");
  // The opponent Blocks with Low Guard: after the strike, the Defense may go on top of their deck.
  const guard = give(game, them.id, LOW_GUARD);
  const strike = attack(game, me.id, SHIN_KICK, { defense: guard.instanceId });
  const replace = strike.find((pending) => pending.kind === "sp-program");
  assert.equal(replace.playerId, them.id);
  assert.deepEqual(labels(replace), [`Put ${guard.name} on top of your deck`, "Leave it in your discard pile"]);
  assert.equal(them.deck.at(-1), guard, "on top of their deck");
  assert.ok(!them.discard.includes(guard), "not in the discard pile");
  // A second Defense the same round is not the first: nothing is offered.
  const again = give(game, them.id, LOW_GUARD);
  assert.equal(attack(game, me.id, SHIN_KICK, { defense: again.instanceId }).filter((pending) => pending.kind === "sp-program").length, 0);
  assert.ok(them.discard.includes(again), "left to its normal discard");
  // Next round, declined: no count. Then the round after, taken: Scene Change on the second top-deck.
  game.round += 1;
  const declined = give(game, them.id, LOW_GUARD);
  attack(game, me.id, SHIN_KICK, { defense: declined.instanceId, pick: "option:1" });
  assert.ok(them.discard.includes(declined) && sceneIs(game, LAUNDRY), "declined: discarded as normal, nothing counted");
  game.round += 1;
  const last = give(game, them.id, LOW_GUARD);
  attack(game, me.id, SHIN_KICK, { defense: last.instanceId });
  assert.equal(them.deck.at(-1), last);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the second Defense is top-decked");
});

test("Corporate Conference Room: each player secretly picks a zone (revealed together); the first Attack there each turn gets Piercing 2; Hits in all three zones end the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, CONFERENCE);
  const asked = settle(game, { pick: (pending) => pending.playerId === me.id ? optionId(pending, "Low") : optionId(pending, "High") });
  assert.equal(asked.length, 2, "each player in turn");
  assert.deepEqual(labels(asked[0]), ["High", "Mid", "Low"]);
  assert.match(choicePrompt(game, asked[0], me.id), /Secretly choose a zone/);
  const reveals = game.events.filter((event) => event.type === "scene-choices");
  assert.equal(reveals.length, 1, "revealed once, together, after both chose");
  assert.deepEqual(reveals[0].values, { [me.id]: "Low", [them.id]: "High" });
  assert.ok(fightLog(game, me.id).some((line) => line.startsWith("Corporate Conference Room: ") && line.includes("You chose Low")), "the log reveals the choices");
  equip(game, them.id, SHIN_GUARDS);
  attack(game, me.id, JAB);
  assert.equal(lastAttack(game).breakdown.piercing, 0, "not my zone");
  attack(game, me.id, SHIN_KICK);
  assert.equal(lastAttack(game).breakdown.piercing, 2, "my zone: Piercing 2 on its first strike");
  attack(game, me.id, SHIN_KICK);
  assert.equal(lastAttack(game).breakdown.piercing, 0, "the first such Attack each turn");
  assert.ok(sceneIs(game, CONFERENCE), "Hits in High and Low so far");
  attack(game, me.id, BODY_KICK);
  assert.ok(sceneIs(game, NEXT), "Scene Change after Hits in all three zones");
});

test("Municipal Budget Hearing Mat: a purchase asks how it is paid; discarding an Attack takes 2 off (minimum 1), once per Ascend; the second such purchase ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Ascend");
  stageScene(game, BUDGET);
  const card = offer(game, COFFEE);
  const ordinary = game.purchasePlan(me, card).price;
  const expected = Math.max(1, ordinary - 2);
  assert.equal(game.purchaseCost(me, card), ordinary, "no Attack in hand: the ordinary price");
  const jab = give(game, me.id, JAB);
  assert.equal(game.purchaseCost(me, card), expected, "the lowest price it can be bought for");
  assert.equal(game.purchasePlan(me, card).price, ordinary, "working the price out pays nothing");
  me.focus = 20;
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: card.instanceId }));
  const pending = game.pendingChoice;
  assert.equal(pending.kind, "sp-costed-purchase");
  assert.equal(choiceTitle(pending), "Pay for the purchase");
  assert.deepEqual(labels(pending), [`Discard ${jab.name}: pay ${expected} Focus`, `Pay ${ordinary} Focus`]);
  assert.equal(pending.options[0].cardId, jab.instanceId, "the mat shows the card each payment discards");
  assert.ok(!me.discard.includes(card), "nothing bought before the answer");
  settle(game);
  assert.equal(20 - me.focus, expected, "paid the lowered price");
  assert.ok(me.discard.includes(jab) && me.discard.includes(card), "the Attack was discarded and the card bought");
  // Once during their Ascend: the next purchase is ordinary and asks nothing.
  const second = offer(game, COFFEE);
  give(game, me.id, JAB);
  assert.equal(game.purchaseCost(me, second), ordinary);
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: second.instanceId }));
  assert.equal(game.pendingChoice, null);
  // Next turn: paying the ordinary price spends nothing; then a discounted purchase ends the scene.
  nextOwnTurn(game, me, "Ascend");
  me.focus = 20;
  const third = offer(game, COFFEE);
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: third.instanceId }));
  settle(game, { pick: "ordinary" });
  assert.equal(20 - me.focus, ordinary);
  const fourth = offer(game, COFFEE);
  assert.equal(game.purchaseCost(me, fourth), expected, "declining spent nothing");
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: fourth.instanceId }));
  settle(game);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the second purchase discounted this way");
});

test("Municipal Budget Hearing Mat: a purchase only the lowered price affords offers no ordinary payment", () => {
  const game = newGame();
  const me = toPhase(game, "Ascend");
  stageScene(game, BUDGET);
  const card = offer(game, COFFEE);
  give(game, me.id, JAB);
  me.focus = game.purchaseCost(me, card);
  assert.ok(game.purchasePlan(me, card).price > me.focus);
  assert.ok(game.getLegalActions(me.id).some((action) => action.type === "purchase" && action.cardId === card.instanceId), "affordable with the discard");
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: card.instanceId }));
  assert.equal(game.pendingChoice.options.length, 1, "only the discounted payment");
  settle(game);
  assert.equal(me.focus, 0);
  assert.ok(me.discard.includes(card));
});

test("Bulk Records Pallet Bay: exhaust a two-Hand Weapon and set aside an Attack to draw 1; the Attack returns after this Hide's hand draw", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, PALLET_BAY);
  const ruler = equip(game, me.id, RULER);
  const jab = give(game, me.id, JAB);
  const sceneAction = () => game.getLegalActions(me.id).some((action) => action.type === "use-location");
  assert.equal(sceneAction(), false, "a one-Hand Weapon cannot pay");
  me.equipment = me.equipment.filter((card) => card !== ruler); me.played = me.played.filter((card) => card !== ruler);
  const guillotine = equip(game, me.id, GUILLOTINE);
  assert.equal(sceneAction(), true);
  const hand = me.hand.length;
  assert.ok(game.applyAction(game.getLegalActions(me.id).find((action) => action.type === "use-location")));
  assert.deepEqual(settle(game), [], "one Weapon and one Attack that can pay: nothing to ask");
  assert.ok(game.equipmentIsExhausted(me, guillotine));
  assert.ok(!me.hand.includes(jab), "the Attack is set aside");
  assert.equal(me.hand.length, hand, "set one aside, drew one");
  assert.equal(sceneAction(), false, "once during your Yell");
  // The Hide: the normal hand draw first, then the set-aside Attack comes back (not a draw).
  game.phase = "Hide";
  game.hide(me);
  assert.ok(me.hand.includes(jab), "the exact Attack is back after the Hide draw");
});

test("Armor Inspection Turntable: the first Attack each own turn may take -2 first-strike Power to ignore all matching Armor DEF, asked before Reactions; ignoring 3 and Hitting ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, TURNTABLE);
  equip(game, them.id, SHIN_GUARDS);
  // Declined: the Armor counts, and the first Attack this turn has used the opportunity.
  const declined = attack(game, me.id, SHIN_KICK, { pick: "option:1" });
  assert.deepEqual(labels(declined[0]), ["Take -2 first-strike Power: ignore all matching Armor DEF on that strike", "Not now"]);
  assert.equal(declined[0].playerId, me.id, "the attacker is asked first, before the defender's windows");
  assert.equal(lastAttack(game).block, 2, "declined: Shin Guards' DEF counts");
  assert.equal(attack(game, me.id, SHIN_KICK).filter((pending) => pending.kind === "sp-program").length, 0, "only the first Attack each turn");
  // Next turn, paid: -2 Power and no Armor DEF from Shin Guards (2) and Foot Guards (1): 3 ignored and a Hit.
  equip(game, them.id, FOOT_GUARDS);
  nextOwnTurn(game, me);
  const paid = attack(game, me.id, SHIN_KICK);
  assert.equal(paid[0].playerId, me.id);
  const event = lastAttack(game);
  assert.equal(event.breakdown.attackParts.find((entry) => entry.label === "Location")?.value, -2, "-2 first-strike Power");
  assert.ok(event.damage > 0, "a Hit");
  assert.equal(event.block, 0, "no Armor DEF counted");
  assert.ok(sceneIs(game, NEXT), "Scene Change after such a strike ignores at least 3 Armor DEF and Hits");
});

test("Wellness Produce Counter: before a Consumable use in the Yell, discard an Attack to recover 2 HP after it resolves; once per turn; the second recovery ends the scene", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  stageScene(game, PRODUCE);
  me.hp = 50;
  const jab = give(game, me.id, JAB);
  const coffee = give(game, me.id, COFFEE);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: coffee.instanceId }));
  const pending = game.pendingChoice;
  assert.deepEqual(labels(pending), ["Discard 1 Attack: recover 2 HP after that Consumable resolves", "Not now"]);
  assert.ok(me.hand.includes(coffee), "the use waits for the answer");
  settle(game);
  assert.ok(me.discard.includes(jab), "the Attack paid first");
  assert.ok(!me.hand.includes(coffee), "then the Consumable resolved");
  assert.equal(me.hp, 52, "and 2 HP came after it");
  assert.ok(game.events.some((event) => event.type === "scene-count" && event.key === "produceRecoveries" && event.count === 1));
  // Once during their Yell: the next Consumable this turn asks nothing.
  give(game, me.id, JAB);
  const second = give(game, me.id, COFFEE);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: second.instanceId }));
  assert.equal(game.pendingChoice, null);
  // Declined next turn: nothing paid, nothing healed, nothing counted; the turn after, at full HP, the recovery counts.
  nextOwnTurn(game, me);
  const third = give(game, me.id, COFFEE);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: third.instanceId }));
  settle(game, { pick: "option:1" });
  assert.ok(sceneIs(game, PRODUCE));
  nextOwnTurn(game, me);
  me.hp = me.maxHp;
  const fourth = give(game, me.id, COFFEE);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: fourth.instanceId }));
  settle(game);
  assert.ok(sceneIs(game, NEXT), "Scene Change after the second recovery, even one that healed nothing");
});
