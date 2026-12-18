// Second Printing Learned Combos, card unlocks wave 4: replays of an Attack played earlier this Yell (at the fighter its
// recorded Attack targeted when declared), a Defense the Combo commits in a strike's Defense window, Equipment a Combo
// names on another fighter (ignore its Armor DEF, return it, discard it), Reversals with riders (no Weapon ATK of your
// own, +2 per free Hand, Flow), the Three-Piece Power swap, and a Weapon bought this Ascend swapped in. Every test plays
// the real card through the engine, seeded.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { inspectCardProgram } from "../../engine/effects/effect-program.mjs";
import { windowAnswers } from "../../app/mat/mat-view.ts";
import { fightLog } from "../../app/mat/fight-log.ts";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");
const packCard = (catalogId) => pack.cards.find((card) => card.catalogId === catalogId);

const COMBO = {
  perMyLastElbow: "DDB-CMB-CORE-001", appealDenied: "DDB-CMB-CORE-002", bluntForce: "DDB-CMB-CORE-006", catchAndRelease: "DDB-CMB-CORE-010",
  catchTheseHands: "DDB-CMB-CORE-011", clockIn: "DDB-CMB-CORE-012", headShoulders: "DDB-CMB-CORE-019", meantToDoThat: "DDB-CMB-CORE-021",
  noYouComeHere: "DDB-CMB-CORE-028", notTodayGravity: "DDB-CMB-CORE-029", pointyEnd: "DDB-CMB-CORE-035", purchaseOrder: "DDB-CMB-CORE-036",
  threePiece: "DDB-CMB-CORE-050",
};
const BLITZED = "DDB-CMB-CORE-004";
const JAB = "DDB-STA-CORE-003", BODY_KICK = "DDB-STA-CORE-002", SHIN_KICK = "DDB-STA-CORE-004", CENTER_GUARD = "DDB-STA-CORE-006";
const HIGH_KICK = "DDB-ATK-CORE-059", MID_KNEE = "DDB-ATK-CORE-011", MID_PUNCH = "DDB-ATK-CORE-009", HIGH_PUNCH = "DDB-ATK-CORE-006", LOW_KICK = "DDB-ATK-CORE-005";
const TWO_HAND_WEAPON = "DDB-WPN-CORE-002", ONE_HAND_WEAPON = "DDB-WPN-CORE-004", OTHER_ONE_HAND = "DDB-WPN-CORE-006";
const MID_ARMOR = "DDB-DEQ-CORE-001", OTHER_MID_ARMOR = "DDB-DEQ-CORE-002", GEAR = "DDB-GEA-CORE-004";
const MID_DEFENSE = "DDB-DEF-CORE-002", HIGH_DODGE = "DDB-DEF-CORE-004", MID_PARRY = "DDB-DEF-CORE-025", HIGH_DEFENSE = "DDB-DEF-CORE-001";

function newGame(seed = 7) {
  // No Locations: a scene's own rules would change the numbers these tests read.
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]], table: { locations: false } });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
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
const instance = (game, id) => game.cardInstance(data.byId.get(id));
const handOf = (game, player, ids) => { player.hand = ids.map((id) => instance(game, id)); return player.hand; };
const equip = (game, player, id) => { const card = instance(game, id); player.equipment.push(card); player.played.push(card); return card; };
/** Answer every pending choice: the option labelled (or with the id) `pick` when offered, else pass a window, else the first. */
function settle(game, { pick = [] } = {}) {
  const picks = [].concat(pick);
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    const wanted = pending.options.find((option) => picks.some((label) => option.id === label || option.label === label));
    const id = wanted ? wanted.id : ["defense", "reaction", "reversal"].includes(pending.kind) ? "pass" : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
}
const comboAction = (game, seat) => game.getLegalActions(seat).find((action) => action.type === "activate-combo");
const lastAttack = (game) => [...game.events].reverse().find((event) => event.type === "attack");
const part = (event, label) => event.breakdown.attackParts.find((entry) => entry.label === label)?.value ?? 0;
const blockPart = (event, label) => event.breakdown.blockParts.find((entry) => entry.label === label)?.value ?? 0;
const use = (game, me) => { const action = comboAction(game, me.id); assert.ok(action, "the Combo is offered"); assert.ok(game.applyAction(action)); };
const playAttack = (game, me, card, zone) => { assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: card.instanceId, ...(zone ? { zone } : {}) })); };
const comboOption = (game) => game.pendingChoice?.options.find((option) => String(option.id).startsWith("combo:"));

