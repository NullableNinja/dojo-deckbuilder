// Learning and using Learned Combos in the Second Printing (owner decision 226; docs/combo-redesign-options.md A + B),
// played through the real engine with seeded games: Momentum from the player's own Hits and Blocks, the free draft at
// each Belt promotion (1 of 3 on one sheet, at most 2 known, pick the one to replace on the same sheet when full), a
// quiet Breakthrough offer when a player performs the pattern of a Combo nobody knows (at most once a match, never a
// Combo already offered), the first rules kept for older tables ("v1"), and computer opponents that draft and use
// Combos deterministically.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, SecondPrintingGame, CANONICAL_STARTERS } from "../../engine/game.mjs";
// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });
import { comboLearningRules, strikeMomentum } from "../../engine/combos/learned-combos.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { tableMatSource, phoneMatSource } from "../helpers/mat-source.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const rules = read("learned-combos.json");
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json"), learnedCombos: rules };
const base = await loadGameData();
const data = createSecondPrintingData(base, pack);
/** The same pack with every performed pattern rolling a Breakthrough (the real chance is data, measured in seeded games). */
const sure = createSecondPrintingData(base, { ...pack, learnedCombos: { ...rules, breakthrough: { ...rules.breakthrough, chance: 1 } } });
const fighters = base.cards.filter((card) => card.cardType === "Character");

const LOW_HANGING_FRUIT = "DDB-CMB-CORE-025";
const PERMIT_AND_ROUNDHOUSE = "DDB-CMB-CORE-038";
const JAB = "DDB-STA-CORE-003", BODY_KICK = "DDB-STA-CORE-002";
const runningCombos = data.cards.filter((card) => card.subtype === "Learned Combo").map((card) => card.catalogId);

function newGame(seed = 7, table = {}, gameData = data) {
  const game = new SecondPrintingGame(gameData, { seed, characters: [fighters[0], fighters[1]], table: { locations: false, ...table } });
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  return game;
}
function toPhase(game, phase) {
  for (let guard = 0; game.phase !== phase && guard < 30; guard += 1) {
    if (game.pendingChoice) game.resolveChoice({ optionId: game.pendingChoice.options[0].id });
    else if (game.phase === "Honor") game.advanceAutomaticEvents();
    else game.applyAction({ type: "pass", playerId: game.activePlayer });
  }
  assert.equal(game.phase, phase);
  return game.players[game.activePlayer];
}
const handOf = (game, seat, ids) => { game.players[seat].hand = ids.map((id) => game.cardInstance(data.byId.get(id))); return game.players[seat].hand; };
/** Answer the strike's windows (the defender takes it) and any card's own question, but leave a Combo offer open. */
function settle(game) {
  for (let guard = 0; game.pendingChoice && !game.pendingChoice.kind.startsWith("combo-") && guard < 30; guard += 1) {
    const pending = game.pendingChoice;
    game.resolveChoice({ optionId: ["defense", "reaction", "reversal"].includes(pending.kind) ? "pass" : pending.options[0].id });
  }
}
const attackWith = (game, card) => { assert.ok(game.applyAction({ type: "play-attack", playerId: game.activePlayer, cardId: card.instanceId })); settle(game); };
const lastAttack = (game) => [...game.events].reverse().find((event) => event.type === "attack");

