// Second Printing Learned Combos on the real engine (engine/combos/combo-programs.mjs, engine/game.mjs): the
// Combo slot and its once-per-cycle activation, the native choices a Combo makes (choose a fighter, play an Attack
// from hand with riders on that Attack, look at the top of the deck and take cards of different types), and the
// cards that stay blocked because their window or program is not one the engine runs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { inspectCardProgram } from "../../engine/effects/effect-program.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const learningData = createSecondPrintingData(base, { ...pack, learnedCombos: read("learned-combos.json") });
const fighters = base.cards.filter((card) => card.cardType === "Character");
const packCard = (catalogId) => pack.cards.find((card) => card.catalogId === catalogId);

const PERMIT_AND_ROUNDHOUSE = "DDB-CMB-CORE-038";
const LOWERED_EXPECTATIONS = "DDB-CMB-CORE-026";
const PERSONAL_SPACE_VIOLATION = "DDB-CMB-CORE-033";
const QUESTIONABLE_GEOMETRY = "DDB-CMB-CORE-037";
const CURRICULUM_VITAE = "DDB-CMB-CORE-014";
const BODY_KICK = "DDB-STA-CORE-002", JAB = "DDB-STA-CORE-003", CENTER_GUARD = "DDB-STA-CORE-006";
/** A dealt Second Printing Attack carrying this tag (the Combos filter on actual tags). */
const attackTagged = (tag) => data.cards.find((card) => card.edition === "second-printing" && card.subtype === "Attack" && card.tags.includes(tag));

function newGame(seed = 7) {
  // No Locations: a scene's own rules would change the numbers these tests read.
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]], table: { locations: false } });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  // Every Combo costs its printed Momentum; these tests pay for several uses up front (this data has no meter cap).
  for (const player of game.players) game.gainMomentum(player, 1000, "test");
  return game;
}
function toYell(game) {
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
  return game.players[game.activePlayer];
}
const handOf = (game, seat, ids) => { game.players[seat].hand = ids.map((id) => game.cardInstance(data.byId.get(id))); return game.players[seat].hand; };
/** Answer every pending choice with its first option (the defender takes the hit), or `pick` where offered. */
function settle(game, { pick = null } = {}) {
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    const id = ["defense", "reaction", "reversal"].includes(pending.kind) ? "pass" : pick !== null && pending.options.some((option) => option.id === pick) ? pick : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
}
const comboAction = (game, seat) => game.getLegalActions(seat).find((action) => action.type === "activate-combo");
const lastAttack = (game) => [...game.events].reverse().find((event) => event.type === "attack");
const part = (event, label) => event.breakdown.attackParts.find((entry) => entry.label === label)?.value ?? 0;

test("Learned Combos: the ones whose choices, window and whole program the engine runs are dealt to the Combo slot only", () => {
  for (const id of [PERMIT_AND_ROUNDHOUSE, LOWERED_EXPECTATIONS, PERSONAL_SPACE_VIOLATION, QUESTIONABLE_GEOMETRY, CURRICULUM_VITAE]) {
    assert.deepEqual(inspectCardProgram(packCard(id), pack.programs[id]), [], id);
    assert.equal(data.byId.get(id)?.deck, "Learned Combo Slot", `${id} is never a Market card`);
  }
  const game = newGame();
  assert.ok([...game.market, ...game.marketDeck].every((card) => card.subtype !== "Learned Combo"), "no Combo in the Market");
  // Wing It answers a Block, not the Yell: its window is offered right after its player's Defense Blocks (wave 3).
  assert.deepEqual(inspectCardProgram(packCard("DDB-CMB-CORE-053"), pack.programs["DDB-CMB-CORE-053"]), []);
  // A window the engine does not offer keeps its Combo blocked.
  assert.ok(inspectCardProgram({ ...packCard("DDB-CMB-CORE-053"), combo: { ...packCard("DDB-CMB-CORE-053").combo, activationWindow: "Opponent's Hide" } }, pack.programs["DDB-CMB-CORE-053"]).includes("combo window Opponent's Hide"));
  // Completed from their printed text this wave (they were partial: part of the printed payoff was missing).
  for (const id of ["DDB-CMB-CORE-005", "DDB-CMB-CORE-017", "DDB-CMB-CORE-015"]) assert.deepEqual(inspectCardProgram(packCard(id), pack.programs[id]), [], id);
});

