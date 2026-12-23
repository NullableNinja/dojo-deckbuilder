// Second Printing Learned Combos, card unlocks wave 3: the Combo's own choices of your cards and statuses
// (engine/combos/combo-programs.mjs: select from hand, play area, discard or Equipment; a chosen status; "that many"), what it
// does with them (destroy, bottom-deck, discard, exhaust, draw N + count, a count of Barrier, wash a status off), and
// the Combo resolvers written out as those pieces (engine/combos/combo-compositions.mjs). Every test plays the real card
// through the engine, seeded.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });
import { inspectCardProgram } from "../../engine/effects/effect-program.mjs";
import { windowAnswers } from "../../app/mat/mat-view.ts";
import { whyNotPlayableHand } from "../../engine/why-not.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");
const packCard = (catalogId) => pack.cards.find((card) => card.catalogId === catalogId);

const COMBO = {
  improvisedCurriculum: "DDB-CMB-CORE-022", innerPeace: "DDB-CMB-CORE-023", kataLytic: "DDB-CMB-CORE-024", maximumOverdojo: "DDB-CMB-CORE-027",
  panicIntoPurpose: "DDB-CMB-CORE-031", pocketSnack: "DDB-CMB-CORE-034", stickAround: "DDB-CMB-CORE-043", swanSong: "DDB-CMB-CORE-044",
  sweepDreams: "DDB-CMB-CORE-045", threeBreaths: "DDB-CMB-CORE-047", threeForms: "DDB-CMB-CORE-048", hydration: "DDB-CMB-CORE-049",
  twoSticks: "DDB-CMB-CORE-051", serenity: "DDB-CMB-CORE-052", wrongDoor: "DDB-CMB-CORE-054", slipAndSeal: "DDB-CMB-PPR-001",
  inkfire: "DDB-CMB-PPR-002", bonfire: "DDB-CMB-PPR-003", paperTrail: "DDB-CMB-PPR-004",
};
const JAB = "DDB-STA-CORE-003", BODY_KICK = "DDB-STA-CORE-002", BAD_HABIT = "DDB-STA-CORE-001", BREATHING_DRILL = "DDB-STA-CORE-005", CENTER_GUARD = "DDB-STA-CORE-006";
const HIGH_KICK = "DDB-ATK-CORE-059", LOW_KICK = "DDB-ATK-CORE-005", MID_KNEE = "DDB-ATK-CORE-011", PRIORITY_STAMP = "DDB-ATK-CORE-001";
const TWO_HAND_WEAPON = "DDB-WPN-CORE-002", ONE_HAND_WEAPON = "DDB-WPN-CORE-004", OTHER_ONE_HAND = "DDB-WPN-CORE-006";
const CONSUMABLE = "DDB-CON-CORE-016", KATA = "DDB-KAT-CORE-002", DEFENSE = "DDB-DEF-CORE-002";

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
/** Answer every pending choice with its first option (the defender takes the hit), or the option labelled `pick`. */
function settle(game, { pick = [] } = {}) {
  const picks = [].concat(pick);
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    const wanted = pending.options.find((option) => picks.some((label) => option.id === label || option.label === label));
    const id = ["defense", "reaction", "reversal"].includes(pending.kind) ? "pass" : wanted ? wanted.id : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
}
const comboAction = (game, seat) => game.getLegalActions(seat).find((action) => action.type === "activate-combo");
const lastAttack = (game) => [...game.events].reverse().find((event) => event.type === "attack");
const part = (event, label) => event.breakdown.attackParts.find((entry) => entry.label === label)?.value ?? 0;
const use = (game, me) => { const action = comboAction(game, me.id); assert.ok(action, "the Combo is offered"); assert.ok(game.applyAction(action)); };