test("Combo learning rules are data, checked when loaded", () => {
  const checked = comboLearningRules(rules);
  assert.deepEqual(checked.momentum, { cap: 100, perHit: 25, perBlock: 25 });
  assert.equal(checked.known.max, 2);
  assert.deepEqual(checked.draft, { offers: 3, forget: "same-sheet" });
  assert.equal(checked.breakthrough.offer, "quiet", "a Breakthrough is a quiet offer, not a prompt");
  assert.equal(checked.breakthrough.perMatch, 1, "at most one Breakthrough a match");
  assert.equal(checked.breakthrough.offersPerTurn, null);
  assert.ok(checked.breakthrough.chance > 0 && checked.breakthrough.chance < 1);
  assert.equal(checked.repeatOffers, false, "a Combo offered to a player is not offered to them again");
  const first = comboLearningRules(rules, "v1");
  assert.deepEqual([first.draft.forget, first.breakthrough.offer, first.breakthrough.offersPerTurn, first.breakthrough.perMatch, first.breakthrough.chance, first.repeatOffers], ["second-prompt", "prompt", 1, null, 1, true], "older tables keep the first rules");
  assert.throws(() => comboLearningRules(rules, "v0"), /no earlier table rules named v0/);
  assert.throws(() => comboLearningRules({ ...rules, breakthrough: { ...rules.breakthrough, chance: 0 } }), /breakthrough.chance/);
  assert.throws(() => comboLearningRules({ ...rules, draft: { offers: 3, forget: "later" } }), /draft.forget/);
  assert.equal(comboLearningRules(null), null);
  assert.throws(() => comboLearningRules({ ...rules, momentum: { cap: 0, perHit: 1, perBlock: 1 } }), /momentum.cap/);
  // A Hit fills its attacker's meter, a Block its defender's, and a Combo's own Attack neither.
  assert.deepEqual(strikeMomentum(checked, { damage: 3, comboRoot: false }), { attacker: 25, defender: 0 });
  assert.deepEqual(strikeMomentum(checked, { damage: 0, comboRoot: false }), { attacker: 0, defender: 25 });
  assert.deepEqual(strikeMomentum(checked, { damage: 3, comboRoot: true }), { attacker: 0, defender: 0 });
});

test("Momentum: your own Hits and Blocks fill your meter, capped at 100, and Focus never does", () => {
  const game = newGame();
  const me = toPhase(game, "Yell"); const them = game.opponentOf(me);
  const [jab] = handOf(game, me.id, [JAB]);
  const focusBefore = me.focus;
  attackWith(game, jab);
  assert.ok(lastAttack(game).damage > 0, "the Jab Hits");
  assert.equal(game.momentum(me), 25, "a Hit gives its attacker 25");
  assert.equal(game.momentum(them), 0, "the fighter Hit gains nothing");
  assert.ok(me.focus >= focusBefore, "Momentum is not paid for with Focus");
  // A Block: the defender loses no HP (Barrier, DEF and Armor absorption count, decision 226).
  game.giveStatus(them, "Barrier", 3);
  const [weak] = handOf(game, me.id, [JAB]);
  attackWith(game, weak);
  assert.equal(lastAttack(game).damage, 0, "Barrier absorbs the whole Jab");
  assert.equal(game.momentum(them), 25, "zero actual HP loss is the defender's Block");
  assert.equal(game.momentum(me), 25);
  game.gainMomentum(me, 500, "test");
  assert.equal(game.momentum(me), 100, "the meter is capped");
  assert.equal(game.getState().players[me.id].momentum, 100, "the state reports the meter");
});

test("Using a Combo pays its printed Momentum; without enough it is not offered, and using one passes the Red Belt exam", () => {
  const game = newGame();
  const me = toPhase(game, "Yell");
  const combo = game.slotLearnedCombo(me.id, data.byId.get(PERMIT_AND_ROUNDHOUSE));
  handOf(game, me.id, [BODY_KICK]);
  game.gainMomentum(me, 75, "test");
  assert.equal(game.getLegalActions(me.id).some((action) => action.type === "activate-combo"), false, "75 of 100 Momentum: not offered");
  game.gainMomentum(me, 25, "test");
  const use = game.getLegalActions(me.id).find((action) => action.type === "activate-combo");
  assert.equal(use?.cardId, combo.instanceId);
  assert.ok(game.applyAction(use));
  settle(game);
  assert.equal(game.momentum(me), 0, "it cost the printed 100");
  assert.equal(me.comboTriggeredThisGame, true, "using a Learned Combo is triggering one (Red Belt: Trigger one learned Combo)");
  assert.ok(game.events.some((event) => event.type === "momentum" && event.reason === "combo" && event.amount === -100));
  // The Combo's own Attack gave neither fighter Momentum.
  assert.equal(game.momentum(game.opponentOf(me)), 0);
});

