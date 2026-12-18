// Second Printing Locations, round 2: the scene hears each strike (engine/game.mjs, "Locations at strike
// time"). Every test plays real Location cards from content/editions/second-printing/ through the engine, seeded:
//   attack (declaration, before Reactions), defense (a Defense card played), strikeResult, block (no actual HP loss),
//   afterAttack and consumableResolve; marks on an Attack (markEventAttack / eventAttackMarked); a Location's
//   first-strike Power, Flow and Guard; "each player's first X here each turn" (firstOpportunity); scene values (a
//   marked zone, zone markers, a sequence of zones); new payments ("exhaust a Gear", "take Wet Floor", "reveal a Kata");
//   On Reveal choices answered before initiative; and the wash-off ruling (only statuses the fighter has).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });
import { inspectProgram } from "../../engine/effects/effect-program.mjs";
import { plainProgram } from "../../engine/effects/effect-compositions.mjs";
import { fightLog } from "../../app/mat/fight-log.ts";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");

const JAB = "DDB-STA-CORE-003", BODY_KICK = "DDB-STA-CORE-002", SHIN_KICK = "DDB-STA-CORE-004", BREATHING_DRILL = "DDB-STA-CORE-005";
const HIGH_GUARD = "DDB-STA-CORE-009", LOW_GUARD = "DDB-STA-CORE-010";
const SPARE_WRAP = "DDB-CON-CORE-050", TEMPO_METER = "DDB-GEA-CORE-005", BIKE_HELMET = "DDB-DEQ-CORE-005";
const SERVER_ROOM = "DDB-LOC-PPR-001", BREAK_ROOM_SINK = "DDB-LOC-PPR-002", PNEUMATIC = "DDB-LOC-CORE-007", HYDROTHERAPY = "DDB-LOC-CORE-031";
const BIRTHDAY = "DDB-LOC-CORE-023", SANDBOX = "DDB-LOC-CORE-005", STAIRWELL = "DDB-LOC-CORE-009", ELEVATOR = "DDB-LOC-CORE-015";
const BELT_ANNEX = "DDB-LOC-CORE-006", BAMBOO = "DDB-LOC-CORE-029", ERGONOMICS = "DDB-LOC-CORE-019", FREEZER = "DDB-LOC-CORE-008";
const FIRE_EXIT = "DDB-LOC-CORE-018", FIRE_DRILL = "DDB-LOC-CORE-012", ROOFTOP = "DDB-LOC-CORE-038", SKYBRIDGE = "DDB-LOC-CORE-045";
const NEXT = "DDB-LOC-CORE-053"; // a quiet Location waiting under the one a test is about

/** A seeded table with no scene in play until a test stages one; both fighters with empty hands and no DEF. */
function newGame(seed = 7) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]] });
  for (const player of game.players) { player.deck.push(...player.hand.splice(0)); player.def = 0; player.hp = 99; player.maxHp = 99; }
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  return game;
}
function toYell(game) {
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.pendingChoice) settle(game);
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, "Yell");
  return game.players[game.activePlayer];
}
/** Make this Location current; `next` waits under it. */
function stageScene(game, catalogId, next = [NEXT]) {
  for (const id of [...next].reverse()) game.locationDeck.push(game.cardInstance(data.byId.get(id)));
  game.locationDeck.push(game.cardInstance(data.byId.get(catalogId)));
  assert.ok(game.revealLocation());
  assert.equal(game.currentLocation.catalogId, catalogId);
  return game.currentLocation;
}
const give = (game, seat, catalogId) => { const card = game.cardInstance(data.byId.get(catalogId)); game.players[seat].hand.push(card); return card; };
const equip = (game, seat, catalogId) => { const card = game.cardInstance(data.byId.get(catalogId)); game.players[seat].equipment.push(card); game.players[seat].played.push(card); return card; };
/** Answer every pending choice: the defender plays `defense` (else takes the hit) and declines Reversals; programs take `pick` or their first option. */
function settle(game, { defense = null, pick = null } = {}) {
  const asked = [];
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    asked.push(pending);
    const id = ["defense", "reaction"].includes(pending.kind) ? (defense && pending.options.some((option) => option.id === defense) ? defense : "pass")
      : pending.kind === "reversal" ? "pass"
      : pick !== null && pending.options.some((option) => option.id === pick) ? pick : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
  return asked;
}
/** Play an Attack card from hand and finish its strike. */
function attack(game, seat, catalogId, options = {}) {
  const card = give(game, seat, catalogId);
  assert.ok(game.applyAction({ type: "play-attack", playerId: seat, cardId: card.instanceId }), `attack with ${card.name}`);
  return settle(game, options);
}
const lastAttack = (game) => game.events.findLast((event) => event.type === "attack");
const part = (event, label) => event.breakdown.attackParts.find((entry) => entry.label === label)?.value ?? 0;
const sceneIs = (game, catalogId) => game.currentLocation?.catalogId === catalogId;
/** The next turn of the same player, still in their Yell (turn-scoped opportunities open again). */
const nextOwnTurn = (game, player) => { game.turns += 2; game.startTurn(player); game.phase = "Yell"; };