test("wave 4: the Learned Combos this wave unlocks pass inspection; Blitzed Expectations stays blocked", () => {
  for (const id of Object.values(COMBO)) assert.deepEqual(inspectCardProgram(packCard(id), pack.programs[id]), [], id);
  const coverage = read("coverage.json").cards;
  assert.equal(coverage.find((card) => card.catalogId === BLITZED).status, "blocked", BLITZED);
  assert.deepEqual(read("coverage.json").contractExtensions, [], "recordedOriginalTarget is in the authoring contract");
});

// ---------- Replays: the same card again, at the fighter it targeted when declared ----------

test("wave 4: Per My Last Elbow replays an Attack played earlier this Yell, same fighter, same zone, +2 on its first strike, no Focus", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.perMyLastElbow));
  const [knee] = handOf(game, me, [MID_KNEE, JAB]);
  assert.equal(comboAction(game, me.id), undefined, "nothing played this Yell: not offered");
  playAttack(game, me, knee);
  settle(game);
  const first = lastAttack(game);
  assert.equal(first.zone, "Mid");
  assert.ok(me.played.includes(knee));
  const focus = me.focus;
  use(game, me);
  settle(game);
  const replay = lastAttack(game);
  assert.notEqual(replay, first);
  assert.equal(replay.card, MID_KNEE);
  assert.equal(replay.zone, "Mid", "its original zone");
  assert.equal(replay.defender, first.defender, "the same fighter");
  assert.equal(part(replay, "Combo") + part(replay, "Effect"), 2, "+2 on its first strike");
  assert.equal(me.focus, focus, "the replay grants no printed Focus");
  assert.ok(me.played.includes(knee), "the same card is back in the play area");
  assert.ok(game.events.some((event) => event.type === "combo-replay" && event.combo === COMBO.perMyLastElbow));
  assert.ok(fightLog(game, me.id).some((line) => /^Per My Last Elbow: You replay .+ against /.test(line)), "the log names the replay");
});

test("wave 4: a replay needs the same fighter: a knocked-out or replaced recorded target leaves nothing to replay", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.perMyLastElbow));
  const [knee] = handOf(game, me, [MID_KNEE]);
  playAttack(game, me, knee);
  settle(game);
  assert.ok(comboAction(game, me.id), "offered while that fighter stands");
  game.sp().declarations[knee.instanceId].fighter = (them.activeIndex ?? 0) + 1;
  assert.equal(comboAction(game, me.id), undefined, "a different fighter in that seat is not the recorded original target");
});

test("wave 4: I Meant To Do That replays a wholly Blocked Attack in a different zone, chosen before Reactions, with +3", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.meantToDoThat));
  const [knee] = handOf(game, me, [MID_KNEE]);
  them.hand = [instance(game, MID_DEFENSE), instance(game, CENTER_GUARD)];
  them.def = 10; // the Knee cannot get through
  playAttack(game, me, knee);
  settle(game);
  assert.equal(lastAttack(game).damage, 0);
  them.def = 0;
  use(game, me);
  const zones = game.pendingChoice?.options.map((option) => option.id);
  assert.equal(game.pendingChoice?.kind, "attack-zone");
  assert.ok(!zones.includes("Mid") && zones.includes("High") && zones.includes("Low"), `any zone but Mid: ${zones}`);
  settle(game, { pick: "Low" });
  const replay = lastAttack(game);
  assert.equal(replay.card, MID_KNEE);
  assert.equal(replay.zone, "Low");
  assert.equal(part(replay, "Combo") + part(replay, "Effect"), 3);
});