test("Belt promotion: a free draft of 3 Combos nobody knows; learning one when you know 2 replaces the one you choose", () => {
  const game = newGame(11);
  const me = toPhase(game, "Ascend");
  const them = game.opponentOf(me);
  const theirs = game.slotLearnedCombo(them.id, data.byId.get(LOW_HANGING_FRUIT));
  me.xp = 99; me.completedTasks.push(me.beltIndex + 1);
  const focusBefore = me.focus;
  assert.ok(game.applyAction({ type: "promote", playerId: me.id }));
  const draft = game.pendingChoice;
  assert.equal(draft.kind, "combo-draft");
  assert.equal(draft.source, "promotion");
  assert.equal(draft.options.length, 3, "1 of 3, and not full yet: no decline");
  const offered = draft.options.map((option) => game.comboCard(option.cardId).catalogId);
  assert.ok(offered.every((id) => runningCombos.includes(id)), "only Combos that run are offered");
  assert.ok(!offered.includes(theirs.catalogId), "a Combo another player knows is not in the supply");
  assert.ok(game.resolveChoice({ optionId: draft.options[1].id }));
  assert.deepEqual(game.knownCombos(me).map((card) => card.catalogId), [offered[1]]);
  assert.ok(me.focus >= focusBefore, "learning is free");
  // A second Combo fills the two slots; the next draft offers to keep them or replace one.
  game.slotLearnedCombo(me.id, data.byId.get(PERMIT_AND_ROUNDHOUSE));
  assert.equal(game.knownCombos(me).length, 2);
  game.offerComboDraft(me, game.comboSupplyFor(me).slice(0, 3), "promotion");
  const full = game.pendingChoice;
  assert.equal(full.forget, true, "what to forget is picked on the same sheet");
  assert.deepEqual(full.options.at(-1), { id: "keep", label: "Keep my Combos" });
  assert.equal(full.options.length, 3 * 2 + 1, "each offer paired with each known Combo, and keep");
  const pick = full.options.find((option) => option.label.endsWith("forget Permit and Roundhouse"));
  const learned = game.comboCard(pick.cardId);
  assert.ok(game.resolveChoice({ optionId: pick.id }));
  assert.equal(game.pendingChoice, null, "one sheet: no second prompt");
  assert.deepEqual(game.knownCombos(me).map((card) => card.catalogId), [offered[1], learned.catalogId]);
  assert.ok(game.comboSupply().some((card) => card.catalogId === PERMIT_AND_ROUNDHOUSE), "a forgotten Combo returns to the supply");
  assert.ok(!game.comboSupplyFor(me).some((card) => offered.includes(card.catalogId)), "but nothing already offered to this player is offered to them again");
  assert.equal(game.getState().players[me.id].knownCombos.length, 2);
});

const LOW_ATTACK_IDS = (game) => data.cards.filter((card) => card.edition === "second-printing" && card.subtype === "Attack" && card.zone === "Low" && !game.program(card)?.some((op) => op.action === "choice"));
/** Two Low Attacks in one Yell: Low-Hanging Fruit's pattern. */
function performLowLow(game, me) {
  const [low] = LOW_ATTACK_IDS(game);
  const [first, second] = handOf(game, me.id, [low.catalogId, low.catalogId]);
  me.focus = 20;
  attackWith(game, first);
  attackWith(game, second);
  return low;
}