test("Locations round 2: every Location this round unlocks runs, and the events it hears are reported", () => {
  for (const id of [SERVER_ROOM, PNEUMATIC, HYDROTHERAPY, BIRTHDAY, STAIRWELL, ELEVATOR, BELT_ANNEX, BAMBOO, ERGONOMICS, FREEZER, FIRE_EXIT, FIRE_DRILL, ROOFTOP])
    assert.deepEqual(inspectProgram(pack.programs[id]), [], id);
  assert.ok(data.cards.some((card) => card.catalogId === STAIRWELL), "a Location that runs is dealt to the Location deck");
});

test("firstOpportunity: the event and its filter spend the opportunity; the other printed requirements are checked after", () => {
  // Pneumatic Records Transfer Room: "first Attack here after actually drawing a card earlier during their current Yell".
  const [, bonus] = plainProgram(pack.programs[PNEUMATIC]);
  assert.equal(bonus.action, "conditional");
  assert.deepEqual(bonus.limit, { scope: "turn", count: 1, sharedBy: "player+catalogId" });
  assert.deepEqual(bonus.conditions.map((condition) => condition.kind), ["locationEvent", "actorIsPlayer", "ownTurn", "phase", "actualDrawEarlierThisYell"]);
  // Server Room: "your first Attack here each own turn removes 1 Barrier from its target if present" (filter {}).
  const [, strip] = plainProgram(pack.programs[SERVER_ROOM]);
  assert.deepEqual(strip.conditions.map((condition) => condition.kind), ["locationEvent", "actorIsPlayer"]);
  assert.deepEqual(strip.then[0].conditions.map((condition) => condition.kind), ["ownTurn", "targetHasStatus"]);
  // A filter that names a requirement the operation does not print is not guessed: the card keeps blocking.
  const printed = structuredClone(pack.programs[PNEUMATIC]);
  printed[1].options.firstOpportunity.filter.mystery = true;
  assert.ok(inspectProgram(printed).includes("resolver location.v3.markEventAttack"));
});

test("Server Room: each player may exhaust a Gear on reveal for 1 Barrier; the first Attack each own turn strips 1 Barrier before Reactions", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  const gears = [me, them].map((player) => [player, equip(game, player.id, TEMPO_METER)]);
  stageScene(game, SERVER_ROOM);
  const asked = settle(game); // each player in turn: "Exhaust 1 Gear: …" or "Not now"
  assert.equal(asked.length, 2);
  assert.match(asked[0].prompt, /^Server Room: /);
  assert.deepEqual(asked[0].options.map((option) => option.label), ["Exhaust 1 Gear: gain 1 Barrier", "Not now"]);
  assert.deepEqual([me, them].map((player) => game.statusStacks(player, "Barrier")), [1, 1]);
  assert.ok(gears.every(([player, gear]) => game.equipmentIsExhausted(player, gear)), "each Gear paid for it");
  // The first Attack this turn: the target's Barrier is gone as the Attack is declared (the Reaction window is open).
  const jab = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: jab.instanceId }));
  assert.ok(["reaction", "defense"].includes(game.pendingChoice.kind));
  assert.equal(game.statusStacks(them, "Barrier"), 0, "removed before Reactions");
  settle(game);
  // The second Attack this turn: the opportunity is spent.
  game.giveStatus(them, "Barrier", 1);
  const second = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: second.instanceId }));
  assert.equal(game.statusStacks(them, "Barrier"), 1, "only the first Attack each turn");
  settle(game);
});

