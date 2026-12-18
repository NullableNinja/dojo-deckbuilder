// Second Printing cards, card unlocks wave 6: One-Two-Oh-No (a bounded repeat: two strikes of one Attack-card play),
// and the last Locations (One-Two-Oh-No: the lead's delegated ruling for card round 5). Every test plays the real cards through the engine, seeded.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, programReasons, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });
import { inspectCardProgram } from "../../engine/effects/effect-program.mjs";
import { fightLog } from "../../app/mat/fight-log.ts";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");
const packCard = (catalogId) => pack.cards.find((card) => card.catalogId === catalogId);

const ONE_TWO = "DDB-CMB-CORE-030", BLITZED = "DDB-CMB-CORE-004";
const TOASTER_UPPERCUT = "DDB-ATK-PPR-001", NOTARIZED_PALM = "DDB-ATK-CORE-010", LETTER_OPENER = "DDB-ATK-CORE-034", MID_KNEE = "DDB-ATK-CORE-011";
const HIGH_DEFENSE = "DDB-DEF-CORE-001";

function newGame({ seed = 7, locations = false } = {}) {
  const game = new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]], table: { locations } });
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
const instance = (game, id) => game.cardInstance(game.data.byId.get(id));
const handOf = (game, player, ids) => { player.hand = ids.map((id) => instance(game, id)); return player.hand; };
/** Answer every pending choice: the option labelled (or with the id) in `pick` when offered, else pass a window, else the first. */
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
const attacks = (game) => game.events.filter((event) => event.type === "attack");
const part = (event, label) => event.breakdown.attackParts.find((entry) => entry.label === label)?.value ?? 0;
const use = (game, me) => { const action = comboAction(game, me.id); assert.ok(action, "the Combo is offered"); assert.ok(game.applyAction(action)); };

// ---------- One-Two-Oh-No ----------

test("wave 6: One-Two-Oh-No runs; Blitzed Expectations stays blocked (no Attack prints more than one strike)", () => {
  assert.deepEqual(inspectCardProgram(packCard(ONE_TWO), pack.programs[ONE_TWO]), []);
  const coverage = read("coverage.json").cards;
  assert.equal(coverage.find((card) => card.catalogId === ONE_TWO).status, "runs");
  assert.equal(coverage.find((card) => card.catalogId === BLITZED).status, "blocked");
});

test("wave 6: One-Two-Oh-No plays a single-strike Punch as two strikes at the same fighter and zone; only the second gets +2", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(ONE_TWO));
  const [uppercut] = handOf(game, me, [TOASTER_UPPERCUT, MID_KNEE]);
  them.hand = [];
  const before = attacks(game).length;
  const plays = me.plays, xp = me.xp;
  use(game, me);
  settle(game);
  const strikes = attacks(game).slice(before);
  assert.equal(strikes.length, 2, "two strikes");
  assert.ok(strikes.every((strike) => strike.card === TOASTER_UPPERCUT && strike.defender === them.id && strike.zone === strikes[0].zone));
  assert.equal(part(strikes[0], "Combo") + part(strikes[0], "Effect"), 0, "the first strike gets no bonus");
  assert.equal(part(strikes[1], "Combo") + part(strikes[1], "Effect"), 2, "the second strike gets +2");
  assert.equal(me.plays, plays + 1, "one Attack-card play");
  assert.equal(me.xp - xp, game.definition.progression.xpPerLegalAttack, "the repeated strike earns no attacker XP");
  assert.ok(me.played.includes(uppercut) && !me.hand.includes(uppercut));
  assert.ok(game.events.some((event) => event.type === "repeat-strike" && event.strike === 2));
  assert.ok(fightLog(game, me.id).some((line) => /strikes again \(strike 2\)/.test(line)), "the log names the second strike");
  assert.equal(game.pendingChoice, null);
});