test("Learned Combos: Permit and Roundhouse pulls your staple, plays a Kick at +2 and Denies the target on a Hit; once per cycle, no Focus", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  const combo = game.slotLearnedCombo(me.id, data.byId.get(PERMIT_AND_ROUNDHOUSE));
  handOf(game, me.id, [JAB]);
  assert.equal(comboAction(game, me.id), undefined, "no Kick in hand: the Combo could not finish, so it is not offered");
  const [kick] = handOf(game, me.id, [BODY_KICK]);
  game.giveStatus(me, "Stapled", 1, { zone: "High" });
  const focusBefore = me.focus;
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  assert.equal(game.statusStacks(me, "Stapled"), 0, "the staple is removed first, so the Mid Kick is legal");
  const event = lastAttack(game);
  assert.equal(event.card, kick.catalogId);
  assert.equal(part(event, "Effect"), 2, "+2 on its first strike");
  assert.ok(event.damage > 0);
  assert.equal(game.statusStacks(them, "Denied"), 1, "a Hit applies Denied to the target");
  assert.ok(me.played.includes(kick), "an actual card play: the Kick is in the play area");
  assert.equal(me.focus, focusBefore, "the Combo's Attack gives its attacker no Focus");
  assert.ok(game.events.some((entry) => entry.type === "combo-activated" && entry.combo === PERMIT_AND_ROUNDHOUSE));
  handOf(game, me.id, [BODY_KICK]);
  assert.equal(comboAction(game, me.id), undefined, "one activation per controller cycle");
  assert.ok(game.knownCombos(me).includes(combo), "retained after use");
  assert.equal(game.momentum(me), 900, "it cost its printed 100 Momentum");
  // The budget resets at that player's next Initiate.
  game.startTurn(me);
  game.phase = "Yell";
  assert.ok(comboAction(game, me.id), "offered again next turn");
});

test("Learned Combos: Lowered Expectations strips up to 2 Barrier and adds +1 per stack removed to the High Attack's first strike", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(LOWERED_EXPECTATIONS));
  handOf(game, me.id, [JAB, BODY_KICK]);
  game.giveStatus(them, "Barrier", 3);
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  const removed = game.events.filter((event) => event.type === "status" && event.kind === "removed" && event.status === "Barrier" && event.player === them.id);
  assert.equal(removed[0]?.removed, 2, "up to 2 removed before the strike");
  const event = lastAttack(game);
  assert.equal(event.card, JAB, "only the High Attack qualifies");
  assert.equal(event.zone, "High");
  assert.equal(part(event, "Effect"), 4, "2 + 2 removed");
});

test("Learned Combos: Personal Space Violation heals 3 on a Hit, then no more Attacks this Yell", () => {
  // Service-Desk Knee: "On Hit: heal 2 HP."
  const knee = data.byId.get("DDB-ATK-CORE-011");
  assert.ok(knee?.tags.includes("Knee"));
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(PERSONAL_SPACE_VIOLATION));
  handOf(game, me.id, [knee.catalogId, JAB]);
  me.hp = 10;
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.card, knee.catalogId);
  assert.ok(event.damage > 0, "the strike Hits");
  assert.equal(me.hp, 10 + 2 + 3, "the Knee's own 2, then the Combo's 3 after the Hit");
  assert.ok(!game.getLegalActions(me.id).some((action) => action.type === "play-attack"), "you cannot play more Attacks this Yell");
});

test("Learned Combos: Questionable Geometry's Spin Attack may use any zone; after it resolves, look at 3 and take an Attack", () => {
  const spin = attackTagged("Spin");
  assert.ok(spin, "a Spin Attack is dealt");
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(QUESTIONABLE_GEOMETRY));
  handOf(game, me.id, [spin.catalogId]);
  me.deck.push(...[CENTER_GUARD, JAB, CENTER_GUARD].map((id) => game.cardInstance(data.byId.get(id))));
  assert.ok(game.applyAction(comboAction(game, me.id)));
  const zones = game.pendingChoice;
  assert.equal(zones.kind, "attack-zone");
  assert.deepEqual(zones.options.map((option) => option.id).sort(), ["High", "Low", "Mid"]);
  assert.ok(game.resolveChoice({ optionId: "Low" }));
  for (let guard = 0; game.pendingChoice && game.pendingChoice.kind !== "sp-program" && guard < 10; guard += 1) game.resolveChoice({ optionId: "pass" });
  assert.equal(lastAttack(game).zone, "Low");
  const look = game.pendingChoice;
  assert.equal(look?.kind, "sp-program", "the look waits for its player");
  assert.deepEqual(look.options.map((option) => option.label), ["Basic Jab", "Done"], "only the Attack may be taken");
  assert.ok(game.resolveChoice({ optionId: look.options[0].id }));
  // "Bottom the rest in any order": the controller names the deepest card (of the two left, the other goes above it).
  const order = game.pendingChoice;
  assert.equal(order?.prompt.replace(/^.*?: /, ""), "Card to put on the very bottom");
  const deepest = order.options[1].id;
  assert.ok(game.resolveChoice({ optionId: deepest }));
  assert.ok(me.hand.some((card) => card.catalogId === JAB));
  assert.deepEqual(me.deck.slice(0, 2).map((card) => card.catalogId), [CENTER_GUARD, CENTER_GUARD], "the rest go to the bottom");
  assert.equal(me.deck[0].instanceId, deepest, "in the order chosen");
});