test("Pneumatic Records Transfer Room: +1 on the first Attack after a real draw this Yell; the second boosted Attack ends the scene", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, PNEUMATIC); // empty hands: nobody can bottom-deck, so nobody is asked
  assert.equal(game.pendingChoice, null);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 0, "no draw yet this Yell: no bonus, and the opportunity is not spent");
  game.draw(me, 1);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 1, "first Attack after a draw");
  game.draw(me, 1);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 0, "once a turn");
  assert.ok(sceneIs(game, PNEUMATIC));
  nextOwnTurn(game, me);
  game.draw(me, 1);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 1);
  assert.ok(sceneIs(game, NEXT), "the second Attack receiving the bonus changed the scene once it resolved");
});

test("Janitorial Hydrotherapy Room: take Wet Floor on reveal to draw 1; the first Attack each turn at a Wet Floor target gains Flow", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  for (const player of game.players) player.deck.push(game.cardInstance(data.byId.get(JAB)));
  stageScene(game, HYDROTHERAPY);
  settle(game); // both players pay: Wet Floor, then a draw
  assert.deepEqual([me, them].map((player) => [game.statusStacks(player, "Wet Floor"), player.hand.length]), [[1, 1], [1, 1]]);
  me.hand = [];
  const before = me.deck.length;
  attack(game, me.id, BODY_KICK);
  assert.equal(me.hand.length, 1, "Flow drew a card after the Attack");
  assert.equal(me.deck.length, before - 1);
  assert.equal(game.scene().counts.hydrotherapyRoutes, 1);
  nextOwnTurn(game, me);
  attack(game, me.id, BODY_KICK);
  assert.ok(sceneIs(game, NEXT), "the second Attack granted Flow here changed the scene");
});

test("Staff Birthday Party Room: +2 only after a Kata and a Consumable this turn; the third Consumable use here ends the scene", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, BIRTHDAY);
  const play = (catalogId) => { const card = give(game, me.id, catalogId); assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: card.instanceId }), `play ${card.name}`); settle(game); };
  play(BREATHING_DRILL);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 0, "a Kata but no Consumable yet: the first Attack this Yell spends the opportunity");
  nextOwnTurn(game, me);
  play(BREATHING_DRILL); play(SPARE_WRAP);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 2);
  assert.equal(game.scene().counts.birthdaySnacks, 1);
  play(SPARE_WRAP);
  assert.ok(sceneIs(game, BIRTHDAY));
  play(SPARE_WRAP);
  assert.ok(sceneIs(game, NEXT), "the third Consumable use here");
});

test("Indoor Sandbox Wellness Room runs now that Learned Combos give the next Attack Flow before it is played", () => {
  // It waited (decision 237) while nothing that runs gave an Attack Flow at play; Learned Combos that run do ("your next
  // Attack this Yell gains Flow"), so it is dealt (tests/engine/locations-unlocks.test.mjs plays it).
  assert.deepEqual(inspectProgram(pack.programs[SANDBOX]), []);
  assert.ok(data.cards.some((card) => card.catalogId === SANDBOX));
});