test("wave 3: the Combos whose choices and resolvers the engine now runs pass inspection, and Bad Habit's core rule runs", () => {
  for (const id of Object.values(COMBO)) assert.deepEqual(inspectCardProgram(packCard(id), pack.programs[id]), [], id);
  const coverage = read("coverage.json").cards;
  assert.equal(coverage.find((card) => card.catalogId === BAD_HABIT).status, "runs", "no Technique effect: its whole text is the core Bad Habit rule");
  const game = newGame();
  const me = toYell(game);
  handOf(game, me, [BAD_HABIT, JAB, BAD_HABIT, BAD_HABIT]);
  const copies = me.hand.filter((card) => card.catalogId === BAD_HABIT);
  const focus = me.focus;
  const cash = game.getLegalActions(me.id).filter((action) => action.type === "bad-habit-focus");
  assert.deepEqual(cash.map((action) => action.cardId), copies.map((card) => card.instanceId), "every copy is offered, each by its own card");
  const reasons = whyNotPlayableHand(game, me.id);
  assert.ok(copies.every((card) => reasons.get(card.instanceId) === null), "every copy reads as playable");
  assert.ok(game.applyAction(cash[1]), "the copy the player chose");
  assert.equal(me.focus, focus + 1);
  assert.ok(!me.hand.includes(copies[1]) && me.discard.includes(copies[1]), "that copy, and only that one, is discarded");
  assert.ok(me.hand.includes(copies[0]) && me.hand.includes(copies[2]));
  assert.equal(game.getLegalActions(me.id).filter((action) => action.type === "bad-habit-focus").length, 0, "once in your Yell");
  const after = whyNotPlayableHand(game, me.id);
  assert.ok([copies[0], copies[2]].every((card) => after.get(card.instanceId)?.kind === "used"), "the other copies read as spent");
});

test("Bad Habit: a replay that names no copy cashes the first; the first copy keeps its old place in the move list", () => {
  const game = newGame();
  const me = toYell(game);
  handOf(game, me, [BAD_HABIT, JAB, BAD_HABIT]);
  const first = me.hand[0];
  const legal = game.getLegalActions(me.id);
  const habits = legal.map((action, at) => ({ action, at })).filter(({ action }) => action.type === "bad-habit-focus");
  const pass = legal.findIndex((action) => action.type === "pass");
  assert.ok(habits[0].at < pass, "the first copy keeps its old place");
  assert.deepEqual(habits.slice(1).map(({ at }) => at), habits.slice(1).map((_, nth) => legal.length - habits.length + 1 + nth), "the other copies come last, so a code written before every copy was offered still reads the same moves");
  assert.deepEqual(game.distinctActions(legal).filter((action) => action.type === "bad-habit-focus"), [habits[0].action], "a bot sees the copies as one choice");
  assert.ok(game.applyAction({ type: "bad-habit-focus", playerId: me.id }), "an old replay's action, with no cardId");
  assert.ok(me.discard.includes(first) && !me.hand.includes(first));
});

// ---------- Combo resolvers written out as plain pieces ----------

test("wave 3: Swan Song plays a High Kick with +4 and Piercing 2 on its first strike; no more Attacks this Yell", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.swanSong));
  handOf(game, me, [BODY_KICK, JAB]);
  assert.equal(comboAction(game, me.id), undefined, "no High Kick in hand: not offered");
  handOf(game, me, [BODY_KICK, HIGH_KICK, JAB]);
  use(game, me);
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.card, HIGH_KICK);
  assert.equal(event.zone, "High");
  assert.equal(part(event, "Effect"), 4);
  assert.ok(!game.getLegalActions(me.id).some((action) => action.type === "play-attack"), "after it resolves, no more Attacks this Yell");
});

test("wave 3: Sweep Dreams plays a Low Kick at +2; its first Hit staples the target High and gives 1 Crumpled", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.sweepDreams));
  handOf(game, me, [JAB, LOW_KICK]);
  use(game, me);
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.card, LOW_KICK);
  assert.equal(part(event, "Effect"), 2);
  assert.ok(event.damage > 0);
  assert.equal(game.statusStacks(them, "Stapled"), 1);
  assert.equal(game.sp().ledger.seats[them.id].stapledZone ?? "High", "High");
  assert.equal(game.statusStacks(them, "Crumpled"), 1);
});

test("wave 3: Wrong Door, Right Elbow plays a Mid Attack at +2 and, on a Hit, returns a small Attack from the discard", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.wrongDoor));
  handOf(game, me, [MID_KNEE]);
  me.discard = [instance(game, HIGH_KICK), instance(game, JAB)];
  use(game, me);
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.card, MID_KNEE);
  assert.ok(event.damage > 0);
  assert.deepEqual(me.hand.map((card) => card.catalogId), [JAB], "the Jab (printed Power 1) comes back; the 3-Power Kick cannot");
});

test("wave 3: Weaponized Serenity exhausts a Weapon for 3 HP and 2 Barrier, then no more Attacks this Yell", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.serenity));
  handOf(game, me, [JAB]);
  assert.equal(comboAction(game, me.id), undefined, "no ready Weapon: not offered");
  const weapon = equip(game, me, ONE_HAND_WEAPON);
  me.hp = me.maxHp - 5;
  use(game, me);
  settle(game);
  assert.ok(game.equipmentIsExhausted(me, weapon));
  assert.equal(me.hp, me.maxHp - 2);
  assert.equal(game.statusStacks(me, "Barrier"), 2);
  assert.ok(!game.getLegalActions(me.id).some((action) => action.type === "play-attack"));
});