test("wave 6: the Punch's On Hit text happens on each strike that Hits; its After-this-Attack text once, after strike 2", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(ONE_TWO));
  handOf(game, me, [TOASTER_UPPERCUT]);
  them.hand = [];
  them.def = 0;
  use(game, me);
  settle(game);
  const hits = attacks(game).filter((event) => event.card === TOASTER_UPPERCUT && event.damage > 0).length;
  assert.equal(hits, 2);
  const scorched = game.events.filter((event) => event.type === "status" && event.kind === "applied" && event.status === "Scorch" && event.seat === them.id);
  assert.equal(scorched.length, 2, "Scorch given on each strike that Hit");
  assert.equal(game.statusStacks(them, "Scorch"), 3, "2 + 2, at its cap of 3");

  const other = newGame({ seed: 11 });
  const me2 = toYell(other); const them2 = other.opponentOf(me2);
  other.slotLearnedCombo(me2.id, data.byId.get(ONE_TWO));
  handOf(other, me2, [NOTARIZED_PALM]);
  them2.hand = [];
  use(other, me2);
  settle(other);
  assert.equal(attacks(other).filter((event) => event.card === NOTARIZED_PALM).length, 2);
  assert.equal(other.statusStacks(them2, "Ink Blot"), 1, "after the whole Attack: once");
});

test("wave 6: the repeated strike copies no play text (As you play this happens once)", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(ONE_TWO));
  handOf(game, me, [LETTER_OPENER]);
  them.hand = [];
  game.giveStatus(them, "Barrier", 3);
  use(game, me);
  settle(game);
  assert.equal(attacks(game).filter((event) => event.card === LETTER_OPENER).length, 2);
  // "As you play this: remove 1 Barrier": once; Barrier then absorbs what it absorbs from the strikes.
  const removed = game.events.filter((event) => event.type === "status-removed" && event.status === "Barrier" && event.reason !== "absorbed");
  assert.ok(removed.length <= 1, "the play text ran once");
});

test("wave 6: the defender's Reversal window opens only after the whole Attack", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(ONE_TWO));
  handOf(game, me, [TOASTER_UPPERCUT]);
  const [guard] = handOf(game, them, [HIGH_DEFENSE, MID_KNEE]);
  use(game, me);
  // Strike 1: the defender Blocks with the High Defense.
  for (let step = 0; game.pendingChoice && step < 10; step += 1) {
    const pending = game.pendingChoice;
    if (pending.kind === "defense") { assert.ok(game.resolveChoice({ optionId: guard.instanceId })); break; }
    assert.ok(game.resolveChoice({ optionId: pending.kind === "reaction" ? "pass" : pending.options[0].id }));
  }
  assert.equal(attacks(game).filter((event) => event.card === TOASTER_UPPERCUT).length, 1);
  assert.equal(attacks(game).at(-1).damage, 0, "strike 1 Blocked");
  assert.notEqual(game.pendingChoice?.kind, "reversal", "no Reversal window between the strikes");
  assert.equal(game.queuedReversal, null);
  // Strike 2: taken; then the window the Block opened.
  for (let step = 0; game.pendingChoice && game.pendingChoice.kind !== "reversal" && step < 10; step += 1) assert.ok(game.resolveChoice({ optionId: ["defense", "reaction"].includes(game.pendingChoice.kind) ? "pass" : game.pendingChoice.options[0].id }));
  assert.equal(attacks(game).filter((event) => event.card === TOASTER_UPPERCUT).length, 2);
  assert.equal(game.pendingChoice?.kind, "reversal", "the Reversal window opens after strike 2");
});

test("wave 6: the second strike never happens once the target is K.O.'d", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(ONE_TWO));
  handOf(game, me, [MID_KNEE]);
  them.hand = [];
  them.hp = 1;
  them.def = 0;
  // Mid Knee is not a Punch: not offered.
  assert.equal(comboAction(game, me.id), undefined);
  handOf(game, me, [TOASTER_UPPERCUT]);
  use(game, me);
  settle(game);
  assert.equal(attacks(game).filter((event) => event.card === TOASTER_UPPERCUT).length, 1);
  assert.equal(them.hp, 0);
});

// ---------- The last Locations ----------