test("Concrete Stairwell: the third Attack card against one fighter this Yell gets +2 after High, Mid, Low; its Hit ends the scene", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, STAIRWELL);
  attack(game, me.id, JAB); attack(game, me.id, BODY_KICK);
  assert.equal(part(lastAttack(game), "Location"), 0);
  const lowGuard = give(game, game.opponentOf(me).id, LOW_GUARD);
  game.opponentOf(me).def = 20;
  attack(game, me.id, SHIN_KICK, { defense: lowGuard.instanceId });
  assert.equal(part(lastAttack(game), "Location"), 2, "High, Mid, then Low");
  assert.equal(lastAttack(game).damage, 0);
  assert.ok(sceneIs(game, STAIRWELL), "Blocked: no Scene Change");
  attack(game, me.id, SHIN_KICK);
  assert.equal(part(lastAttack(game), "Location"), 0, "a fourth Attack card is past the first three: no bonus");
  nextOwnTurn(game, me);
  game.opponentOf(me).def = 0;
  attack(game, me.id, JAB); attack(game, me.id, SHIN_KICK); attack(game, me.id, BODY_KICK);
  assert.equal(part(lastAttack(game), "Location"), 0, "the wrong order earns nothing");
  nextOwnTurn(game, me);
  attack(game, me.id, JAB); attack(game, me.id, BODY_KICK); attack(game, me.id, SHIN_KICK);
  assert.equal(part(lastAttack(game), "Location"), 2);
  assert.ok(lastAttack(game).damage > 0);
  assert.ok(sceneIs(game, NEXT), "the boosted Low first strike Hit");
});

test("Elevator of Poor Decisions: +1 in the marked zone; the mark moves High → Mid → Low after each Attack; the sixth ends the scene", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, ELEVATOR);
  assert.equal(game.scene().state.elevatorZone, "Mid", "On Reveal: Mark Mid");
  attack(game, me.id, BODY_KICK);
  assert.equal(part(lastAttack(game), "Location"), 1);
  assert.equal(game.scene().state.elevatorZone, "Low");
  assert.equal(fightLog(game, me.id).find((line) => line.includes("the mark")), "Elevator of Poor Decisions: the mark is on Low.", "the log names the Location and its marked zone");
  attack(game, me.id, BODY_KICK);
  assert.equal(part(lastAttack(game), "Location"), 0);
  assert.equal(game.scene().state.elevatorZone, "High");
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 1, "no once-a-turn limit");
  attack(game, me.id, JAB); attack(game, me.id, JAB);
  assert.ok(sceneIs(game, ELEVATOR));
  attack(game, me.id, JAB);
  assert.ok(sceneIs(game, NEXT), "after the sixth Attack card");
});

test("Belt Testing Annex: each zone's marker gives +1 once; the Attack that takes the last one changes the scene when it finishes", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, BELT_ANNEX);
  assert.deepEqual(game.scene().state.stations, ["High", "Mid", "Low"]);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 1);
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 0, "the High marker is gone");
  assert.ok(fightLog(game, me.id).includes("Belt Testing Annex, Room 4: markers still here: Mid, Low."));
  attack(game, me.id, BODY_KICK);
  const kick = give(game, me.id, SHIN_KICK);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: kick.instanceId }));
  assert.deepEqual(game.scene().state.stations, [], "claimed as declared");
  assert.ok(sceneIs(game, BELT_ANNEX), "the scene waits for that Attack to finish");
  settle(game);
  assert.equal(part(lastAttack(game), "Location"), 1);
  assert.ok(sceneIs(game, NEXT));
});

test("Bamboo-Partition Design Studio: after a different Attack card was Blocked by that fighter this Yell, +1 against an unarmored zone", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  equip(game, them.id, BIKE_HELMET); // High Armor
  stageScene(game, BAMBOO);
  them.def = 20;
  attack(game, me.id, JAB);
  assert.equal(lastAttack(game).damage, 0, "Blocked: no actual HP loss");
  them.def = 0;
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 0, "High is armored: the first Attack this Yell against an unarmored zone is still to come");
  attack(game, me.id, SHIN_KICK);
  assert.equal(part(lastAttack(game), "Location"), 1);
  assert.equal(game.scene().counts.partitionBreakthroughs, 1, "the boosted first strike Hit");
});