test("wave 3: Stick Around exhausts a two-Hand Weapon for 3 Barrier; the next played Defense before the Hide gets +2 Guard", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.stickAround));
  equip(game, me, ONE_HAND_WEAPON);
  assert.equal(comboAction(game, me.id), undefined, "a one-Hand Weapon does not pay");
  const weapon = equip(game, me, TWO_HAND_WEAPON);
  use(game, me);
  settle(game);
  assert.ok(game.equipmentIsExhausted(me, weapon));
  assert.equal(game.statusStacks(me, "Barrier"), 3);
  const defense = instance(game, DEFENSE);
  const first = game.applyCardEffects(me, defense, "onDefenseDeclared", { zone: defense.zone, opponent: game.opponentOf(me) });
  assert.equal(first.guardModifier, 2, "the next played Defense takes it");
  const second = game.applyCardEffects(me, instance(game, DEFENSE), "onDefenseDeclared", { zone: defense.zone, opponent: game.opponentOf(me) });
  assert.equal(second.guardModifier ?? 0, 0, "only the next one");
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.stickAround));
  game.sp().comboCycleUsed = {};
  game.setEquipmentReady(me, weapon, true);
  use(game, me);
  settle(game);
  game.hide(me);
  assert.deepEqual(game.sp().defenseRiders, [], "unused, it ends at the Hide");
});

test("wave 3: Two Sticks, No Plan exhausts two one-Hand Weapons, takes back up to 2 Defenses and readies +1 Guard", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.twoSticks));
  const weapons = [equip(game, me, ONE_HAND_WEAPON)];
  me.discard = [instance(game, DEFENSE), instance(game, DEFENSE), instance(game, CENTER_GUARD), instance(game, JAB)];
  assert.equal(comboAction(game, me.id), undefined, "two one-Hand Weapons are needed");
  weapons.push(equip(game, me, OTHER_ONE_HAND));
  handOf(game, me, []);
  use(game, me);
  const pick = game.pendingChoice;
  assert.equal(pick.kind, "sp-program");
  settle(game);
  assert.ok(weapons.every((weapon) => game.equipmentIsExhausted(me, weapon)));
  assert.equal(me.hand.length, 2, "up to 2 Defenses come back");
  assert.ok(me.hand.every((card) => card.subtype === "Defense" || Number(card.stats?.Guard) > 0));
  assert.equal(game.sp().defenseRiders.find((entry) => entry.player === me.id)?.guard, 1);
});

test("wave 3: Three-Piece & Hydration discards an Attack and a Consumable together, recovers 4 and draws 3", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.hydration));
  handOf(game, me, [JAB, BODY_KICK]);
  assert.equal(comboAction(game, me.id), undefined, "no Consumable: nothing is paid and it is not offered");
  handOf(game, me, [JAB, CONSUMABLE]);
  me.hp = me.maxHp - 6;
  const deck = me.deck.length;
  use(game, me);
  settle(game);
  assert.deepEqual(me.discard.map((card) => card.catalogId).sort(), [CONSUMABLE, JAB].sort());
  assert.equal(me.hp, me.maxHp - 2);
  assert.equal(deck - me.deck.length, 3);
});

test("wave 3: Slip and Seal turns a target's Wet Floor into Laminate, then Barrier 2, draw 1 and discard 1", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.slipAndSeal));
  handOf(game, me, [JAB]);
  assert.equal(comboAction(game, me.id), undefined, "the target needs Wet Floor");
  game.giveStatus(them, "Wet Floor", 1);
  use(game, me);
  settle(game);
  assert.equal(game.statusStacks(them, "Wet Floor"), 0);
  assert.equal(game.statusStacks(them, "Laminate"), 1);
  assert.equal(game.statusStacks(me, "Barrier"), 2);
  assert.equal(me.hand.length, 1, "drew 1, then discarded 1");
  assert.equal(me.discard.length, 1);
});

test("wave 3: Inkfire removes 1 Scorch, deals 3 direct HP loss and applies 1 Ink Blot", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.inkfire));
  game.giveStatus(them, "Scorch", 2);
  assert.equal(comboAction(game, me.id), undefined, "both Ink Blot and Scorch are needed");
  game.giveStatus(them, "Ink Blot", 1);
  const hp = them.hp;
  use(game, me);
  settle(game);
  assert.equal(game.statusStacks(them, "Scorch"), 1);
  assert.equal(them.hp, hp - 3);
  assert.equal(game.statusStacks(them, "Ink Blot"), 2);
});