test("Learned Combos: Curriculum Vitae takes up to 3 of the top 6 with different card types, and bottoms the rest", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(CURRICULUM_VITAE));
  me.deck = [JAB, BODY_KICK, CENTER_GUARD, JAB].map((id) => game.cardInstance(data.byId.get(id)));
  handOf(game, me.id, []);
  assert.ok(game.applyAction(comboAction(game, me.id)));
  const first = game.pendingChoice;
  assert.equal(first.kind, "sp-program");
  assert.ok(game.resolveChoice({ optionId: first.options.find((option) => option.label === "Basic Jab").id }));
  // Another Attack is no longer offered after an Attack was taken: one card of each type.
  assert.deepEqual(game.pendingChoice.options.map((option) => option.label), ["Center Guard", "Done"]);
  settle(game);
  assert.deepEqual(me.hand.map((card) => card.catalogId).sort(), [JAB, CENTER_GUARD].sort());
  assert.equal(me.deck.length, 2, "the other two go to the bottom");
});

test("Learned Combos: computer opponents use a slotted Combo, and seeded matches with one finish legally", () => {
  for (const seed of [4, 12]) {
    // With the Combo learning rules, the meter fills from each player's own Hits and Blocks.
    const game = new SecondPrintingGame(learningData, { seed, characters: [fighters[seed % fighters.length], fighters[(seed + 3) % fighters.length]] });
    game.slotLearnedCombo(0, learningData.byId.get(PERMIT_AND_ROUNDHOUSE));
    game.slotLearnedCombo(1, learningData.byId.get(LOWERED_EXPECTATIONS));
    game.run({ policy: difficultyPolicy("master") });
    assert.notEqual(game.winner, null, `seed ${seed} finishes`);
    assert.ok(game.events.some((event) => event.type === "combo-activated"), `seed ${seed}: a Combo was used`);
    assert.deepEqual(game.checkInvariants(), []);
  }
});

// ---------- The Learned Combos programmed in this wave from their printed text (redesign/combat-v3/combo-overrides.mjs) ----------

test("Learned Combos: Comment Period Closed plays a Mid Attack at +2; its first strike's Hit applies Denied and 1 Paper Cut", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-013"));
  handOf(game, me.id, [JAB, BODY_KICK]);
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.card, BODY_KICK, "the only Mid Attack");
  assert.equal(event.zone, "Mid");
  assert.equal(part(event, "Effect"), 2);
  assert.ok(event.damage > 0);
  assert.equal(game.statusStacks(them, "Denied"), 1);
  assert.equal(game.statusStacks(them, "Paper Cut"), 1);
});

test("Learned Combos: Body Shop Special recovers 3 (capped at Max HP) the first time its Mid Punch or Kick Hits", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-007"));
  handOf(game, me.id, [BODY_KICK]);
  me.hp = me.maxHp - 1;
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  assert.equal(part(lastAttack(game), "Effect"), 2);
  assert.ok(lastAttack(game).damage > 0);
  assert.equal(me.hp, me.maxHp, "never above Max HP");
});

test("Learned Combos: Bird Law lets a Kick use any zone at +2, then gives Rush Order after the Attack", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-003"));
  handOf(game, me.id, [BODY_KICK, JAB]);
  assert.ok(game.applyAction(comboAction(game, me.id)));
  assert.equal(game.pendingChoice.kind, "attack-zone", "the Body Kick (printed Mid) may go anywhere");
  assert.ok(game.resolveChoice({ optionId: "High" }));
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.card, BODY_KICK, "a Kick, not the Punch");
  assert.equal(event.zone, "High");
  assert.equal(part(event, "Effect"), 2);
  assert.equal(game.statusStacks(me, "Rush Order"), 1, "Hit or not");
});