const COMPLIANCE = "DDB-LOC-CORE-025", MAZE = "DDB-LOC-CORE-034", SPIRAL = "DDB-LOC-CORE-036", BOOTH = "DDB-LOC-CORE-037", LIBRARY = "DDB-LOC-CORE-039";
const DOCK = "DDB-LOC-CORE-041", TERRACE = "DDB-LOC-CORE-042", CLASSROOM = "DDB-LOC-CORE-043", FRANCHISE = "DDB-LOC-CORE-044", BOARDROOM = "DDB-LOC-CORE-046";
const HERITAGE = "DDB-LOC-CORE-048", PIT = "DDB-LOC-CORE-050";
const NEXT = "DDB-LOC-CORE-053"; // a quiet Location waiting under the one a test is about
const LOCATIONS = [COMPLIANCE, MAZE, SPIRAL, BOOTH, TERRACE, CLASSROOM, FRANCHISE, BOARDROOM, HERITAGE, PIT];
const JAB = "DDB-STA-CORE-003", SPIN_LOW = "DDB-ATK-CORE-007", HIGH_PUNCH_3 = "DDB-ATK-CORE-025", MID_BODY_SHOT_3 = "DDB-ATK-CORE-035";
const CAPEX_KATA = "DDB-KAT-CORE-004", LOW_DEFENSE = "DDB-DEF-CORE-013", ANY_DEFENSE = "DDB-DEF-CORE-005";
const FORTRESS_MID_3 = "DDB-DEQ-CORE-001", APRON_MID_1 = "DDB-DEQ-CORE-002", GEAR = "DDB-GEA-CORE-002";

/** A seeded table with no scene until a test stages one; both fighters with empty hands, no DEF and no Tempo. */
function sceneGame(seed = 7, tableData = data) {
  const game = new SecondPrintingGame(tableData, { seed, characters: [fighters[0], fighters[1]] });
  for (const player of game.players) { player.deck.push(...player.hand.splice(0)); player.def = 0; player.hp = 99; player.maxHp = 99; player.tempo = false; }
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  return game;
}
function toPhase(game, phase) {
  for (let guard = 0; game.phase !== phase && guard < 20; guard += 1) {
    if (game.pendingChoice) answer(game);
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, phase);
  for (const player of game.players) player.tempo = false;
  return game.players[game.activePlayer];
}
function stageScene(game, catalogId) {
  game.locationDeck.push(instance(game, NEXT), instance(game, catalogId));
  assert.ok(game.revealLocation());
  assert.equal(game.currentLocation.catalogId, catalogId);
}
const give = (game, seat, catalogId) => { const card = instance(game, catalogId); game.players[seat].hand.push(card); return card; };
const wear = (game, seat, catalogId) => { const card = instance(game, catalogId); game.players[seat].equipment.push(card); game.players[seat].played.push(card); return card; };
/** Answer every pending choice: the defender plays `defense` (else takes the hit) and declines Reversals; anything else
 * takes `pick` (an option id or label, or a function of the choice) or its first option. Returns what was asked. */
function answer(game, { defense = null, pick = null } = {}) {
  const asked = [];
  for (let guard = 0; game.pendingChoice && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    asked.push(pending);
    const wanted = typeof pick === "function" ? pick(pending) : pick;
    const chosen = pending.options.find((option) => option.id === wanted || option.label === wanted);
    const id = ["defense", "reaction"].includes(pending.kind) ? (defense && pending.options.some((option) => option.id === defense) ? defense : "pass")
      : pending.kind === "reversal" ? "pass" : chosen ? chosen.id : pending.options[0].id;
    assert.ok(game.resolveChoice({ optionId: id }), `choice ${pending.kind} → ${id}`);
  }
  return asked;
}
function strike(game, seat, catalogId, options = {}) {
  const card = give(game, seat, catalogId);
  assert.ok(game.applyAction({ type: "play-attack", playerId: seat, cardId: card.instanceId, ...(options.zone ? { zone: options.zone } : {}) }), `attack with ${card.name}`);
  return answer(game, options);
}
const sceneIs = (game, catalogId) => game.currentLocation?.catalogId === catalogId;
const nextOwnTurn = (game, player) => { game.turns += 2; game.startTurn(player); game.phase = "Yell"; game.activePlayer = player.id; };
const prompts = (asked) => asked.flatMap((pending) => pending.options.map((option) => option.label));