test("wave 3: Carbon-Copy Bonfire removes 1 or 2 Crumpled for that much Scorch; removing 2 also draws 2 and discards 1", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.bonfire));
  game.giveStatus(them, "Crumpled", 1);
  handOf(game, me, []);
  use(game, me);
  assert.equal(game.pendingChoice, null, "with 1 stack only the first option is possible, and it is taken");
  assert.equal(game.statusStacks(them, "Crumpled"), 0);
  assert.equal(game.statusStacks(them, "Scorch"), 1);
  assert.equal(me.hand.length, 0);
  const again = newGame(9);
  const mine = toYell(again); const theirs = again.opponentOf(mine);
  again.slotLearnedCombo(mine.id, data.byId.get(COMBO.bonfire));
  again.giveStatus(theirs, "Crumpled", 2);
  handOf(again, mine, []);
  use(again, mine);
  settle(again, { pick: "Remove 2 Crumpled: apply 2 Scorch, then draw 2 and discard 1" });
  assert.equal(again.statusStacks(theirs, "Crumpled"), 0);
  assert.equal(again.statusStacks(theirs, "Scorch"), 2);
  assert.equal(mine.hand.length, 1, "drew 2, discarded 1");
});

test("wave 3: Paper Trail applies 2 Paper Cut; bottoming an Attack that Hit the target this Yell draws 1 and gives Rush Order", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.paperTrail));
  const [jab] = handOf(game, me, [JAB]);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId, targetId: them.id }));
  settle(game);
  assert.ok(lastAttack(game).damage > 0, "the Jab Hit");
  const deck = me.deck.length;
  use(game, me);
  settle(game, { pick: "Bottom-deck an Attack from play: draw 1" });
  assert.equal(game.statusStacks(them, "Paper Cut"), 2);
  assert.equal(me.deck[0].instanceId, jab.instanceId, "the Jab went to the bottom");
  assert.equal(me.deck.length, deck, "one drawn, one bottomed");
  assert.equal(game.statusStacks(me, "Rush Order"), 1);
});

test("wave 3: Three Forms, No Refunds reserves 1 discarded Attack until after the Hide draw and bottoms the others, then draws 1", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.threeForms));
  const discards = [instance(game, JAB), instance(game, BODY_KICK), instance(game, CENTER_GUARD)];
  me.discard = [...discards];
  handOf(game, me, []);
  use(game, me);
  const choose = game.pendingChoice;
  assert.deepEqual(choose.options.map((option) => option.id).sort(), [discards[0].instanceId, discards[1].instanceId].sort(), "only Attacks may be chosen");
  settle(game, { pick: [discards[0].instanceId, discards[1].instanceId, "Done"] });
  assert.equal(me.discard.length, 1, "the Defense stays");
  assert.equal(me.hand.length, 1, "drew 1");
  const reserved = game.sp().escrow.filter((entry) => entry.player === me.id);
  assert.equal(reserved.length, 1, "one Attack is set aside");
  game.hide(me);
  assert.ok(me.hand.some((card) => card.instanceId === reserved[0].card.instanceId), "it joins the hand after the Hide draw");
});

test("wave 3: Three Breaths, One Regret draws 2, bottoms 1, costs 1 HP; the next Attack gets +2 and Flow, and its Focus and Momentum as normal (CARDS-R3)", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.threeBreaths));
  handOf(game, me, [JAB]);
  me.deck.push(instance(game, JAB), instance(game, JAB));
  const hp = me.hp;
  use(game, me);
  settle(game);
  assert.equal(me.hp, hp - 1);
  assert.equal(me.hand.length, 2, "drew 2, bottomed 1");
  const focus = me.focus;
  const [attack] = me.hand;
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: attack.instanceId, targetId: them.id }));
  settle(game);
  const event = lastAttack(game);
  assert.ok(event.damage > 0);
  assert.equal(part(event, "Next Attack"), 2, "+2 on its first strike");
  assert.equal(me.hand.length, 2, "the other card, and its Flow draw");
  // The card prints no "no Focus or Momentum" (Hands, Feet, Repeat does): the Attack is the player's own.
  assert.equal(me.focus, focus + Number(attack.focusValue ?? 0), "its printed Focus");
  assert.equal(game.sp().comboAttacks?.[attack.instanceId], undefined, "not the Combo's Attack, so its Momentum is not withheld either");
});

// ---------- A Combo's own choices of your cards ----------