test("Breakthrough: performing the pattern of a Combo nobody knows leaves a quiet offer the player opens when they like", () => {
  const game = newGame(5, {}, sure);
  const me = toPhase(game, "Yell");
  performLowLow(game, me);
  assert.equal(game.pendingChoice, null, "no prompt: the game goes on");
  const answers = game.getLegalActions(me.id).filter((action) => action.type === "answer-combo-offer");
  assert.equal(answers.length, 2, "learn it, or decline it");
  const offer = game.comboCard(answers[0].cardId);
  assert.equal(offer.catalogId, LOW_HANGING_FRUIT, "Low Attack → Low Attack is Low-Hanging Fruit's pattern");
  assert.ok(game.events.some((event) => event.type === "combo-breakthrough" && event.standing && event.offers[0] === LOW_HANGING_FRUIT));
  assert.ok(game.getLegalActions(me.id).some((action) => action.type === "pass"), "the player may carry on without answering");
  assert.ok(game.applyAction(answers.find((action) => !action.decline)));
  assert.deepEqual(game.knownCombos(me).map((card) => card.catalogId), [LOW_HANGING_FRUIT]);
  assert.equal(game.getLegalActions(me.id).some((action) => action.type === "answer-combo-offer"), false);
});

test("Breakthrough: at most once a match per player, never for a Combo already offered, never in a promotion turn", () => {
  const game = newGame(5, {}, sure);
  const me = toPhase(game, "Yell");
  performLowLow(game, me);
  const decline = game.getLegalActions(me.id).find((action) => action.type === "answer-combo-offer" && action.decline);
  assert.ok(game.applyAction(decline));
  assert.ok(game.events.some((event) => event.type === "combo-declined" && event.combos[0] === LOW_HANGING_FRUIT));
  assert.ok(!game.comboSupplyFor(me).some((card) => card.catalogId === LOW_HANGING_FRUIT), "a declined Combo is never offered to them again");
  performLowLow(game, me);
  assert.equal(game.getLegalActions(me.id).some((action) => action.type === "answer-combo-offer"), false, "one Breakthrough a match (perMatch 1)");
  assert.equal(game.events.filter((event) => event.type === "combo-breakthrough").length, 1);
  // The other rules, each on a fresh table: a promotion turn, and a draft open for the player.
  const promoted = newGame(5, {}, sure);
  const fighter = toPhase(promoted, "Yell");
  promoted.sp().promoted = { [fighter.id]: promoted.turnKey() };
  performLowLow(promoted, fighter);
  assert.equal(promoted.standingOffer(fighter), null, "no Breakthrough in the turn of a Belt promotion");
  const drafting = newGame(5, {}, sure);
  const drafter = toPhase(drafting, "Yell");
  drafting.offerComboDraft(drafter, drafting.comboSupplyFor(drafter).slice(0, 3), "promotion");
  assert.equal(drafting.breakthroughOpen(drafter), false, "never while a draft is open");
});

test("An unanswered Breakthrough offer lapses after its turns and is never offered again; a promotion folds it into its one sheet", () => {
  const game = newGame(5, {}, sure);
  const me = toPhase(game, "Yell");
  performLowLow(game, me);
  assert.ok(game.standingOffer(me));
  for (let turns = 0; game.standingOffer(me) && turns < 6; turns += 1) { toPhase(game, "Hide"); toPhase(game, "Initiate"); }
  assert.equal(game.standingOffer(me), null);
  assert.ok(game.events.some((event) => event.type === "combo-offer-lapsed" && event.combo === LOW_HANGING_FRUIT), "ignored: it lapses");
  assert.ok(!game.comboSupplyFor(me).some((card) => card.catalogId === LOW_HANGING_FRUIT));
  // A promotion while an offer stands: one draft sheet that includes the Breakthrough, and no chip left beside it.
  const folding = newGame(5, {}, sure);
  const fighter = toPhase(folding, "Yell");
  performLowLow(folding, fighter);
  toPhase(folding, "Ascend");
  fighter.xp = 99; fighter.completedTasks.push(fighter.beltIndex + 1);
  assert.ok(folding.applyAction({ type: "promote", playerId: fighter.id }));
  const sheet = folding.pendingChoice;
  assert.equal(sheet.kind, "combo-draft");
  assert.equal(sheet.options.length, 4, "the standing Breakthrough and three drafted Combos");
  assert.equal(folding.comboCard(sheet.options[0].cardId).catalogId, LOW_HANGING_FRUIT);
  assert.equal(folding.standingOffer(fighter), null);
  assert.deepEqual(folding.events.findLast((event) => event.type === "combo-draft").carried, [LOW_HANGING_FRUIT], "the event names the offer carried onto the sheet");
  assert.equal(new Set(sheet.options.map((option) => folding.comboCard(option.cardId).catalogId)).size, 4, "no Combo twice on one sheet");
});