test("wave 6: every last Location runs and is dealt; Policy Reference Library stays blocked (it prints the retired Combo Deck)", () => {
  for (const id of [...LOCATIONS, DOCK]) assert.deepEqual(inspectCardProgram(packCard(id), pack.programs[id]), [], id);
  for (const id of LOCATIONS) assert.ok(data.cards.some((card) => card.catalogId === id), `${id} is in the Location deck`);
  assert.equal(read("coverage.json").cards.find((card) => card.catalogId === LIBRARY).status, "blocked");
});

test("wave 6: a program waiting for an Attack tag no Attack of the edition prints is not dealt (Mail-Canal Sorting Dock: Push)", () => {
  assert.deepEqual(programReasons(packCard(DOCK), pack.programs[DOCK], new Set(["Kick", "Punch"])), ["no Attack of this edition prints Push"]);
  assert.deepEqual(programReasons(packCard(DOCK), pack.programs[DOCK], new Set(["Push"])), []);
  assert.ok(!data.cards.some((card) => card.catalogId === DOCK), "not in the Location deck");
  assert.deepEqual(read("coverage.json").cards.find((card) => card.catalogId === DOCK).blockers, ["no Attack of this edition prints Push"]);
});

test("After-Hours Disciplinary Pit: after your first Attack each own turn, a Blocked first strike costs an over-equipped surviving target 1 HP", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, PIT);
  answer(game);
  for (const id of [FORTRESS_MID_3, APRON_MID_1, GEAR]) wear(game, them.id, id);
  them.def = 20;
  const hp = them.hp;
  strike(game, me.id, JAB);
  assert.equal(attacks(game).at(-1).damage, 0, "Blocked");
  assert.equal(them.hp, hp - 1, "1 HP directly");
  strike(game, me.id, JAB);
  assert.equal(them.hp, hp - 1, "only the first Attack each turn");
  nextOwnTurn(game, me);
  them.equipment.pop(); them.played.pop();
  strike(game, me.id, JAB);
  assert.equal(them.hp, hp - 1, "fewer than 3 items: nothing, and the opportunity is spent");
  wear(game, them.id, GEAR);
  strike(game, me.id, JAB);
  assert.equal(them.hp, hp - 1, "spent by the first Attack this turn");
  nextOwnTurn(game, me);
  strike(game, me.id, JAB);
  assert.equal(them.hp, hp - 2);
  assert.ok(!sceneIs(game, PIT), "the second HP loss changes the scene");
});

test("Live-Demo Boardroom: each player may mark an Attack in hand as a bet; it pays once when that exact card is played", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  const big = give(game, me.id, MID_BODY_SHOT_3);
  give(game, them.id, JAB);
  stageScene(game, BOARDROOM);
  const asked = answer(game, { pick: (pending) => pending.options.find((option) => option.id === big.instanceId || /Jab/.test(option.label))?.id });
  assert.ok(asked.length >= 2, "each player is asked in turn");
  assert.equal(game.scene().bets[me.id], big.instanceId);
  assert.ok(game.events.some((event) => event.type === "scene-bet" && event.player === me.id));
  const hand = me.hand.length;
  me.atk = 5;
  me.deck.push(...[1, 2, 3].map(() => instance(game, JAB)));
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: big.instanceId }));
  answer(game);
  assert.ok(attacks(game).at(-1).damage >= 3);
  assert.equal(me.hand.length, hand - 1 + 2, "draw 2 after it resolves");
  assert.equal(game.scene().bets[me.id], undefined, "each bet pays once");
  // The other bet loses: a Jab that deals less than 3 costs its player 1 HP.
  nextOwnTurn(game, them);
  them.atk = 0; me.def = 20;
  const jab = them.hp;
  const bet = them.hand.find((card) => card.instanceId === game.scene().bets[them.id]);
  assert.ok(bet);
  assert.ok(game.applyAction({ type: "play-attack", playerId: them.id, cardId: bet.instanceId }));
  answer(game);
  assert.equal(them.hp, jab - 1, "lose 1 HP directly");
  assert.ok(!sceneIs(game, BOARDROOM), "the second bet paid changes the scene");
});