test("wave 3: Improvised Curriculum discards an equipped Weapon, plays an Improvised Attack at +3, then draws 1", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.improvisedCurriculum));
  handOf(game, me, [PRIORITY_STAMP]);
  assert.equal(comboAction(game, me.id), undefined, "no equipped Weapon to discard");
  const weapon = equip(game, me, ONE_HAND_WEAPON);
  use(game, me);
  settle(game);
  assert.ok(me.discard.includes(weapon) && !me.equipment.includes(weapon), "the Weapon is discarded");
  const event = lastAttack(game);
  assert.equal(event.card, PRIORITY_STAMP);
  assert.equal(part(event, "Effect"), 3);
  assert.equal(me.hand.length, 1, "drew 1 after the whole Attack");
});

test("wave 3: Inner Peace Was a Mistake destroys a Kata from hand or play, recovers 4 and draws 2", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.innerPeace));
  handOf(game, me, [JAB]);
  assert.equal(comboAction(game, me.id), undefined, "no Kata to destroy");
  // "Ongoing Katas are ineligible" (no printed Kata is Ongoing yet; the filter is still honoured).
  const ongoing = { ...instance(game, BREATHING_DRILL), tags: [...(data.byId.get(BREATHING_DRILL).tags ?? []), "Ongoing"] };
  me.played.push(ongoing);
  assert.equal(comboAction(game, me.id), undefined, "an Ongoing Kata in play is not a Kata it may destroy");
  me.played = me.played.filter((card) => card !== ongoing);
  const [kata] = handOf(game, me, [BREATHING_DRILL]);
  me.hp = me.maxHp - 6;
  use(game, me);
  settle(game);
  assert.ok(me.destroyed.includes(kata));
  assert.equal(me.hp, me.maxHp - 2);
  assert.equal(me.hand.length, 2);
});

test("wave 3: Kata-lytic Converter bottoms a Kata, plays an Attack with Piercing 3 and draws 1 after it", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.kataLytic));
  const kata = instance(game, KATA);
  me.played.push(kata);
  handOf(game, me, [JAB]);
  use(game, me);
  settle(game);
  assert.equal(me.deck[0], kata, "the Kata from the play area is on the bottom");
  assert.equal(lastAttack(game).card, JAB);
  assert.equal(me.hand.length, 1, "drew 1 after the Attack");
});

test("wave 3: Maximum Overdojo exhausts 1 to 3 ready items; the Attack's first strike gets +1 per item", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.maximumOverdojo));
  const items = [equip(game, me, ONE_HAND_WEAPON), equip(game, me, OTHER_ONE_HAND)];
  handOf(game, me, [JAB]);
  use(game, me);
  settle(game, { pick: [...items.map((card) => card.instanceId), "Done"] });
  assert.ok(items.every((card) => game.equipmentIsExhausted(me, card)));
  const event = lastAttack(game);
  assert.equal(event.card, JAB);
  assert.equal(part(event, "Effect"), 2);
});

test("wave 3: Panic Into Purpose destroys 1 or 2 Junk, draws one more than that and gains that much Barrier", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.panicIntoPurpose));
  const junk = handOf(game, me, [BAD_HABIT, BAD_HABIT, JAB]).slice(0, 2);
  use(game, me);
  settle(game, { pick: [...junk.map((card) => card.instanceId), "Done"] });
  assert.ok(junk.every((card) => me.destroyed.includes(card)));
  assert.equal(me.hand.length, 1 + 3, "the Jab, and 3 drawn");
  assert.equal(game.statusStacks(me, "Barrier"), 2);
});

test("wave 3: Pocket Snack Tactics bottoms a Consumable, washes off one status you have and recovers 4", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get(COMBO.pocketSnack));
  const [snack] = handOf(game, me, [CONSUMABLE]);
  assert.equal(comboAction(game, me.id), undefined, "no negative status to wash off");
  game.giveStatus(me, "Paper Cut", 2);
  game.giveStatus(me, "Denied", 1);
  me.hp = me.maxHp - 5;
  use(game, me);
  const which = game.pendingChoice;
  assert.deepEqual(which.options.map((option) => option.label).sort(), ["Remove Denied", "Remove Paper Cut"], "only statuses you have");
  settle(game, { pick: "Remove Paper Cut" });
  assert.equal(me.deck[0], snack, "saved on the bottom, not used");
  assert.equal(game.statusStacks(me, "Paper Cut"), 0, "every stack");
  assert.equal(game.statusStacks(me, "Denied"), 1);
  assert.equal(me.hp, me.maxHp - 1);
});