// ---------- A Defense the Combo commits ----------

test("wave 4: Appeal Denied commits a Defense with +3 Guard; on a Block the attacker gets Denied, and the Block fills no Momentum", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(them.id, data.byId.get(COMBO.appealDenied));
  const [knee] = handOf(game, me, [MID_KNEE]);
  them.hand = [instance(game, MID_DEFENSE)];
  playAttack(game, me, knee);
  if (game.pendingChoice?.kind === "reaction") settle(game, { pick: "pass" });
  assert.equal(game.pendingChoice?.kind, "defense");
  const option = comboOption(game);
  assert.ok(option, "offered beside the Defense cards");
  assert.match(option.label, /Defend with Appeal Denied/);
  assert.deepEqual(windowAnswers(game, game.pendingChoice).map((answer) => answer.kicker), ["Learned Combo"], "the mat shows it as a window answer");
  const momentum = game.momentum(them);
  assert.ok(game.resolveChoice({ optionId: option.id }));
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.defense, MID_DEFENSE);
  assert.equal(blockPart(event, "Effect"), 3, "+3 Guard for this strike");
  assert.equal(event.damage, 0);
  assert.equal(game.statusStacks(me, "Denied"), 1);
  assert.equal(game.momentum(them), momentum - 100, "the Combo's own Block gives no Momentum back");
  assert.ok(fightLog(game, them.id).some((line) => /^Appeal Denied: You defend with /.test(line)), "the log names the Combo's Defense");
});

test("wave 4: a Defense a Combo committed against a strike that never resolved is an ordinary Defense after that turn", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  const defense = instance(game, MID_DEFENSE);
  them.hand = [defense];
  // The Combo committed it, then the strike was cancelled before it resolved.
  game.sp().comboDefenses = { [defense.instanceId]: { player: them.id, sourceId: "combo", catalogId: COMBO.appealDenied, riders: [], bindings: {} } };
  for (let guard = 0; game.activePlayer === me.id && guard < 20; guard += 1) {
    if (game.pendingChoice) settle(game);
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.notEqual(game.activePlayer, me.id, "the turn ended");
  assert.equal(game.sp().comboDefenses?.[defense.instanceId], undefined, "its riders ended with that turn");
});

test("wave 4: Catch and Release Program answers only a Kick, and a Block returns the attacker's Gear to their hand", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(them.id, data.byId.get(COMBO.catchAndRelease));
  const gear = equip(game, me, GEAR);
  const [knee, kick] = handOf(game, me, [MID_KNEE, BODY_KICK]);
  them.hand = [instance(game, MID_DEFENSE), instance(game, CENTER_GUARD)];
  playAttack(game, me, knee);
  if (game.pendingChoice?.kind === "reaction") settle(game, { pick: "pass" });
  assert.equal(comboOption(game), undefined, "a Knee is not a Kick");
  settle(game);
  playAttack(game, me, kick);
  if (game.pendingChoice?.kind === "reaction") settle(game, { pick: "pass" });
  assert.ok(comboOption(game));
  settle(game, { pick: comboOption(game).id });
  assert.equal(lastAttack(game).damage, 0);
  assert.ok(!me.equipment.includes(gear) && me.hand.includes(gear), "the Gear is back in its owner's hand");
});