test("Heritage Training Office: after your first Kata each Yell, your fighter's next played Defense gains +1 Guard, once", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, HERITAGE);
  answer(game);
  const kata = give(game, me.id, CAPEX_KATA);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: kata.instanceId }));
  answer(game);
  assert.deepEqual(game.scene().defenseMarks[me.id], { guard: 1, fighter: me.activeIndex ?? 0 });
  // Their turn: the marked fighter's next played Defense gets +1 Guard.
  game.activePlayer = them.id; game.phase = "Yell";
  const guard = give(game, me.id, LOW_DEFENSE);
  const plain = give(game, me.id, LOW_DEFENSE);
  them.atk = 0;
  strike(game, them.id, SPIN_LOW, { defense: guard.instanceId });
  const marked = attacks(game).at(-1);
  strike(game, them.id, SPIN_LOW, { defense: plain.instanceId });
  const unmarked = attacks(game).at(-1);
  assert.equal(marked.block - unmarked.block, 1, "+1 Guard, then the mark clears");
  assert.equal(game.scene().defenseMarks[me.id], undefined);
});

test("Certification Franchise Office: your first Kata each Yell may skip its effect for 1 bonus Focus (printed Focus kept); three skips end the scene", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, FRANCHISE);
  answer(game);
  for (let turn = 0; turn < 3; turn += 1) {
    if (turn) nextOwnTurn(game, me);
    const kata = give(game, me.id, CAPEX_KATA);
    const focus = me.focus;
    assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: kata.instanceId }));
    const asked = answer(game, { pick: "Skip this Kata's effect: gain 1 Focus" });
    assert.ok(prompts(asked).includes("Resolve it"));
    assert.equal(me.focus, focus + Number(kata.focusValue) + 1, "printed Focus plus 1 bonus, not the Kata's own +2");
    assert.equal(game.statusStacks(them, "Denied"), 0, "its effect is skipped");
    if (turn === 0) {
      const second = give(game, me.id, CAPEX_KATA);
      assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: second.instanceId }));
      assert.equal(game.pendingChoice, null, "only the first Kata each Yell is asked");
      assert.equal(game.statusStacks(them, "Denied"), 1, "a later Kata resolves");
      game.takeStatus(them, "Denied");
    }
  }
  assert.ok(!sceneIs(game, FRANCHISE), "three skips change the scene");
});

test("Visitor Parking Validation Booth: the first Attack each Yell may trade its printed Focus for Flow; the third Flow draw ends the scene", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, BOOTH);
  answer(game);
  me.deck.push(...[1, 2, 3, 4, 5].map(() => instance(game, JAB)));
  for (let turn = 0; turn < 3; turn += 1) {
    if (turn) nextOwnTurn(game, me);
    me.turnStats.flowDrawUsed = false; // a new round's first Flow draw (the test skips the Honors between)
    const focus = me.focus, hand = me.hand.length;
    const asked = strike(game, me.id, JAB, { pick: "No printed Focus from this Attack: it gains Flow" });
    assert.ok(prompts(asked).includes("Keep its printed Focus"), "asked before the strike");
    assert.equal(me.focus, focus, "no printed Focus");
    assert.equal(me.hand.length, hand + 1, "the Flow draw");
  }
  assert.ok(!sceneIs(game, BOOTH), "the third Flow draw changes the scene");
});