// ---------- Combo windows outside the Yell: right after a Block, the Reversal window, and the Ascend ----------

const WING_IT = "DDB-CMB-CORE-053", YOU_MISSED = "DDB-CMB-CORE-055", ROPE_A_DOPE = "DDB-CMB-CORE-040", SHIN_HAPPENS = "DDB-CMB-CORE-042";
const PAPERWORK = "DDB-CMB-CORE-032", TAX_AUDIT = "DDB-CMB-CORE-046";
const HIGH_GUARD = "DDB-STA-CORE-009", LOW_GUARD = "DDB-STA-CORE-010", SHIN_KICK = "DDB-STA-CORE-004", DODGE = "DDB-DEF-CORE-004";

/** The active player Attacks the other, who Blocks with the first Defense in hand; returns { attacker, defender }. */
function blockAnAttack(game, combo, attack, defenderHand) {
  const attacker = toYell(game); const defender = game.opponentOf(attacker);
  game.slotLearnedCombo(defender.id, data.byId.get(combo));
  const [card] = handOf(game, attacker, [attack]);
  handOf(game, defender, defenderHand);
  assert.ok(game.applyAction({ type: "play-attack", playerId: attacker.id, cardId: card.instanceId, targetId: defender.id }));
  for (let guard = 0; game.pendingChoice && ["reaction", "defense"].includes(game.pendingChoice.kind) && guard < 5; guard += 1) {
    const pending = game.pendingChoice;
    const defense = defender.hand.find((entry) => pending.options.some((option) => option.id === entry.instanceId));
    assert.ok(game.resolveChoice({ optionId: pending.kind === "defense" && defense ? defense.instanceId : "pass" }));
  }
  assert.equal(lastAttack(game).damage, 0, "the Defense Blocked");
  return { attacker, defender };
}

test("wave 3: Wing It is offered right after its player's Defense Blocks, before the Reversal window, and looks at the top 5", () => {
  const game = newGame();
  const { defender } = blockAnAttack(game, WING_IT, JAB, [HIGH_GUARD, JAB]);
  const offer = game.pendingChoice;
  assert.equal(offer.kind, "combo-window");
  assert.equal(offer.playerId, defender.id);
  defender.deck.push(instance(game, CENTER_GUARD), instance(game, JAB), instance(game, CENTER_GUARD), instance(game, JAB), instance(game, BODY_KICK));
  const momentum = game.momentum(defender);
  assert.ok(game.resolveChoice({ optionId: offer.options[0].id }));
  assert.equal(game.momentum(defender), momentum - 100);
  const look = game.pendingChoice;
  assert.equal(look.kind, "sp-program");
  assert.deepEqual(look.options.map((option) => option.label), ["Basic Jab", "Basic Jab", "Done"], "only Hand Attacks may be taken");
  settle(game, { pick: [look.options[0].id, "Done"] });
  assert.equal(defender.hand.filter((card) => card.catalogId === JAB).length, 2, "the Jab kept, and one taken");
  assert.equal(game.events.filter((event) => event.type === "reversal-window").length, 1, "then the Reversal window opens as usual");
});

test("wave 3: You Missed, Congratulations answers only a Dodge's Block: draw 2, bottom 1, and that Dodge returns to hand", () => {
  const guarded = newGame();
  blockAnAttack(guarded, YOU_MISSED, JAB, [HIGH_GUARD]);
  assert.notEqual(guarded.pendingChoice?.kind, "combo-window", "a Guard's Block does not open it");
  const game = newGame();
  const { defender } = blockAnAttack(game, YOU_MISSED, JAB, [DODGE]);
  const dodge = defender.discard.find((card) => card.catalogId === DODGE);
  assert.ok(dodge, "the Dodge went to the discard pile");
  assert.equal(game.pendingChoice.kind, "combo-window");
  assert.ok(game.resolveChoice({ optionId: game.pendingChoice.options[0].id }));
  settle(game);
  assert.ok(defender.hand.includes(dodge), "that exact Dodge is back in hand");
  assert.equal(defender.hand.length, 2, "drew 2, bottomed 1, and the Dodge");
});