test("A table set up under the first rules (v1) keeps them: a Breakthrough prompt at once, at most one a turn", () => {
  const game = newGame(5, { learnedCombos: "v1" });
  const me = toPhase(game, "Yell");
  performLowLow(game, me);
  const offer = game.pendingChoice;
  assert.equal(offer?.kind, "combo-draft");
  assert.equal(offer.source, "breakthrough");
  assert.equal(game.comboCard(offer.options[0].cardId).catalogId, LOW_HANGING_FRUIT);
  assert.equal(offer.options.at(-1).label, "Not now", "a Breakthrough may be declined");
  assert.ok(game.resolveChoice({ optionId: offer.options[0].id }));
  assert.deepEqual(game.knownCombos(me).map((card) => card.catalogId), [LOW_HANGING_FRUIT]);
  const [third] = handOf(game, me.id, [LOW_ATTACK_IDS(game)[0].catalogId]);
  attackWith(game, third);
  assert.notEqual(game.pendingChoice?.kind, "combo-draft");
  assert.equal(game.setup.table.learnedCombos, "v1", "recorded, so the save rebuilds the same game");
});

test("Seeded matches: about one Breakthrough every two or three matches per player, one draft sheet per promotion, no Combo offered twice", () => {
  let breakthroughs = 0, promotions = 0, drafts = 0, repeats = 0, matches = 0;
  for (let seed = 1; seed <= 16; seed += 1) {
    const game = new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]] });
    game.run({ policy: difficultyPolicy("certified"), maxSteps: 20000 });
    matches += 1;
    const offered = new Set();
    for (const event of game.events) {
      if (event.type === "combo-breakthrough") breakthroughs += 1;
      if (event.type === "promotion") promotions += 1;
      if (event.type === "combo-draft") drafts += 1;
      if (event.type === "combo-draft" || event.type === "combo-breakthrough") for (const id of event.offers.filter((offer) => !(event.carried ?? []).includes(offer))) { if (offered.has(`${event.player}:${id}`)) repeats += 1; offered.add(`${event.player}:${id}`); }
    }
    for (const player of game.players) assert.ok(game.events.filter((event) => event.type === "combo-breakthrough" && event.player === player.id).length <= 1, `seed ${seed}: at most one Breakthrough a player`);
  }
  assert.equal(drafts, promotions, "one draft per promotion");
  assert.equal(repeats, 0, "no Combo offered to a player twice in a match");
  const perPlayerMatch = breakthroughs / (matches * 2);
  assert.ok(perPlayerMatch > 0.1 && perPlayerMatch < 0.7, `about one Breakthrough every two or three matches per player (measured ${perPlayerMatch.toFixed(2)})`);
});

test("A table that keeps Combo learning off drafts nothing and fills no meter", () => {
  const game = newGame(7, { learnedCombos: "off" });
  assert.equal(game.comboRules, null);
  const me = toPhase(game, "Yell");
  const [jab] = handOf(game, me.id, [JAB]);
  attackWith(game, jab);
  assert.equal(game.momentum(me), 0);
  assert.equal(game.setup.table.learnedCombos, "off", "recorded, so the save rebuilds the same game");
});