test("Skylight Pitch Terrace: Tempo on your first High Attack gives +2; if that strike is Blocked you lose 1 HP and the scene changes", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, TERRACE);
  answer(game);
  me.tempo = true; me.speed = 9; them.speed = 0;
  strike(game, me.id, JAB);
  const first = attacks(game).at(-1);
  assert.equal(part(first, "Tempo"), 2, "+2 instead of +1");
  assert.ok(sceneIs(game, TERRACE), "it Hit: nothing more");
  nextOwnTurn(game, me);
  me.tempo = true; them.def = 20;
  const hp = me.hp;
  strike(game, me.id, JAB);
  assert.equal(part(attacks(game).at(-1), "Tempo"), 2);
  assert.equal(me.hp, hp - 1, "Blocked: the attacker loses 1 HP directly");
  assert.ok(!sceneIs(game, TERRACE));
});

test("Spiral Records Ramp: the first Spin Attack each Yell may use any zone; +1 when it differs from the Attack before it against that fighter", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, SPIRAL);
  answer(game);
  strike(game, me.id, JAB);
  const spin = give(game, me.id, SPIN_LOW);
  const zones = game.attackZoneOptions(me, spin, { defender: them }).map((option) => option.zone).sort();
  assert.deepEqual(zones, ["High", "Low", "Mid"], "any zone for the first Spin Attack");
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: spin.instanceId, zone: "Mid" }));
  answer(game);
  assert.equal(attacks(game).at(-1).zone, "Mid");
  assert.equal(part(attacks(game).at(-1), "Location"), 1, "Mid after High: +1");
  const second = give(game, me.id, SPIN_LOW);
  assert.deepEqual(game.attackZoneOptions(me, second, { defender: them }).map((option) => option.zone), ["Low"], "only the first Spin Attack each Yell");
  // Two Spin strikes Blocked here change the scene.
  them.def = 20;
  answer(game);
  strike(game, me.id, SPIN_LOW);
  nextOwnTurn(game, me);
  strike(game, me.id, SPIN_LOW, { zone: "Low" });
  assert.ok(!sceneIs(game, SPIRAL));
});

test("Office Cubicle Maze: the first Attack each turn meets only the highest-DEF matching Armor; a Hit on a fighter wearing two ends the scene", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, MAZE);
  answer(game);
  wear(game, them.id, APRON_MID_1); wear(game, them.id, FORTRESS_MID_3);
  me.atk = 0;
  const knee = give(game, me.id, MID_KNEE);
  // A second Attack first (without the Location's rule) to read the full Armor DEF.
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: knee.instanceId }));
  answer(game);
  const first = attacks(game).at(-1);
  strike(game, me.id, MID_KNEE);
  const second = attacks(game).at(-1);
  assert.equal(second.block - first.block, 1, "the first Attack met only the 3-DEF Armor, the second both");
  assert.ok(!sceneIs(game, MAZE) || first.damage === 0, "a Hit on a fighter wearing 2 matching Armor changes the scene");
  if (first.damage > 0) assert.ok(game.events.some((event) => event.type === "scene-exit-requested"));
});

test("First-Aid Certification Classroom: reveal a High-only and a Low-only Defense for 1 Barrier, once a turn; three distinct Defenses Blocking end the scene", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, CLASSROOM);
  answer(game);
  const use = () => game.getLegalActions(me.id).find((action) => action.type === "use-location");
  give(game, me.id, HIGH_DEFENSE); give(game, me.id, ANY_DEFENSE);
  assert.equal(use(), undefined, "an Any Defense is not a Low-only Defense");
  give(game, me.id, LOW_DEFENSE);
  assert.ok(use());
  const hand = me.hand.length;
  assert.ok(game.applyAction(use()));
  answer(game);
  assert.equal(game.statusStacks(me, "Barrier"), 1);
  assert.equal(me.hand.length, hand, "both stay in hand");
  assert.equal(use(), undefined, "once per turn");
  // Three distinct played Defense cards Block here.
  game.activePlayer = them.id; them.atk = 0;
  const defenses = [HIGH_DEFENSE, HIGH_DEFENSE, HIGH_DEFENSE].map((id) => give(game, me.id, id));
  strike(game, them.id, JAB, { defense: defenses[0].instanceId });
  strike(game, them.id, JAB, { defense: defenses[1].instanceId });
  assert.ok(sceneIs(game, CLASSROOM));
  strike(game, them.id, JAB, { defense: defenses[2].instanceId });
  assert.ok(!sceneIs(game, CLASSROOM));
});