test("Learned Combos: under Stapled, Bird Law's any-zone Kick may still answer the staple in its recorded zone", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-003"));
  const [kick] = handOf(game, me.id, [BODY_KICK]);
  game.giveStatus(me, "Stapled", 1, { zone: "High" });
  assert.ok(!game.getLegalActions(me.id).some((action) => action.type === "play-attack"), "alone, the Mid Kick cannot answer a High staple");
  assert.ok(comboAction(game, me.id), "with the Combo's permission it can, so the Combo is offered");
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game, { pick: "staple-zone" });
  const event = lastAttack(game);
  assert.equal(event.card, kick.catalogId);
  assert.equal(event.zone, "High");
  assert.equal(game.statusStacks(me, "Stapled"), 0);
});

test("Learned Combos: High-Low Budget Cut removes 1 Barrier, then its Low Attack's first strike gains Piercing 3", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-020"));
  handOf(game, me.id, [JAB, "DDB-STA-CORE-004"]);
  game.giveStatus(them, "Barrier", 2);
  // Piercing ignores Armor DEF only: the target wears Armor covering Low.
  const lowDef = (card) => (data.secondPrinting.programs.get(card.catalogId) ?? []).find((op) => op.options?.handler === "paperfu.armorContribution" && op.options.zones.includes("Low"))?.options.amount ?? 0;
  const lowArmor = data.cards.find((card) => card.subtype === "Defense Equipment" && lowDef(card) > 0);
  assert.ok(lowArmor, "an Armor with Low DEF is dealt");
  const armor = game.cardInstance(lowArmor);
  them.played.push(armor); them.equipment.push(armor);
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  const removed = game.events.find((event) => event.type === "status" && event.kind === "removed" && event.status === "Barrier" && event.player === them.id);
  assert.equal(removed?.removed, 1, "up to 1");
  const event = lastAttack(game);
  assert.equal(event.zone, "Low");
  assert.equal(event.breakdown.piercing, Math.min(3, lowDef(lowArmor)), "its Armor DEF is pierced");
});

test("Learned Combos: Flexible Schedule exhausts a ready Weapon, then applies Wet Floor and Stapled in the zone you record", () => {
  const weapon = data.cards.find((card) => card.edition === "second-printing" && card.subtype === "Weapon");
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-016"));
  assert.equal(comboAction(game, me.id), undefined, "no ready Weapon: not offered");
  const item = game.cardInstance(weapon);
  me.played.push(item); me.equipment.push(item);
  assert.ok(game.applyAction(comboAction(game, me.id)));
  const zone = game.pendingChoice;
  assert.equal(zone.kind, "sp-program", "the zone waits for its player");
  assert.deepEqual(zone.options.map((option) => option.label), ["High", "Mid", "Low"]);
  assert.ok(game.resolveChoice({ optionId: zone.options[2].id }));
  assert.ok(game.equipmentIsExhausted(me, item));
  assert.equal(game.statusStacks(them, "Wet Floor"), 1);
  assert.equal(game.statusStacks(them, "Stapled"), 1);
  assert.equal(game.getState().players[them.id].statuses.find((status) => status.action === "Stapled")?.zone, "Low");
});

test("Learned Combos: Return Receipt tops a wholly Blocked Attack from this Yell, draws 2 and gains 2 Barrier", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-039"));
  const [jab] = handOf(game, me.id, [JAB]);
  assert.equal(comboAction(game, me.id), undefined, "nothing Blocked yet");
  const [guard] = handOf(game, them.id, ["DDB-STA-CORE-009"]);
  game.giveStatus(them, "Barrier", 3);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  for (let step = 0; game.pendingChoice && step < 10; step += 1) {
    const pending = game.pendingChoice;
    game.resolveChoice({ optionId: pending.kind === "defense" && pending.options.some((option) => option.id === guard.instanceId) ? guard.instanceId : pending.options.find((option) => option.id === "pass")?.id ?? pending.options[0].id });
  }
  assert.equal(lastAttack(game).damage, 0, "Blocked");
  me.deck.push(game.cardInstance(data.byId.get(CENTER_GUARD)));
  const handBefore = me.hand.length;
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  assert.ok(me.hand.includes(jab), "the Jab went on top and was drawn back");
  assert.equal(me.hand.length, handBefore + 2);
  assert.equal(game.statusStacks(me, "Barrier"), 2);
});