test("wave 3: Rope-a-Dope-a-Dojo makes the Reversal: it destroys the Defense that Blocked, and the Punch gets +4", () => {
  const game = newGame();
  const { attacker, defender } = blockAnAttack(game, ROPE_A_DOPE, JAB, [HIGH_GUARD, JAB]);
  const window = game.pendingChoice;
  assert.equal(window.kind, "reversal");
  const option = window.options.find((entry) => entry.id.startsWith("combo:"));
  assert.ok(option, "offered beside the plain Reversal");
  // The mat shows it beside the hand (the hand only offers its own cards): named, with the Combo's printed text.
  const [answer] = windowAnswers(game, window);
  assert.deepEqual({ id: answer.id, kicker: answer.kicker, label: answer.label }, { id: option.id, kicker: "Learned Combo", label: option.label });
  assert.match(answer.label, /^Reversal with Rope-a-Dope-a-Dojo · 100 Momentum$/);
  assert.equal(answer.title, data.byId.get(ROPE_A_DOPE).rulesText);
  const guard = defender.discard.find((card) => card.catalogId === HIGH_GUARD);
  const momentum = game.momentum(defender);
  assert.ok(game.resolveChoice({ optionId: option.id }));
  settle(game);
  assert.ok(defender.destroyed.includes(guard), "the enabling Defense is destroyed from the discard");
  const event = lastAttack(game);
  assert.equal(event.reversal, true);
  assert.equal(event.attacker, defender.id);
  assert.equal(event.defender, attacker.id);
  assert.equal(part(event, "Effect"), 4);
  assert.ok(defender.reversalUsedThisRound, "the normal Reversal is spent");
  assert.equal(game.momentum(defender), momentum - 100, "a Combo's own Attack earns no Momentum");
});

test("wave 3: Shin Happens is offered only after a Low Block: a Low Reversal at +2 that applies Wet Floor on a Hit", () => {
  const high = newGame();
  blockAnAttack(high, SHIN_HAPPENS, JAB, [HIGH_GUARD, SHIN_KICK]);
  assert.ok(!high.pendingChoice?.options.some((option) => option.id.startsWith("combo:")), "a High Block does not open it");
  const game = newGame();
  const { attacker } = blockAnAttack(game, SHIN_HAPPENS, SHIN_KICK, [LOW_GUARD, SHIN_KICK]);
  assert.ok(game.resolveChoice({ optionId: game.pendingChoice.options.find((entry) => entry.id.startsWith("combo:")).id }));
  settle(game);
  const event = lastAttack(game);
  assert.equal(event.reversal, true);
  assert.equal(event.zone, "Low");
  assert.equal(part(event, "Effect"), 2);
  assert.ok(event.damage > 0);
  assert.equal(game.statusStacks(attacker, "Wet Floor"), 1);
});

function toAscend(game) {
  const me = toYell(game);
  assert.ok(game.applyAction({ type: "pass", playerId: me.id }));
  assert.equal(game.phase, "Ascend");
  me.focus = 10;
  return me;
}

test("wave 3: Paperwork and Pain, in the Ascend: a Kata bought this Ascend comes back from the discard, with 2 Barrier", () => {
  const game = newGame();
  const me = toAscend(game);
  game.slotLearnedCombo(me.id, data.byId.get(PAPERWORK));
  me.discard = [instance(game, KATA)];
  assert.equal(comboAction(game, me.id), undefined, "a Kata in the discard that was not bought this Ascend does not count");
  const kata = instance(game, KATA);
  game.market[0] = kata;
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: kata.instanceId }));
  use(game, me);
  settle(game);
  assert.ok(me.hand.includes(kata));
  assert.equal(game.statusStacks(me, "Barrier"), 2);
});

test("wave 3: The Full Tax Audit, in the Ascend: the next purchase costs 3 less (minimum 1), and may go on top of the deck", () => {
  const game = newGame();
  const me = toAscend(game);
  game.slotLearnedCombo(me.id, data.byId.get(TAX_AUDIT));
  const kata = instance(game, KATA);
  game.market[0] = kata;
  const price = game.purchasePlan(me, kata).price;
  use(game, me);
  assert.equal(game.purchasePlan(me, kata).price, Math.max(1, price - 3));
  const focus = me.focus;
  assert.ok(game.applyAction({ type: "purchase", playerId: me.id, cardId: kata.instanceId }));
  assert.equal(me.focus, focus - Math.max(1, price - 3));
  settle(game, { pick: `Put ${kata.name} on top of your deck` });
  assert.equal(me.deck.at(-1), kata, "on top of the deck instead of the discard");
});

// ---------- Combos programmed this wave from their printed text (redesign/combat-v3/combo-overrides.mjs) ----------