test("Mail-Canal Sorting Dock: the first Hit by a Push Attack each Yell makes the struck player discard 1 or return a Gear; a return ends the scene", () => {
  // A test copy of an Attack carrying Push (no Attack of the edition prints it yet), so the Dock is dealt.
  const pushPack = { ...pack, cards: pack.cards.map((card) => card.catalogId === HIGH_PUNCH_3 ? { ...card, tags: [...card.tags, "Push"] } : card) };
  const game = sceneGame(7, createSecondPrintingData(base, pushPack));
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, DOCK);
  answer(game);
  const gear = wear(game, them.id, GEAR);
  give(game, them.id, JAB);
  const asked = strike(game, me.id, HIGH_PUNCH_3, { pick: (pending) => pending.playerId === them.id ? pending.options.find((option) => /Return/.test(option.label))?.id : null });
  assert.ok(asked.some((pending) => pending.playerId === them.id && pending.options.some((option) => /Discard 1 card/.test(option.label))), "the struck player chooses");
  assert.ok(them.hand.includes(gear) && !them.equipment.includes(gear), "the Gear went back to hand");
  assert.ok(!sceneIs(game, DOCK));
});

test("Compliance Recording Studio: a Learned Combo's Attack whose first strike is Blocked offers draw 2, then discard 1, once it is over", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, COMPLIANCE);
  answer(game);
  game.gainMomentum(me, 1000, "test");
  game.slotLearnedCombo(me.id, data.byId.get(ONE_TWO));
  give(game, me.id, TOASTER_UPPERCUT);
  me.deck.push(...[1, 2, 3].map(() => instance(game, JAB)));
  them.def = 20;
  const action = game.getLegalActions(me.id).find((entry) => entry.type === "activate-combo");
  assert.ok(action);
  assert.ok(game.applyAction(action));
  const hand = me.hand.length; // the Punch is still in hand until its strike resolves
  const asked = answer(game, { pick: "Draw 2, discard 1" });
  assert.ok(prompts(asked).includes("Not now"));
  assert.equal(me.hand.length, hand - 1 + 2 - 1, "drew 2, discarded 1");
  // A plain Attack Blocked is not a Combo's.
  strike(game, me.id, JAB);
  assert.ok(!game.pendingChoice);
});

// ---------- Review of wave 6 ----------

test("review: a scene mark belongs to its fighter; another fighter's Defense neither takes nor clears it", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, HERITAGE);
  answer(game);
  // The mark is on a fighter that is not the one now active (a tag partner, say).
  (game.scene().defenseMarks ??= {})[me.id] = { guard: 1, fighter: (me.activeIndex ?? 0) + 1 };
  game.activePlayer = them.id; game.phase = "Yell";
  them.atk = 0;
  const guard = give(game, me.id, LOW_DEFENSE);
  strike(game, them.id, SPIN_LOW, { defense: guard.instanceId });
  assert.deepEqual(game.scene().defenseMarks[me.id], { guard: 1, fighter: (me.activeIndex ?? 0) + 1 }, "the mark waits for its own fighter");
});

test("review: Office Cubicle Maze counts the matching Armor even when the strike ignores all Armor", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  stageScene(game, MAZE);
  answer(game);
  wear(game, them.id, APRON_MID_1); wear(game, them.id, FORTRESS_MID_3);
  me.atk = 6;
  give(game, them.id, ANY_DEFENSE);
  const knee = give(game, me.id, MID_KNEE);
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: knee.instanceId }));
  // Something else makes this strike ignore all matching Armor (as a Combo's rider can).
  const mods = game.sp().strikeMods[knee.instanceId];
  assert.ok(mods?.keepHighestArmor, "the Maze marked the first Attack");
  mods.ignoreAllArmor = true;
  answer(game);
  assert.ok(attacks(game).at(-1).damage > 0, "it Hit");
  assert.ok(!sceneIs(game, MAZE), "a Hit on a fighter wearing 2 matching Armor changes the scene");
});