test("Ergonomics Test Lab: the first Defense each round gets +2 Guard when no Armor covers the zone; the third Block ends the scene", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  stageScene(game, ERGONOMICS);
  const guard = () => give(game, them.id, HIGH_GUARD).instanceId;
  attack(game, me.id, JAB, { defense: guard() });
  const first = lastAttack(game).block;
  attack(game, me.id, JAB, { defense: guard() });
  assert.equal(first - lastAttack(game).block, 2, "+2 Guard on the first Defense this round only");
  assert.equal(game.scene().counts.ergonomicBlocks ?? 0, 0, "neither strike dealt zero HP loss");
  them.def = 20;
  attack(game, me.id, JAB); attack(game, me.id, JAB);
  assert.ok(sceneIs(game, ERGONOMICS));
  attack(game, me.id, JAB);
  assert.ok(sceneIs(game, NEXT), "the third strike Blocked here");
});

test("Freezer-Storage Annex: +2 Guard if at most 2 cards remain in hand; two strikes Blocked without a Defense card end the scene", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  stageScene(game, FREEZER);
  for (let index = 0; index < 3; index += 1) give(game, them.id, JAB);
  attack(game, me.id, JAB, { defense: give(game, them.id, HIGH_GUARD).instanceId });
  const crowded = lastAttack(game).block;
  them.hand = [];
  game.round += 1; // a new round: a new first Defense
  attack(game, me.id, JAB, { defense: give(game, them.id, HIGH_GUARD).instanceId });
  assert.equal(lastAttack(game).block - crowded, 2, "three cards left: no bonus; none left: +2");
  them.def = 20;
  attack(game, me.id, JAB, { defense: give(game, them.id, HIGH_GUARD).instanceId });
  assert.ok(sceneIs(game, FREEZER), "a Block made with a Defense card does not count");
  attack(game, me.id, JAB); attack(game, me.id, JAB);
  assert.ok(sceneIs(game, NEXT));
});

test("Fire Exit Between Two Training Rooms: after a played Defense Blocks, its player may bottom-deck 1 to draw 2 before the Reversal window", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  for (let index = 0; index < 4; index += 1) them.deck.push(game.cardInstance(data.byId.get(JAB)));
  stageScene(game, FIRE_EXIT);
  them.def = 20;
  const spare = give(game, them.id, JAB);
  const guard = give(game, them.id, HIGH_GUARD);
  const card = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: card.instanceId }));
  const asked = settle(game, { defense: guard.instanceId, pick: spare.instanceId });
  const kinds = asked.map((pending) => pending.kind);
  const exit = asked.findIndex((pending) => pending.kind === "sp-program" && /^Fire Exit/.test(pending.prompt));
  assert.ok(exit > 0, kinds.join(", "));
  assert.ok(kinds.indexOf("reversal") > exit, `the Reversal window comes after: ${kinds.join(", ")}`);
  assert.ok(them.deck[0] === spare, "the card went to the bottom of the deck");
  assert.equal(them.hand.length, 2, "and two were drawn");
  // Once per round.
  const second = give(game, me.id, JAB);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: second.instanceId }));
  assert.ok(!settle(game, { defense: give(game, them.id, HIGH_GUARD).instanceId }).some((pending) => /^Fire Exit/.test(pending.prompt ?? "")));
});

test("Department Lobby During a Fire Drill: Flow after a Consumable this turn; a player's third Attack card in one Yell ends the scene", () => {
  const game = newGame();
  const me = toYell(game);
  for (let index = 0; index < 3; index += 1) me.deck.push(game.cardInstance(data.byId.get(JAB)));
  stageScene(game, FIRE_DRILL);
  attack(game, me.id, JAB);
  assert.equal(me.hand.length, 0, "no Consumable yet: no Flow, and the first Attack this Yell spent the opportunity");
  nextOwnTurn(game, me);
  const wrap = give(game, me.id, SPARE_WRAP);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: wrap.instanceId }));
  settle(game);
  attack(game, me.id, JAB);
  assert.equal(me.hand.length, 1, "Flow drew a card");
  me.hand = [];
  attack(game, me.id, JAB);
  assert.ok(sceneIs(game, FIRE_DRILL), "two Attack cards this Yell");
  attack(game, me.id, JAB);
  assert.ok(sceneIs(game, NEXT), "the third in one Yell");
});