test("Computer opponents draft, discover and use Combos deterministically; seeded matches finish legally", () => {
  const play = (seed) => {
    const game = new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]] });
    game.run({ policy: difficultyPolicy("master"), maxSteps: 20000 });
    return game;
  };
  let drafts = 0, uses = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const game = play(seed);
    assert.notEqual(game.winner, null, `seed ${seed} finishes`);
    assert.deepEqual(game.checkInvariants(), []);
    drafts += game.events.filter((event) => event.type === "combo-learned").length;
    uses += game.events.filter((event) => event.type === "combo-activated").length;
    for (const player of game.players) assert.ok(game.knownCombos(player).length <= 2, "never more than 2 known");
    const again = play(seed);
    assert.deepEqual(again.events.filter((event) => event.type.startsWith("combo") || event.type === "momentum"), game.events.filter((event) => event.type.startsWith("combo") || event.type === "momentum"), `seed ${seed} replays move for move`);
  }
  assert.ok(drafts > 0, "computers learn Combos");
  assert.ok(uses > 0, "computers use Combos");
});

test("The mat reads Combo learning from the engine: Momentum meter, known Combos, the draft's title and its card faces", async () => {
  const { momentumMeter, knownCombos, comboLimit, choiceTitle, findInstance } = await import("../../app/mat/mat-view.ts");
  const game = newGame(11);
  const me = game.players[0];
  assert.deepEqual(momentumMeter(game, me), { value: 0, cap: 100, ready: false });
  game.slotLearnedCombo(me.id, data.byId.get(PERMIT_AND_ROUNDHOUSE));
  game.gainMomentum(me, 100, "test");
  assert.deepEqual(momentumMeter(game, me), { value: 100, cap: 100, ready: true }, "ready once it pays a known Combo's printed cost");
  assert.deepEqual(knownCombos(game, me).map((card) => card.catalogId), [PERMIT_AND_ROUNDHOUSE]);
  assert.equal(comboLimit(game), 2);
  game.offerComboDraft(me, game.comboSupply().slice(0, 3), "promotion");
  assert.equal(choiceTitle(game.pendingChoice), "Promotion: learn a Combo");
  assert.equal(findInstance(game, game.pendingChoice.options[0].cardId)?.subtype, "Learned Combo", "an offer shows as its card");
  // One sheet: the offers, the known Combos to forget (full), and the option each pick answers.
  const { draftSheet, standingOfferSheet } = await import("../../app/mat/mat-view.ts");
  const { fightLog } = await import("../../app/mat/fight-log.ts");
  game.resolveChoice({ optionId: game.pendingChoice.options[0].id });
  game.slotLearnedCombo(me.id, data.byId.get(LOW_HANGING_FRUIT));
  game.offerComboDraft(me, game.comboSupplyFor(me).slice(0, 3), "promotion");
  const sheet = draftSheet(game, game.pendingChoice);
  assert.equal(sheet.offers.length, 3);
  assert.deepEqual(sheet.forget.map((card) => card.catalogId), game.knownCombos(me).map((card) => card.catalogId));
  assert.equal(sheet.answer(sheet.offers[1].instanceId, null), null, "a full player must name the Combo it replaces");
  assert.equal(sheet.answer(sheet.offers[1].instanceId, sheet.forget[0].instanceId), `${sheet.offers[1].instanceId}|forget:${sheet.forget[0].instanceId}`);
  assert.deepEqual(sheet.decline, { label: "Keep my Combos", answer: "keep" });
  const quiet = newGame(5, {}, sure);
  const fighter = toPhase(quiet, "Yell");
  assert.equal(standingOfferSheet(quiet, quiet.getLegalActions(fighter.id)), null, "no chip without an offer");
  performLowLow(quiet, fighter);
  const standing = standingOfferSheet(quiet, quiet.getLegalActions(fighter.id));
  assert.equal(standing.offers[0].catalogId, LOW_HANGING_FRUIT);
  assert.deepEqual(standing.forget, []);
  assert.equal(standing.answer(standing.offers[0].instanceId, null).type, "answer-combo-offer");
  assert.equal(standing.decline.answer.decline, true);
  assert.match(fightLog(quiet, fighter.id).join("\n"), /Breakthrough! You find Low-Hanging Fruit: open the chip to learn it\./);
  const off = newGame(11, { learnedCombos: "off" });
  assert.equal(momentumMeter(off, off.players[0]), null, "no meter at a table without Combo learning");
});