test("review: the mat names a Location's Defense mark and an Attack's printed Focus traded for Flow", () => {
  const game = sceneGame();
  const me = toPhase(game, "Yell");
  stageScene(game, HERITAGE);
  answer(game);
  const kata = give(game, me.id, CAPEX_KATA);
  assert.ok(game.applyAction({ type: "play-card", playerId: me.id, cardId: kata.instanceId }));
  answer(game);
  assert.ok(fightLog(game, me.id).some((line) => /your fighter is marked; the next Defense they play gains \+1 Guard/.test(line)));
  const booth = sceneGame(9);
  const you = toPhase(booth, "Yell");
  stageScene(booth, BOOTH);
  answer(booth);
  you.deck.push(instance(booth, JAB));
  strike(booth, you.id, JAB, { pick: "No printed Focus from this Attack: it gains Flow" });
  assert.ok(fightLog(booth, you.id).some((line) => /makes no printed Focus; it gains Flow instead/.test(line)));
});

test("review: an Attack whose repeat stops before strike 2 is still wholly Blocked when strike 1 was", () => {
  const game = newGame();
  const me = toYell(game); const them = game.opponentOf(me);
  game.slotLearnedCombo(me.id, data.byId.get(ONE_TWO));
  const [uppercut] = handOf(game, me, [TOASTER_UPPERCUT]);
  them.hand = [];
  them.def = 30;
  // The recorded fighter stands at strike 1, and is gone (replaced, say) by the time strike 2 would begin.
  let asked = 0;
  game.repeatTargetStands = () => asked++ === 0;
  use(game, me);
  settle(game);
  assert.equal(attacks(game).filter((event) => event.card === TOASTER_UPPERCUT).length, 1);
  assert.ok(game.events.some((event) => event.type === "repeat-strike-stopped"));
  assert.ok(game.sp().whollyBlocked[me.id].includes(uppercut.instanceId), "no HP loss from the whole Attack");
});

test("review: a Dodge that Blocks counts as a Block for Appeal Denied and Catch and Release Program (printed text)", () => {
  const APPEAL = "DDB-CMB-CORE-002", CATCH = "DDB-CMB-CORE-010", HIGH_DODGE = "DDB-DEF-CORE-004", HIGH_PUNCH = "DDB-ATK-CORE-006", HIGH_KICK = "DDB-ATK-CORE-059", RETURNABLE_GEAR = "DDB-GEA-CORE-004";
  for (const [combo, attackId] of [[APPEAL, HIGH_PUNCH], [CATCH, HIGH_KICK]]) {
    const game = newGame();
    const me = toYell(game); const them = game.opponentOf(me);
    game.slotLearnedCombo(them.id, data.byId.get(combo));
    const gear = instance(game, RETURNABLE_GEAR); me.equipment.push(gear); me.played.push(gear);
    const [attack] = handOf(game, me, [attackId]);
    me.atk = 0;
    them.hand = [instance(game, HIGH_DODGE)];
    assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: attack.instanceId }));
    if (game.pendingChoice?.kind === "reaction") settle(game);
    const option = game.pendingChoice?.options.find((entry) => String(entry.id).startsWith("combo:"));
    assert.ok(option, `${combo} is offered beside the Dodge`);
    settle(game, { pick: option.id });
    const event = attacks(game).at(-1);
    assert.equal(event.defense, HIGH_DODGE);
    assert.equal(event.damage, 0, "the Dodge Blocks");
    if (combo === APPEAL) assert.equal(game.statusStacks(me, "Denied"), 1, "Appeal Denied: Denied on its attacker");
    else assert.ok(me.hand.includes(gear) && !me.equipment.includes(gear), "Catch and Release Program: the Gear returns");
  }
});