test("wave 3: Breathe In, Violence Out bottoms a played Kata, returns a discarded Attack, and the next Attack gains Flow, with its Focus and Momentum as normal (CARDS-R3)", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-008"));
  const jab = instance(game, JAB);
  me.discard = [jab];
  handOf(game, me, []);
  assert.equal(comboAction(game, me.id), undefined, "no Kata in the play area");
  const kata = instance(game, KATA);
  me.played.push(kata);
  use(game, me);
  settle(game);
  assert.equal(me.deck[0], kata);
  assert.deepEqual(me.hand, [jab]);
  const focus = me.focus; const hand = me.hand.length;
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId, targetId: them.id }));
  settle(game);
  assert.ok(lastAttack(game).damage > 0);
  assert.equal(me.hand.length, hand, "the Jab left; its Flow drew 1");
  assert.equal(me.focus, focus + Number(jab.focusValue ?? 0), "its printed Focus: the card prints no \"no Focus\"");
  assert.equal(game.sp().comboAttacks?.[jab.instanceId], undefined, "not the Combo's Attack, so its Momentum is not withheld either");
});

test("wave 3: Hands, Feet, Repeat needs a Hand Attack and a different Kick in the discard, and returns both", () => {
  const game = newGame();
  const me = toYell(game);
  game.slotLearnedCombo(me.id, data.byId.get("DDB-CMB-CORE-018"));
  me.discard = [instance(game, JAB), instance(game, JAB)];
  handOf(game, me, []);
  assert.equal(comboAction(game, me.id), undefined, "two Hand Attacks are not a Hand Attack and a Kick");
  const kick = instance(game, BODY_KICK);
  me.discard.push(kick);
  use(game, me);
  settle(game);
  assert.equal(me.hand.length, 2);
  assert.ok(me.hand.includes(kick));
  assert.ok(me.hand.some((card) => card.catalogId === JAB));
  assert.ok(game.sp().riders.some((rider) => rider.player === me.id && rider.flow && rider.comboRoot), "the next Attack this Yell gains Flow");
});

test("wave 3: Shell Company reserves up to 2 Defenses from the discard after a Block; after its next Hide draw, keep 1 and discard the other", () => {
  const game = newGame();
  const { defender } = blockAnAttack(game, "DDB-CMB-CORE-041", JAB, [HIGH_GUARD]);
  const shelved = [instance(game, DEFENSE), instance(game, CENTER_GUARD)];
  defender.discard.push(...shelved);
  assert.equal(game.pendingChoice.kind, "combo-window");
  assert.ok(game.resolveChoice({ optionId: game.pendingChoice.options[0].id }));
  settle(game, { pick: [...shelved.map((card) => card.instanceId), "Done"] });
  assert.ok(shelved.every((card) => !defender.discard.includes(card) && !defender.hand.includes(card)), "set aside");
  game.hide(defender);
  const keep = game.pendingChoice;
  assert.equal(keep.kind, "sp-program");
  assert.deepEqual(keep.options.map((option) => option.label), shelved.map((card) => `Keep ${card.name}`));
  assert.ok(game.resolveChoice({ optionId: keep.options[1].id }));
  assert.ok(defender.hand.includes(shelved[1]), "the kept one is in hand");
  assert.ok(defender.discard.includes(shelved[0]), "the other is discarded");
});

test("Bad Habit copies never move an older move's index: Locations on, 60 seeded matches, every Yell with 2+ copies", () => {
  let checked = 0, withLocation = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const game = new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed + 3) % fighters.length]], table: { locations: true, tempo: true } });
    let pick = seed;
    for (let step = 0; step < 400 && game.winner === null; step += 1) {
      if (game.pendingChoice) { game.resolveChoice(game.defaultChoice()); continue; }
      const legal = game.getLegalActions();
      if (!legal.length) break;
      const habits = legal.filter((action) => action.type === "bad-habit-focus");
      if (habits.length >= 2) {
        // The list a build before every copy was offered made: the first copy in place, nothing after the rest.
        const older = legal.filter((action) => action.type !== "bad-habit-focus" || action === habits[0]);
        assert.deepEqual(legal.slice(0, older.length), older, `seed ${seed}: every older move keeps its index`);
        assert.deepEqual(legal.slice(older.length), habits.slice(1), `seed ${seed}: only the extra copies follow`);
        checked += 1;
        if (older.some((action) => action.type === "use-location")) withLocation += 1;
      }
      pick = (pick * 1103515245 + 12345) >>> 0;
      assert.ok(game.applyAction(legal[pick % legal.length]), `seed ${seed}: a legal move applies`);
    }
  }
  assert.ok(checked >= 20, `enough Yells with 2+ copies (${checked})`);
  assert.ok(withLocation >= 1, `a Location action among them (${withLocation}), the path that broke`);
});