test("Ascend has no Combo step: Combos come by Belt draft and Breakthrough; the Combo station is gone from both mats", async () => {
  const { ASCEND_STATIONS } = await import("../../app/mat/mat-view.ts");
  assert.deepEqual([...ASCEND_STATIONS], ["market", "belt"], "the Ascend desk is Buy, then Belt");
  for (const table of [{}, { learnedCombos: "v1" }, { learnedCombos: "off" }]) {
    const game = newGame(13, table);
    game.slotLearnedCombo(0, data.byId.get(PERMIT_AND_ROUNDHOUSE));
    assert.equal("comboDeck" in game, false, `no Combo Deck at a Second Printing table (${JSON.stringify(table)})`);
    const seat = toPhase(game, "Ascend");
    assert.equal(game.getLegalActions(seat.id).some((action) => ["learn-combo", "decline-combo"].includes(action.type)), false, "nothing to learn or pass on at Ascend");
  }

  const source = (file) => readFileSync(new URL(`../../app/${file}`, import.meta.url), "utf8");
  const table = tableMatSource();
  const phone = phoneMatSource();
  for (const [name, text] of [["table", table], ["phone", phone]]) {
    assert.doesNotMatch(text, /ComboStation|combo-station|"learn-combo"|"decline-combo"|comboOffered|offersCombosAtAscend/, `the ${name} mat has no Combo station`);
    assert.doesNotMatch(text, /view === "combo"|desk\("combo"\)/, `the ${name} mat's Ascend desk has no Combo step`);
  }
  assert.doesNotMatch(source("mat/mat-view.ts"), /offersCombosAtAscend|comboDeck|comboOffered/, "nothing reads the First Printing's Combo Deck");
  assert.match(table, /stations = ASCEND_STATIONS/, "the desk's steps are Buy, then Belt");
  assert.match(table, /<ComboChip game=\{game\} seat=\{seat\} onOpen=\{onOpenCombo\}/, "the table's fighter panel carries the Combos chip");
  assert.match(table, /onOpenCombo=\{game\.comboRules \? \(\) => setCombosSeat\(HUMAN\)/, "it opens Known Combos where the table learns Combos");
  // Design study W1-01: on a phone the Combos entry is one tap away in the strip's Stats sheet (the strip is one row).
  assert.match(phone, /mine=\{statsSeat === me\.id\} onCombos=\{\(\) => props\.open\.combos\(me\.id\)\}/, "the phone's Stats sheet opens Known Combos");
  assert.match(source("mat/phone-stat-glossary.tsx"), /onClick=\{\(\) => \{ onClose\(\); onCombos\(\); \}\}>Combos you know<\/button>/, "the sheet carries the Combos button");
  assert.match(phone, /onCombos=\{\(\) => props\.open\.combos\(me\.id\)\}/, "the phone chip opens Known Combos");
  assert.match(table, /<KnownCombosSheet game=\{game\} seat=\{game\.players\[combosSeat\]\}/, "Known Combos is one sheet for both mats");
  assert.match(phone, /stations\.map\(/, "the phone desk's tabs are the table's steps");
  assert.match(source("play/loadout-panel.tsx"), /<KnownCombos game=\{game\} seat=\{seat\} onInspect=\{onInspect\} \/>/, "the loadout shows the Combos a fighter knows");
  for (const css of ["mat/mat.css", "mat/match-hand.css", "mat/tablet-mat.css", "mat/phone-mat.css"]) assert.doesNotMatch(source(css), /\.(combo-station|ascend-combo|combo-limit|fighter-combo-launch)\b/, `${css} keeps no Combo station selectors`);
  assert.equal(existsSync(new URL("../../app/combo-requirement-text.ts", import.meta.url)), false, "the station's requirement line went with it");
});

test("The Combos chip reads live from the engine: known Combos of the rules' slots, Momentum of the rules' cap", async () => {
  const { comboChip, comboWindowText, promotionComboReward } = await import("../../app/mat/mat-view.ts");
  const game = newGame(21);
  const me = game.players[0];
  const { known, momentum, draft } = game.comboRules;
  assert.deepEqual(comboChip(game, me), { known: 0, slots: known.max, momentum: 0, cap: momentum.cap, text: `Combos 0/${known.max} · Momentum 0/${momentum.cap}`, label: `Known Combos: 0 of ${known.max} learned, Momentum 0 of ${momentum.cap}. Open the list.` });
  game.slotLearnedCombo(me.id, data.byId.get(PERMIT_AND_ROUNDHOUSE));
  game.gainMomentum(me, momentum.perHit * 2, "test");
  assert.equal(comboChip(game, me).text, `Combos 1/${known.max} · Momentum ${momentum.perHit * 2}/${momentum.cap}`);
  assert.equal(comboChip(game, me).text, "Combos 1/2 · Momentum 50/100", "the shipped rules: two slots, a meter of 100, 25 a Hit");
  // The Momentum a seeded match's own Hits and Blocks filled is what the chip reads.
  const played = newGame(22);
  for (let step = 0; step < 400 && played.winner === null && !played.players.some((seat) => played.momentum(seat) > 0); step += 1) {
    if (played.pendingChoice) played.resolveChoice(played.defaultChoice?.(played.pendingChoice) ?? { optionId: played.pendingChoice.options[0].id });
    else played.applyAction(played.defaultAction(played.getLegalActions(played.activePlayer)));
  }
  const filled = played.players.find((seat) => played.momentum(seat) > 0);
  assert.ok(filled, "a seeded match fills someone's Momentum");
  assert.equal(comboChip(played, filled).text, `Combos ${played.knownCombos(filled).length}/${known.max} · Momentum ${played.momentum(filled)}/${momentum.cap}`);
  // Known Combos names each one's window; a Belt Check names the draft as the promotion's reward.
  assert.equal(comboWindowText(game.knownCombos(me)[0]), "Your Yell");
  assert.equal(promotionComboReward(game), `Promotion: draft a Combo (choose 1 of ${draft.offers})`);
  const off = newGame(11, { learnedCombos: "off" });
  assert.equal(comboChip(off, off.players[0]), null, "no chip at a table without Combo learning");
  assert.equal(promotionComboReward(off), null);
});

test("The Momentum meter keeps out of the life bar's way on both mats", () => {
  const source = (file) => readFileSync(new URL(`../../app/${file}`, import.meta.url), "utf8");
  // The table's score bar styles its life bar as ".battle-hud-fighter > div", "i" and "i em" (app/mat/mat.css): a meter
  // built from those elements sat on top of the life bar, skewed and filled like a second HP bar.
  const meter = source("mat/mat-parts.tsx").match(/export function MomentumMeter[\s\S]*?\n}\n/)[0];
  assert.doesNotMatch(meter, /<(div|i|em)[\s>]/, "the meter is drawn without div, i or em elements");
  assert.match(source("mat/mat-momentum.css"), /\.battle-hud-fighter > \.mat-momentum \{[^}]*grid-row: 4/, "it is the score bar's own last row");
  // The phone strip's stats row clips (overflow hidden, no wrap): the meter is its own line, so statuses keep their room.
  const strip = phoneMatSource();
  const row = strip.slice(strip.indexOf('<div className="pm-hud-row">'), strip.indexOf("</div>", strip.indexOf('<div className="pm-hud-row">')));
  assert.doesNotMatch(row, /MomentumMeter/);
  assert.match(strip, /<MomentumMeter game=\{game\} seat=\{seat\} compact \/>/);
});