test("wave 4: Clock In, Block Out needs Tempo to spend on the Defense: +2 Guard, then Rush Order after the strike", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(them.id, data.byId.get(COMBO.clockIn));
  const [knee] = handOf(game, me, [MID_KNEE]);
  them.hand = [instance(game, MID_DEFENSE)];
  them.tempo = false;
  playAttack(game, me, knee);
  if (game.pendingChoice?.kind === "reaction") settle(game, { pick: "pass" });
  assert.equal(comboOption(game), undefined, "no unused Tempo: not offered");
  game.pendingChoice = null; game.declaredAttack = null;
  const game2 = newGame(8);
  const me2 = toYell(game2); const them2 = game2.opponentOf(me2);
  game2.slotLearnedCombo(them2.id, data.byId.get(COMBO.clockIn));
  const [knee2] = handOf(game2, me2, [MID_KNEE]);
  them2.hand = [instance(game2, MID_DEFENSE)];
  them2.tempo = true; me2.tempo = false; them2.speed = me2.speed + 5;
  game2.turnOrder = [them2.id, me2.id]; game2.turnOrderSpeeds = { [them2.id]: 1, [me2.id]: 0 }; // the defender goes first: it holds Tempo
  assert.ok(game2.hasTempoAdvantage(them2, me2), "the defender can legally spend Tempo");
  playAttack(game2, me2, knee2);
  if (game2.pendingChoice?.kind === "reaction") settle(game2, { pick: "pass" });
  assert.ok(comboOption(game2));
  settle(game2, { pick: comboOption(game2).id });
  const event = lastAttack(game2);
  assert.equal(blockPart(event, "Effect"), 2);
  assert.ok(blockPart(event, "Tempo") > 0, "the Tempo is spent on that Defense");
  assert.equal(them2.tempo, false);
  assert.equal(game2.statusStacks(them2, "Rush Order"), 1);
});

// ---------- Equipment a Combo names on another fighter ----------

test("wave 4: Blunt Force Seminar needs a Weapon and the target's Mid Armor; that strike ignores only that Armor's DEF", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.bluntForce));
  handOf(game, me, [MID_KNEE]);
  const armor = equip(game, them, MID_ARMOR);
  assert.equal(comboAction(game, me.id), undefined, "no Weapon: not offered");
  equip(game, me, ONE_HAND_WEAPON);
  use(game, me);
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.zone, "Mid");
  assert.equal(blockPart(event, "Armor"), 0, "the named Armor gives this strike nothing");
  assert.ok(them.equipment.includes(armor), "no discard");
  assert.equal(part(event, "Combo") + part(event, "Effect"), 2);
});

test("wave 4: Pointy End Forward exhausts a Weapon, ignores the named Mid Armor and discards it on the first Hit", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.pointyEnd));
  handOf(game, me, [MID_KNEE]);
  const weapon = equip(game, me, ONE_HAND_WEAPON);
  assert.equal(comboAction(game, me.id), undefined, "no Mid Armor on the target: not offered");
  const armor = equip(game, them, MID_ARMOR);
  use(game, me);
  settle(game);
  const event = lastAttack(game);
  assert.ok(game.equipmentIsExhausted(me, weapon));
  assert.equal(blockPart(event, "Armor"), 0);
  assert.ok(event.damage > 0);
  assert.ok(!them.equipment.includes(armor) && them.discard.includes(armor), "that same Armor is discarded");
  assert.ok(fightLog(game, me.id).some((line) => / is knocked off and discarded\.$/.test(line)), "the log says the Armor came off");
});

test("wave 4: Head, Shoulders, Knees & Regret: any zone at +2; on a Hit the defender discards an Armor covering that zone, of their choice", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.headShoulders));
  handOf(game, me, [HIGH_KICK]);
  const [fortress, apron] = [equip(game, them, MID_ARMOR), equip(game, them, OTHER_MID_ARMOR)];
  use(game, me);
  assert.equal(game.pendingChoice?.kind, "attack-zone");
  assert.ok(game.resolveChoice({ optionId: "Mid" }));
  while (["defense", "reaction"].includes(game.pendingChoice?.kind)) assert.ok(game.resolveChoice({ optionId: "pass" }));
  const event = lastAttack(game);
  assert.equal(event.zone, "Mid");
  assert.equal(part(event, "Combo") + part(event, "Effect"), 2);
  assert.ok(event.damage > 0);
  assert.equal(game.pendingChoice?.kind, "sp-program", "the defender chooses which Armor");
  assert.equal(game.pendingChoice.playerId, them.id);
  assert.ok(game.resolveChoice({ optionId: apron.instanceId }));
  assert.ok(them.equipment.includes(fortress) && them.discard.includes(apron));
});