// ---------- Completed or programmed from their printed text in the Combo learning wave ----------

const THUMBTACK_DISPENSER = "DDB-WPN-CORE-003", CARBON_COPY_CLIP = "DDB-GEA-CORE-001", TRIPLICATE_PARRY = "DDB-DEF-CORE-001", BACKFIST = "DDB-ATK-CORE-006";
/** Put cards straight onto a fighter as equipped (in play), optionally exhausted. */
function equipped(game, seat, ids, { exhausted = [] } = {}) {
  const player = game.players[seat];
  const items = ids.map((id) => game.cardInstance(data.byId.get(id)));
  player.equipment.push(...items); player.played.push(...items);
  for (const item of items) if (exhausted.includes(item.catalogId)) player.exhaustedEquipment.push(item.instanceId);
  return items;
}

test("Learned Combos: Block, Stock, and Barrel needs 2 Equipment and an exhausted one; it draws 2 and readies that item", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-005"));
  me.deck.push(...[JAB, JAB, JAB].map((id) => game.cardInstance(data.byId.get(id))));
  const [weapon] = equipped(game, me.id, [THUMBTACK_DISPENSER], { exhausted: [THUMBTACK_DISPENSER] });
  assert.equal(comboAction(game, me.id), undefined, "one Equipment is not enough");
  equipped(game, me.id, [CARBON_COPY_CLIP]);
  me.hand = [];
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  assert.equal(me.hand.length, 2, "draws 2");
  assert.equal(game.equipmentIsExhausted(me, weapon), false, "the exhausted Weapon is ready again");
  assert.deepEqual(game.checkInvariants(), []);
  // With nothing exhausted it could not finish, so it is not offered.
  game.startTurn(me); game.phase = "Yell";
  assert.equal(comboAction(game, me.id), undefined);
});

test("Learned Combos: Guarded Optimism gains 3 Barrier now and draws 2 at your next Initiate, once", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-017"));
  me.deck.push(...Array.from({ length: 6 }, () => game.cardInstance(data.byId.get(JAB))));
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  assert.equal(game.statusStacks(me, "Barrier"), 3);
  assert.equal(comboAction(game, me.id), undefined, "once per controller cycle: no second delivery can be queued this turn");
  const handBefore = me.hand.length;
  // The player's own next Initiate (the engine's turn start), not a direct call to the delivery.
  game.startTurn(me);
  assert.equal(me.hand.length, handBefore + 2, "the delivery: 2 cards at the next Initiate");
  game.startTurn(me);
  assert.equal(me.hand.length, handBefore + 2, "delivered once, then it ends");
});

test("Learned Combos: Empty Hands, Full Problems bottoms a Defense, then plays a Hand Attack at +4; never with a Weapon equipped", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-015"));
  const [defense, backfist] = handOf(game, me.id, [TRIPLICATE_PARRY, BACKFIST]);
  me.focus = 10;
  const [weapon] = equipped(game, me.id, [THUMBTACK_DISPENSER]);
  assert.equal(comboAction(game, me.id), undefined, "with a Weapon equipped it is not offered");
  me.equipment = me.equipment.filter((card) => card !== weapon); me.played = me.played.filter((card) => card !== weapon);
  handOf(game, me.id, [BACKFIST]);
  assert.equal(comboAction(game, me.id), undefined, "no Defense to bottom: the mandatory payment cannot be made");
  me.hand = [defense, backfist];
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  assert.equal(me.deck[0], defense, "the Defense went to the bottom of the deck");
  const event = lastAttack(game);
  assert.equal(event.card, backfist.catalogId);
  assert.equal(part(event, "Effect"), 4, "+4 on its first strike");
});


test("Learned Combos: \"wholly Blocked\" is zero actual HP loss, so an Attack Barrier absorbed with no Defense card counts (decision 226)", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-039"));
  const [jab] = handOf(game, me.id, [JAB]);
  game.giveStatus(them, "Barrier", 3);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.defense, null, "no Defense card was played");
  assert.equal(event.damage, 0, "Barrier absorbed it all");
  me.deck.push(game.cardInstance(data.byId.get(CENTER_GUARD)));
  assert.ok(comboAction(game, me.id), "the Barrier-absorbed Jab is wholly Blocked");
  assert.ok(game.applyAction(comboAction(game, me.id)));
  settle(game);
  assert.ok(me.hand.includes(jab), "the Jab went on top and was drawn back");
});