test("On Reveal choices are answered before initiative: Permit Office Rooftop Garden's revealed Kata gives +1 Speed for the turn order", () => {
  const game = newGame();
  for (const player of game.players) player.speed = 3;
  const order = [0, 1].sort((left, right) => game.seatTiebreak(game.players[left]) - game.seatTiebreak(game.players[right]));
  const later = game.players[order[1]];
  give(game, later.id, BREATHING_DRILL);
  game.locationDeck = [game.cardInstance(data.byId.get(NEXT)), game.cardInstance(data.byId.get(ROOFTOP))];
  const honors = game.events.filter((event) => event.type === "honor").length;
  game.phase = "Honor";
  assert.ok(game.advanceAutomaticEvents());
  assert.ok(sceneIs(game, ROOFTOP));
  assert.equal(game.phase, "Honor", "Honor waits for the On Reveal choice");
  assert.equal(game.events.filter((event) => event.type === "honor").length, honors, "initiative is not decided yet");
  assert.equal(game.pendingChoice.playerId, later.id, "only the player with a Kata can pay, so only they are asked");
  assert.match(game.pendingChoice.prompt, /^Permit Office Rooftop Garden: /);
  assert.ok(game.resolveChoice({ optionId: "option:0" }));
  assert.ok(game.events.some((event) => event.type === "cards-revealed" && event.player === later.id));
  assert.equal(game.currentSpeed(later), 4);
  game.advanceAutomaticEvents();
  assert.equal(game.phase, "Initiate");
  assert.ok(sceneIs(game, ROOFTOP), "the scene was revealed once");
  assert.equal(game.turnOrder[0], later.id, "the revealed Kata's Speed decided initiative");
  assert.ok(later.hand.some((card) => card.catalogId === BREATHING_DRILL), "the Kata stays in hand");
});

test("Wash-off ruling: Break Room Sink offers only the statuses the fighter has", () => {
  const game = newGame();
  const me = toYell(game);
  stageScene(game, BREAK_ROOM_SINK);
  const wash = () => { give(game, me.id, JAB); const action = game.getLegalActions(me.id).find((legal) => legal.type === "use-location"); assert.ok(action); assert.ok(game.applyAction(action)); };
  // Only Ink Blot: no question about Wet Floor; it is washed off and a card is drawn.
  me.deck.push(game.cardInstance(data.byId.get(JAB)));
  game.giveStatus(me, "Ink Blot", 2);
  wash();
  const asked = settle(game);
  assert.ok(!asked.some((pending) => pending.options.some((option) => /Wet Floor/.test(option.label))), "Wet Floor is never offered");
  assert.equal(game.statusStacks(me, "Ink Blot"), 0);
  assert.equal(me.hand.length, 1, "discarded 1, drew 1");
  // Both held: both offered.
  nextOwnTurn(game, me);
  me.hand = [];
  game.giveStatus(me, "Ink Blot", 1); game.giveStatus(me, "Wet Floor", 1);
  wash();
  const both = settle(game, { pick: "option:1" });
  assert.deepEqual(both.at(-1).options.map((option) => option.label), ["Remove Wet Floor", "Remove Ink Blot"]);
  assert.equal(game.statusStacks(me, "Ink Blot"), 0);
  assert.equal(game.statusStacks(me, "Wet Floor"), 1);
});