// ---------- Reversals the Combo makes ----------

/** I attack with `attack` at the other seat, which Blocks with `defense` and is offered the Reversal window. */
function blockAndOpenReversal(game, { attack, defense, comboId, theirHand = [], setup = () => {} }) {
  const me = toYell(game); const them = game.opponentOf(me);
  setup(me, them);
  game.slotLearnedCombo(them.id, data.byId.get(comboId));
  const [card] = handOf(game, me, [attack]);
  const block = instance(game, defense);
  them.hand = [block, ...theirHand.map((id) => instance(game, id))];
  them.def = 10;
  playAttack(game, me, card);
  for (let guard = 0; game.pendingChoice && game.pendingChoice.kind !== "reversal" && guard < 10; guard += 1) {
    const pending = game.pendingChoice;
    const id = pending.kind === "defense" ? block.instanceId : pending.kind === "reaction" ? "pass" : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }));
  }
  them.def = 0;
  return { me, them };
}

test("wave 4: No, YOU Come Here (after a Parry) returns the attacker's Weapon and reverses with none of its own Weapon ATK", () => {
  const game = newGame();
  let theirWeapon = null;
  const { me, them } = blockAndOpenReversal(game, { attack: MID_KNEE, defense: MID_PARRY, comboId: COMBO.noYouComeHere, theirHand: [HIGH_KICK],
    setup: (attacker, blocker) => { theirWeapon = equip(game, attacker, ONE_HAND_WEAPON); equip(game, blocker, OTHER_ONE_HAND); } });
  assert.equal(game.pendingChoice?.kind, "reversal");
  const option = comboOption(game);
  assert.ok(option, "Reversal with No, YOU Come Here");
  settle(game, { pick: option.id });
  assert.ok(me.hand.includes(theirWeapon) && !me.equipment.includes(theirWeapon), "the attacker's Weapon is back in their hand");
  const reversal = lastAttack(game);
  assert.equal(reversal.reversal, true);
  assert.equal(reversal.attacker, them.id);
  assert.equal(part(reversal, "Weapon") + part(reversal, "Equipment"), 0, "its own Weapon adds nothing");
});

test("wave 4: Not Today, Gravity (after a Dodge) bottoms a hand card and reverses with a Kick: Piercing 2 and Flow, never a Flow draw", () => {
  const game = newGame();
  const { them } = blockAndOpenReversal(game, { attack: JAB, defense: HIGH_DODGE, comboId: COMBO.notTodayGravity, theirHand: [HIGH_KICK, CENTER_GUARD],
    setup: (attacker) => equip(game, attacker, "DDB-DEQ-CORE-003") });
  const option = comboOption(game);
  assert.ok(option);
  const flows = [];
  game.attackFlowDecided = (attacker, card, flow) => flows.push(flow);
  const deck = them.deck.length, hand = them.hand.length;
  assert.ok(game.resolveChoice({ optionId: option.id }));
  // Two hand cards: the Combo asks which goes to the bottom (never the only Kick).
  if (game.pendingChoice?.kind === "sp-program") assert.ok(!game.pendingChoice.options.some((entry) => entry.label === "Change-Order Axe Kick"), "the Kick stays for the Reversal");
  settle(game);
  const reversal = lastAttack(game);
  assert.equal(reversal.card, HIGH_KICK);
  assert.equal(reversal.reversal, true);
  assert.equal(them.deck.length, deck + 1, "one card to the bottom of the deck");
  assert.equal(them.hand.length, hand - 2, "the bottomed card and the Kick, and no Flow draw");
  assert.deepEqual(flows, [true], "the Reversal has Flow");
  assert.equal(reversal.breakdown.piercing, 1, "Piercing 2 against the attacker's 1 High Armor DEF");
});

test("wave 4: Catch These Hands: a Punch Reversal +2 per free Hand (max +4), only with no Weapon equipped", () => {
  const game = newGame();
  const { them } = blockAndOpenReversal(game, { attack: MID_KNEE, defense: MID_DEFENSE, comboId: COMBO.catchTheseHands, theirHand: [HIGH_PUNCH] });
  const option = comboOption(game);
  assert.ok(option, "two free Hands, a Punch in hand");
  settle(game, { pick: option.id });
  const reversal = lastAttack(game);
  assert.equal(reversal.card, HIGH_PUNCH);
  assert.equal(part(reversal, "Combo") + part(reversal, "Effect"), 4);

  const shield = newGame(9);
  blockAndOpenReversal(shield, { attack: MID_KNEE, defense: MID_DEFENSE, comboId: COMBO.catchTheseHands, theirHand: [HIGH_PUNCH], setup: (attacker, blocker) => equip(shield, blocker, "DDB-DEQ-CORE-004") });
  settle(shield, { pick: comboOption(shield).id });
  assert.equal(part(lastAttack(shield), "Combo") + part(lastAttack(shield), "Effect"), 2, "a one-Hand shield leaves one free Hand: +2");

  const armed = newGame(9);
  blockAndOpenReversal(armed, { attack: MID_KNEE, defense: MID_DEFENSE, comboId: COMBO.catchTheseHands, theirHand: [HIGH_PUNCH], setup: (attacker, blocker) => equip(armed, blocker, ONE_HAND_WEAPON) });
  assert.equal(comboOption(armed), undefined, "a Weapon equipped: not offered");
  assert.ok(them);
});

// ---------- Three-Piece, No Biscuit; Purchase Order of Pain ----------

test("wave 4: Three-Piece, No Biscuit reveals 2 Hand Attacks and uses their summed Power (capped at 6) when it is higher", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.threePiece));
  handOf(game, me, [MID_PUNCH, HIGH_PUNCH]);
  assert.equal(comboAction(game, me.id), undefined, "no Kick to play: not offered");
  handOf(game, me, [MID_PUNCH, HIGH_PUNCH, BODY_KICK]);
  use(game, me);
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.card, BODY_KICK);
  assert.equal(part(event, "Combo") + part(event, "Effect"), 2, "2 + 2 = 4 replaces the Kick's printed 2");
  assert.equal(me.hand.length, 2, "the revealed cards stay in hand, released after the Attack");
  assert.deepEqual(game.sp().reserved, []);
});

test("wave 4: Purchase Order of Pain swaps a Weapon bought this Ascend in for an equipped one, ready, with no Equip Focus", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.purchaseOrder));
  const old = equip(game, me, ONE_HAND_WEAPON);
  game.applyAction({ type: "pass", playerId: me.id });
  for (let guard = 0; game.phase !== "Ascend" && guard < 5; guard += 1) game.applyAction({ type: "pass", playerId: me.id });
  assert.equal(game.phase, "Ascend");
  const bought = instance(game, TWO_HAND_WEAPON);
  me.discard.push(bought);
  assert.equal(comboAction(game, me.id), undefined, "nothing bought this Ascend");
  (game.sp().ascendPurchases ??= {})[me.id] = [bought.instanceId];
  const focus = me.focus;
  use(game, me);
  settle(game);
  assert.ok(me.equipment.includes(bought) && !game.equipmentIsExhausted(me, bought), "equipped from the discard, ready");
  assert.ok(me.discard.includes(old) && !me.equipment.includes(old));
  assert.equal(me.focus, focus, "no printed Equip Focus");
});