test("Wash-off ruling holds for every printed wash-off choice: Stand-Up Reassessment offers only the status its defender has", () => {
  const STAND_UP = "DDB-DEF-CORE-047"; // "On Block: choose one: remove 2 Ink Blot from yourself; or remove 2 Scorch from yourself."
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  them.def = 20;
  game.giveStatus(them, "Scorch", 2);
  const asked = attack(game, me.id, SHIN_KICK, { defense: give(game, them.id, STAND_UP).instanceId });
  assert.equal(lastAttack(game).damage, 0, "Blocked");
  assert.ok(!asked.some((pending) => (pending.options ?? []).some((option) => /Ink Blot/.test(option.label))), "Ink Blot is never offered");
  assert.equal(game.statusStacks(them, "Scorch"), 0, "the only wash-off on offer was taken");
});

test("Executive Skybridge Queue: +1 for the slower attacker's first Attack each turn, +1 Guard for the faster defender's first Defense each round", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  stageScene(game, SKYBRIDGE);
  me.speed = 1; them.speed = 3;
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 1, "slower than its target");
  attack(game, me.id, JAB);
  assert.equal(part(lastAttack(game), "Location"), 0, "the first Attack each own turn only");
  // (Tempo spent, so a faster defender's Tempo Guard does not blur the comparison.)
  const guarded = () => { them.tempo = false; attack(game, me.id, JAB, { defense: give(game, them.id, HIGH_GUARD).instanceId }); return lastAttack(game).block; };
  game.round += 1;
  const faster = guarded();
  const later = guarded();
  assert.equal(faster - later, 1, "the faster defender's first Defense this round gets +1 Guard");
  assert.ok(sceneIs(game, SKYBRIDGE), "no combat was declared at tied Speed");
});

test("attackResolved waits for the Reversal (decision 237): Executive Skybridge Queue changes the scene only once a tied-Speed combat is fully over", () => {
  const tiedCombat = (reverse) => {
    const game = newGame();
    const me = toYell(game); const them = game.opponentOf(me);
    stageScene(game, SKYBRIDGE);
    me.speed = 2; them.speed = 2; them.def = 20;
    const guard = give(game, them.id, HIGH_GUARD);
    const counter = give(game, them.id, JAB);
    const card = give(game, me.id, JAB);
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: card.instanceId }));
    const during = [];
    for (let guardCount = 0; game.pendingChoice && guardCount < 30; guardCount += 1) {
      const pending = game.pendingChoice;
      if (pending.kind === "reversal") during.push(sceneIs(game, SKYBRIDGE));
      const id = pending.kind === "defense" ? (pending.options.some((option) => option.id === guard.instanceId) ? guard.instanceId : "pass")
        : pending.kind === "reversal" ? (reverse ? counter.instanceId : "pass") : pending.kind === "reaction" ? "pass" : pending.options[0].id;
      assert.ok(game.resolveChoice({ optionId: id }), `${pending.kind} → ${id}`);
    }
    return { during, after: sceneIs(game, NEXT), reversed: game.events.some((event) => event.type === "attack" && event.reversal) };
  };
  assert.deepEqual(tiedCombat(false), { during: [true], after: true, reversed: false }, "the window declined: the combat is over");
  assert.deepEqual(tiedCombat(true), { during: [true], after: true, reversed: true }, "the Reversal resolved first");
});

test("seeded matches with every Location that runs finish legally, and the strike-time scene events happen", async () => {
  const { difficultyPolicy } = await import("../../engine/bots/difficulty.mjs");
  const seen = new Set();
  for (const seed of [3, 4, 6, 8, 10, 12]) {
    const game = new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed + 7) % fighters.length]] });
    game.run({ policy: difficultyPolicy(seed % 2 ? "master" : "certified") });
    assert.notEqual(game.winner, null, `seed ${seed} finishes`);
    assert.deepEqual(game.checkInvariants(), []);
    for (const event of game.events) { seen.add(event.type); if (event.type === "scene-change") seen.add(`scene ${event.location}`); }
  }
  for (const type of ["scene-change", "scene-count"]) assert.ok(seen.has(type), type);
  assert.ok([...seen].filter((type) => type.startsWith("scene DDB-LOC")).length >= 8, "many different scenes came up");
});
