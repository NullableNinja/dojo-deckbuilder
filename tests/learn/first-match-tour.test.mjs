// The first-match tour on the real engine (docs/spotlight-tutorial-plan.md §5.2). A small stand-in for the mat presses
// what each step lights, exactly as a player would (a first press stands a card up, a second plays it; the mat takes
// Hide and lets the computer move), and the tour runner follows the match's facts. The golden line, the off-script
// lines and a skip at every step must all reach the end of the match; the numbers the copy promises must be the
// match's own; every control the tour lights must exist on the mat; and the tutorial never offers Auto.
import baseTest from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EngineSession, autoAllowedFor } from "../../app/mat/engine-session.ts";
import { matPhase } from "../../app/mat/mat-view.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { NEEDS_THE_PLAYER } from "../../app/play/launch-queue.ts";
import { orientationSetup as setupFor } from "../../app/learn/orientation.ts";
import { matchOf } from "../../app/learn/tour/first-match.ts";
import { matTourFacts } from "../../app/learn/tour/mat-tour-facts.ts";
import { TourRunner } from "../../app/learn/tour/tour-runner.ts";
import { fileTour, readTours, startTour } from "../../app/learn/tour/tour-progress.ts";
import { ALL_TOURS, FIRST_MATCH_TOUR as TOUR_IN_FORCE } from "../../app/learn/tour/tours.ts";
import { fillText, guideFor, litTargets, placeholders, tourCards, tourHooks } from "../../app/learn/tour/tour-script.ts";
import { editionFor, withSwitch } from "../../app/play/edition-policy.ts";
import { withEdition } from "../../app/play/editions.ts";
import cardsJson from "../../app/data/cards.json" with { type: "json" };
import secondPrintingCards from "../../content/editions/second-printing/cards.json" with { type: "json" };
import { phoneMatSource, tableMatFiles, tableMatSource } from "../helpers/mat-source.mjs";

const fundamentals = JSON.parse(readFileSync(new URL("../../content/fundamentals.json", import.meta.url), "utf8"));
const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
/** The code that runs the first-match tour: none of it may name a guide (the rotation is data in the tour files). */
const TOUR_CODE = [...tableMatFiles().map((name) => `app/mat/${name}`), "app/learn/orientation-launch.ts", "app/learn/orientation.ts", "app/learn/tour/guided-tours.tsx", "app/learn/tour/first-match.ts", "app/learn/tour/mat-tour-facts.ts", "app/learn/tour/tour-runner.ts", "app/learn/tour/tour-script.ts", "app/learn/tour/use-tour.ts", "app/learn/tour/spotlight-overlay.tsx", "app/learn/tour/tour-notes.tsx", "app/learn/tour/spotlight-measure.ts", "app/learn/tour/tours.ts", "app/learn/tour/tour-starters.ts"];
const TRAINERS = ["Alice", "Bob", "The Dummy", "Formless"];

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

// Every first-match tour file runs the same checks: one per printing (app/learn/tour/tours.ts deals the one the edition policy
// names for Orientation Day; both share the id, so progress carries across the switch). The First Printing tour is not
// checked: its printing is retired (cut-over M12) and a new match naming no printing is dealt the Second Printing.
for (const FIRST_MATCH_TOUR of ALL_TOURS.filter((tour) => tour.id === "first-match" && matchOf(tour).edition !== "first-printing")) {
const FIRST_MATCH = matchOf(FIRST_MATCH_TOUR);
const ORIENTATION = { fighterId: FIRST_MATCH.fighterId, opponentId: FIRST_MATCH.opponent.catalogId, seed: FIRST_MATCH.seed, difficulty: FIRST_MATCH.difficulty, table: withEdition(FIRST_MATCH.table, FIRST_MATCH.edition) };
const orientationSetup = () => setupFor(FIRST_MATCH);
const test = (name, body) => baseTest(`${FIRST_MATCH.edition}: ${name}`, body);
/** The card the tour asks the player to buy, and the cards stacked for the next hand (not in the opening hand). */
const BUY = FIRST_MATCH_TOUR.steps.find((step) => step.id === "buy").targets.find((target) => target.card).card;
const NEXT_HAND = FIRST_MATCH.position.seats[0].deckTop ?? [];
/** A choice made in a modal as a card is thrown (Wild Swing on the Second Printing): the branch the copy asks for. */
const PRECOMMIT_PICK = /Focus/;

function memoryStore() {
  const data = new Map();
  const store = { writes: 0, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { store.writes += 1; data.set(key, String(value)); } };
  return store;
}

const num = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
const kindOf = (card) => num(card.stats?.["Attack Power"]) > 0 ? "attack" : num(card.stats?.Guard) > 0 ? "defense" : "other";
const HAND_PRIORITY = ["play-attack", "play-card", "practice", "bad-habit-focus"];

/** The tutorial match and a stand-in for the mat's view: which card stands up, whether the Ascend desk is open. */
function tutorialTable({ zone = "High" } = {}) {
  const session = new EngineSession({ mode: "quick-duel", seed: ORIENTATION.seed, fighters: [ORIENTATION.fighterId, ORIENTATION.opponentId], humanSeats: [0], rulesVersion: "test", table: ORIENTATION.table, difficulty: ORIENTATION.difficulty, event: { kind: "orientation" }, ...orientationSetup() });
  const game = session.game;
  const view = { standingCardId: null, deskOpen: false };
  const pending = () => (game.pendingChoice?.playerId === 0 ? game.pendingChoice : null);
  const answering = () => ["defense", "reaction", "reversal"].includes(pending()?.kind);
  /** What the mat does on its own: Hide for the player, the computer's moves, the desk opening on Ascend. */
  const settle = () => {
    for (let guard = 0; guard < 400 && !session.over; guard += 1) {
      const hide = session.legalFor(0).find((action) => action.type === "hide");
      if (hide && !pending()) { session.act(hide); continue; }
      if (!session.humanToAct()) { session.stepBots(); continue; }
      break;
    }
    const ascend = matPhase(game, 0) === "player-ascend" && game.phase === "Ascend";
    view.deskOpen = ascend;
    if (view.standingCardId && !game.players[0].hand.some((card) => card.instanceId === view.standingCardId)) view.standingCardId = null;
  };
  const commit = (card) => {
    if (answering()) return session.choose(card.instanceId);
    const actions = session.legalFor(0).filter((action) => action.cardId === card.instanceId);
    const action = HAND_PRIORITY.map((type) => actions.find((entry) => entry.type === type)).find(Boolean);
    return action ? session.act(action) : false;
  };
  const pressCard = (card) => {
    if (view.standingCardId !== card.instanceId) { view.standingCardId = card.instanceId; return true; }
    view.standingCardId = null;
    return commit(card);
  };
  const pass = () => session.legalFor(0).find((action) => action.type === "pass");
  /** Every control the mat shows now, by its data-tour hook, and what pressing it does. */
  const controls = () => {
    const phase = matPhase(game, 0);
    const me = game.players[0];
    const list = [];
    const add = (tour, run, card, value) => list.push({ tour, run, card: card?.catalogId, kind: card ? kindOf(card) : undefined, value });
    add("hud-self", null); add("hud-opponent", null);
    if (game.events.some((event) => event.type === "attack")) add("clash-result", null);
    if (pending()?.kind === "defense") add("incoming", null);
    if (phase === "player-initiate" && pass()) add("dock-to-yell", () => session.act(pass()));
    if (phase === "player-yell" && pass()) add("dock-to-ascend", () => session.act(pass()));
    if (phase === "player-ascend" && pass()) { add("dock-finish", () => session.act(pass())); if (view.deskOpen) add("desk-finish", () => session.act(pass())); }
    if (answering()) add("dock-decline", () => session.choose("pass"));
    // The dock's "Guard with …" commits a legal Defense straight from the hand (mat-parts dockButtons, id "guard").
    const guard = pending()?.kind === "defense" && !view.standingCardId ? me.hand.find((card) => pending().options.some((option) => option.id === card.instanceId)) : null;
    if (guard) add("dock-guard", () => session.choose(guard.instanceId), guard);
    // A zone (or any other dialog choice) is asked in a modal: nothing else on the mat can be pressed until it is made.
    if (pending()?.kind === "attack-zone") { add("choice-attack-zone", () => session.choose(zone)); return list; }
    // Each option of a sheet carries its own hook (mat-choice-dialog: data-tour="choice-option", its id as the value).
    if (pending()?.kind === "sp-precommit") { for (const option of pending().options) add("choice-option", () => session.choose(option.id), null, option.id); return list; }
    for (const card of me.hand) {
      add("hand-card", () => pressCard(card), card);
      if (card.instanceId === view.standingCardId) { add("standing-card", null, card); add("dock-use", () => pressCard(card), card); } // a press on the standing card reads it; the dock plays it
    }
    if (view.deskOpen) {
      add("desk-tab-belt", null);
      for (const card of game.market) {
        const buy = session.legalFor(0).find((action) => action.type === "purchase" && action.cardId === card.instanceId);
        if (buy) add("market-card", () => session.act(buy), card);
      }
    }
    return list;
  };
  const matches = (target, control) => control.tour === target.tour && (!target.card || control.card === target.card) && (!target.kind || control.kind === target.kind) && (!target.value || control.value === target.value);
  settle();
  return { session, game, view, settle, controls, matches, facts: () => matTourFacts(game, 0, view) };
}

/** A player who ignores the tour: the engine's own default for every decision. */
function playOn(table) {
  for (let guard = 0; guard < 3000 && !table.session.over; guard += 1) {
    const { session, game } = table;
    if (game.pendingChoice?.playerId === 0) session.choose(game.defaultChoice().optionId);
    else { const legal = session.legalFor(0); if (legal.length) session.act(game.defaultAction(legal)); }
    table.settle();
  }
}

/**
 * Plays the tour: explain steps press Next, do steps press the first lit control that is on the mat (or the one
 * `prefer` names for that step). Returns the steps seen and the facts at each. Fails if a step lights nothing reachable.
 */
function playTour(table, { prefer = {}, skipAt = null, store = memoryStore(), fold = false } = {}) {
  fileTour(FIRST_MATCH_TOUR.id, { status: "in-progress", version: FIRST_MATCH_TOUR.version, step: FIRST_MATCH_TOUR.steps[0].id }, store);
  const runner = new TourRunner(FIRST_MATCH_TOUR, store, { fold });
  const seen = [];
  for (let guard = 0; guard < 200; guard += 1) {
    const done = table.session.over;
    runner.settle(table.facts(), done);
    const view = runner.view(table.facts(), done);
    if (view.status === "ended" || view.status === "outro") break;
    const step = view.step;
    if (step.waiting) {
      table.settle();
      const after = runner.view(table.facts(), table.session.over);
      assert.ok(table.session.over || after.status !== "running" || after.step.id !== step.id || !after.step.waiting, `step ${step.id} waits on a state that cannot come (${JSON.stringify({ phase: table.facts().phase, pending: table.game.pendingChoice?.kind, who: table.game.pendingChoice?.playerId, active: table.game.activePlayer, legal: table.session.legalFor(0).map((a) => a.type) })})`);
      continue;
    }
    if (seen.at(-1)?.id !== step.id) seen.push({ id: step.id, kind: step.kind, text: step.text, lead: step.lead, number: step.number, total: step.total, facts: table.facts() });
    if (step.id === skipAt) { runner.skip(); break; }
    if (step.kind === "explain") { runner.next(table.facts(), table.session.over); continue; }
    const present = table.controls().filter((control) => control.run);
    const targets = step.targets.filter((target) => !target.look);
    const wanted = prefer[step.id] ? targets.filter((target) => target.tour === prefer[step.id]) : targets;
    const control = wanted.flatMap((target) => present.filter((entry) => table.matches(target, entry)))[0];
    assert.ok(control, `step ${step.id} lights nothing the player can press (on the mat: ${present.map((entry) => entry.tour).join(", ")})`);
    assert.ok(control.run() !== false, `pressing ${control.tour} for step ${step.id} did nothing`);
    table.settle();
  }
  return { seen, runner, store };
}

test("the tutorial table is the tour file's: Sensei Ducktape first, against an 8 HP Dummy that cannot block", () => {
  const { game } = tutorialTable();
  assert.equal(game.activePlayer, 0);
  assert.equal(game.players[0].character.catalogId, FIRST_MATCH.fighterId);
  assert.equal(game.players[1].character.name, "Crash Test Dummy");
  assert.equal(game.players[1].hp, FIRST_MATCH.opponent.hp);
  assert.equal(game.players[1].character.rulesText, "", "the Orientation Dummy has no powers");
  const dummyCards = [...game.players[1].hand, ...game.players[1].deck];
  assert.equal(dummyCards.filter((card) => num(card.stats?.Guard) > 0).length, 0, "no Defense cards in the Dummy's deck");
  const ids = game.players[0].hand.map((card) => card.catalogId);
  for (const card of tourCards(FIRST_MATCH_TOUR).filter((id) => id !== BUY && !NEXT_HAND.slice(0, 1).includes(id))) assert.ok(ids.includes(card), `${card} in the opening hand`);
  assert.ok(game.market.some((card) => card.catalogId === BUY), "the Market offers the card the tour asks for");
});

test("golden line: every step appears in order and the copy's numbers are the match's own", () => {
  const table = tutorialTable();
  const { seen, runner, store } = playTour(table);
  assert.deepEqual(seen.map((step) => step.id), ["welcome", "initiate", "choose-card", "throw-card", "damage", "wild-swing", "practice", "to-ascend", "buy", "belt", "finish-turn", "defend", "counter"]);
  const at = (id) => seen.find((step) => step.id === id);
  assert.equal(at("damage").facts.lastAttack.damage, FIRST_MATCH.expect.firstHit);
  assert.match(at("damage").text, new RegExp(`= ${FIRST_MATCH.expect.firstHit} damage`));
  assert.equal(at("wild-swing").facts.hp.them, FIRST_MATCH.opponent.hp - FIRST_MATCH.expect.firstHit);
  assert.equal(at("buy").facts.focus, FIRST_MATCH.expect.firstAscendFocus);
  assert.match(at("buy").text, new RegExp(`You have ${FIRST_MATCH.expect.firstAscendFocus} Focus`));
  const attacks = table.game.events.filter((event) => event.type === "attack");
  assert.equal(attacks[1].damage, FIRST_MATCH.expect.wildSwing);
  assert.equal(attacks.find((event) => event.defender === 0).damage, FIRST_MATCH.expect.blocked, "High Guard blocks the Jab");
  assert.equal(table.game.winner, 0, "the counter knocks the Dummy out");
  assert.equal(runner.outcome, "completed");
  assert.deepEqual(readTours(store)["first-match"], { status: "completed", version: FIRST_MATCH_TOUR.version });
  assert.equal(seen.at(-1).number, 13);
  assert.equal(seen.at(-1).total, 13);
});

test("Wild Swing coaches each current action without changing the saved step or its count", () => {
  const table = tutorialTable();
  const { seen } = playTour(table);
  const facts = seen.find((step) => step.id === "wild-swing").facts;
  const wildSwing = FIRST_MATCH_TOUR.steps.find((step) => step.id === "wild-swing").targets.find((target) => target.tour === "standing-card").card;
  const store = memoryStore();
  startTour(FIRST_MATCH_TOUR, store);
  const runner = new TourRunner(FIRST_MATCH_TOUR, store);
  runner.index = FIRST_MATCH_TOUR.steps.findIndex((step) => step.id === "wild-swing");
  const states = [
    [{ standingCard: null, pendingKind: null }, "Select Wild Swing", "hand-card"],
    [{ standingCard: wildSwing, pendingKind: null }, "Play Wild Swing", "standing-card"],
    [{ standingCard: null, pendingKind: "sp-precommit" }, "Choose Wild Swing’s bonus", "choice-option"],
    [{ standingCard: null, pendingKind: "attack-zone" }, "Pick Wild Swing’s zone", "choice-attack-zone"],
  ];
  for (const [state, title, target] of states) {
    runner.settle({ ...facts, ...state }, false);
    const { step } = runner.view({ ...facts, ...state }, false);
    assert.equal(step.title, title);
    assert.ok(step.targets.some((entry) => entry.tour === target));
    assert.equal(step.number, 6);
    assert.equal(step.total, 13);
    assert.equal(readTours(store)["first-match"].step, "wild-swing");
  }
});

test("the guides are The Fundamentals' trainers, taking turns run by run with their own words; Coach Karen is gone and no code names a guide", () => {
  const names = FIRST_MATCH_TOUR.guides.map((guide) => guide.name);
  assert.deepEqual(names, TRAINERS);
  assert.ok(!JSON.stringify(FIRST_MATCH_TOUR).includes("Karen"), "the tutorial's guide is not Coach Karen");
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((run) => guideFor(FIRST_MATCH_TOUR, run).name), [...TRAINERS, ...TRAINERS.slice(0, 2)]);
  const examiners = new Set(fundamentals.examiners.map((examiner) => examiner.name));
  for (const guide of FIRST_MATCH_TOUR.guides) {
    assert.ok(examiners.has(guide.art ?? guide.name), `${guide.name}'s portrait is an examiner's (app/mat/examiner-actors.ts)`);
    assert.ok(guide.say?.welcome && guide.say?.counter && guide.say?.["finish-it"] && guide.outro, `${guide.name} has their own first step, both endings and closing note`);
  }
  const code = TOUR_CODE.map(source).join("\n");
  for (const name of names) assert.doesNotMatch(code, new RegExp(`"${name}"`), `no code names ${name}: the rotation is data`);
  assert.doesNotMatch(code, /Karen/, "no tour code names Coach Karen");
});

test("each run brings the next trainer, who welcomes and finishes in their own words with the match's numbers", () => {
  const store = memoryStore();
  for (const [index, name] of TRAINERS.entries()) {
    assert.equal(startTour(FIRST_MATCH_TOUR, store), index + 1, "Orientation Day counts its runs (launchOrientation starts the tour)");
    const { seen, runner } = playTour(tutorialTable(), { store });
    const guide = runner.guide;
    assert.equal(guide.name, name);
    assert.equal(seen[0].text, fillText(guide.say.welcome, seen[0].facts));
    assert.match(seen[0].text, new RegExp(`${FIRST_MATCH.opponent.hp}\\b`), "the welcome names the Dummy's HP");
    assert.doesNotMatch(seen[0].text, /\{/, "every placeholder is filled");
    assert.equal(seen.at(-1).id, "counter");
    assert.equal(seen.at(-1).text, guide.say.counter);
    assert.equal(runner.outcome, "completed");
  }
  assert.equal(readTours(store)["first-match"].runs, TRAINERS.length);
});

test("off-script: taking the hit costs what the copy says, and step 14 finishes the match", () => {
  const table = tutorialTable();
  const { seen, runner } = playTour(table, { prefer: { defend: "dock-decline" } });
  assert.deepEqual(seen.slice(-2).map((step) => step.id), ["defend", "finish-it"]);
  assert.equal(table.game.players[0].hp, table.game.players[0].maxHp - FIRST_MATCH.expect.takeTheHit);
  assert.equal(table.game.winner, 0);
  assert.equal(runner.outcome, "completed");
});

test("finish it lights Start attacking in Initiate and only Attacks once Yell starts, never a card that cannot be played yet", () => {
  const table = tutorialTable();
  const step = FIRST_MATCH_TOUR.steps.find((entry) => entry.id === "finish-it");
  const lit = (facts) => litTargets(step, facts).map((target) => target.tour);
  assert.deepEqual(lit({ ...table.facts(), phase: "player-initiate" }), ["dock-to-yell", "choice-attack-zone"]);
  assert.deepEqual(lit({ ...table.facts(), phase: "player-yell" }), ["hand-card", "standing-card", "dock-use", "choice-attack-zone"]);
});

test("every line reads Step n of 13 to its last step, whichever ending the player takes", () => {
  for (const prefer of [{}, { defend: "dock-decline" }]) {
    const { seen } = playTour(tutorialTable(), { prefer });
    assert.ok(seen.every((step) => step.total === 13), `totals ${seen.map((step) => step.total).join(",")}`);
    assert.deepEqual(seen.map((step) => step.number), seen.map((_, index) => index + 1));
  }
});

test("off-script: declining the Reversal moves on to finishing the match", () => {
  const table = tutorialTable();
  const { seen, runner } = playTour(table, { prefer: { counter: "dock-decline" } });
  assert.deepEqual(seen.slice(-3).map((step) => step.id), ["defend", "counter", "finish-it"]);
  assert.deepEqual(seen.slice(-2).map((step) => `${step.number} of ${step.total}`), ["13 of 13", "13 of 13"], "both endings share the last slot");
  assert.equal(table.game.winner, 0);
  assert.equal(runner.outcome, "completed");
});

for (const zone of ["High", "Mid", "Low"]) {
  test(`off-script: Wild Swing thrown ${zone} lands for the same damage and the tour carries on`, () => {
    const table = tutorialTable({ zone });
    const { runner } = playTour(table);
    const swing = table.game.events.filter((event) => event.type === "attack")[1];
    assert.equal(swing.zone, zone);
    assert.equal(swing.damage, FIRST_MATCH.expect.wildSwing);
    assert.equal(runner.outcome, "completed");
  });
}

for (const step of FIRST_MATCH_TOUR.steps) {
  test(`skip at "${step.id}": the tour is filed as skipped and the match still finishes`, () => {
    const table = tutorialTable();
    // "Finish it" follows taking the hit; every other step is on the golden line.
    const prefer = step.id === "finish-it" ? { defend: "dock-decline" } : {};
    const { runner, store } = playTour(table, { skipAt: step.id, prefer });
    assert.equal(runner.outcome, "skipped");
    assert.equal(readTours(store)["first-match"].status, "skipped");
    playOn(table);
    assert.ok(table.session.over, "the match reaches its end without the tour");
  });
}

test("pause, play on alone, resume: the tour catches up with the match instead of asking for what is done", () => {
  const table = tutorialTable();
  const store = memoryStore();
  fileTour(FIRST_MATCH_TOUR.id, { status: "in-progress", version: 1, step: "welcome" }, store);
  const runner = new TourRunner(FIRST_MATCH_TOUR, store);
  runner.settle(table.facts(), false);
  runner.pause();
  assert.equal(runner.view(table.facts(), false).status, "paused");
  // The player carries on alone: Start attacking (on to Yell), then both Attacks.
  const { session, game } = table;
  session.act(session.legalFor(0).find((action) => action.type === "pass"));
  table.settle();
  for (const id of ["DDB-STA-CORE-004", "DDB-STA-CORE-011"]) {
    const card = game.players[0].hand.find((entry) => entry.catalogId === id);
    session.act(session.legalFor(0).find((action) => action.type === "play-attack" && action.cardId === card.instanceId));
    for (let ask = 0; ask < 3 && game.pendingChoice?.playerId === 0; ask += 1) {
      if (game.pendingChoice.kind === "attack-zone") session.choose("Mid");
      else if (game.pendingChoice.kind === "sp-precommit") session.choose(game.pendingChoice.options.find((option) => PRECOMMIT_PICK.test(option.label)).id);
      else break;
    }
    table.settle();
  }
  runner.settle(table.facts(), false);
  runner.resume();
  const view = runner.view(table.facts(), false);
  assert.equal(view.status, "running");
  assert.equal(view.step.id, "practice", "welcome, Initiate, both Attacks and the damage lesson are behind the player");
  assert.equal(readTours(store)["first-match"].step, "practice", "the step is saved, so leaving and coming back resumes here");
  const again = new TourRunner(FIRST_MATCH_TOUR, store);
  assert.equal(again.view(table.facts(), false).step.id, "practice", "a fresh mat resumes at the saved step");
});

test("progress is saved once per step, however often the mat re-renders", () => {
  const table = tutorialTable();
  const store = memoryStore();
  fileTour(FIRST_MATCH_TOUR.id, { status: "in-progress", version: 1, step: "welcome" }, store);
  const before = store.writes;
  const runner = new TourRunner(FIRST_MATCH_TOUR, store);
  for (let render = 0; render < 50; render += 1) runner.settle(table.facts(), false);
  assert.equal(store.writes, before, "nothing changed, nothing written");
  runner.next(table.facts(), false);
  for (let render = 0; render < 50; render += 1) runner.settle(table.facts(), false);
  assert.equal(store.writes, before + 1, "one write for the move to the next step");
  runner.skip(); runner.skip(); runner.finish();
  assert.equal(store.writes, before + 2, "ending is filed once");
});

test("a tour that was never started, or is finished, does not run", () => {
  const table = tutorialTable();
  assert.equal(new TourRunner(FIRST_MATCH_TOUR, memoryStore()).view(table.facts(), false).status, "ended");
  const store = memoryStore();
  fileTour(FIRST_MATCH_TOUR.id, { status: "completed", version: 1 }, store);
  assert.equal(new TourRunner(FIRST_MATCH_TOUR, store).view(table.facts(), false).status, "ended");
});

test("no Auto in the tutorial (decision 249), even on a resumed save", () => {
  const setup = matSetup({ fighterId: ORIENTATION.fighterId, opponentId: ORIENTATION.opponentId, seed: ORIENTATION.seed, table: ORIENTATION.table, difficulty: ORIENTATION.difficulty, event: { kind: "orientation" }, auto: NEEDS_THE_PLAYER, ...orientationSetup() }, { rulesVersion: "test", table: {}, difficulty: "student" });
  assert.deepEqual(setup.auto, { allowed: false });
  assert.equal(autoAllowedFor(setup), false);
  const session = new EngineSession(setup);
  assert.equal(session.canAuto(0), false);
  const restored = EngineSession.restore(session.save());
  assert.equal(restored.canAuto(0), false);
});

test("the cards the tour names exist in the printing Orientation Day deals", () => {
  assert.equal(editionFor("orientation", undefined, withSwitch(FIRST_MATCH.edition === "second-printing")), FIRST_MATCH.edition, "a Second Printing first match is a second tour file, not a code change");
  assert.equal(TOUR_IN_FORCE === FIRST_MATCH_TOUR, editionFor("orientation") === FIRST_MATCH.edition, "the tour in force is the printing Orientation Day deals today");
  const catalog = new Set((FIRST_MATCH.edition === "second-printing" ? secondPrintingCards : cardsJson).cards.map((card) => card.catalogId));
  const named = [...tourCards(FIRST_MATCH_TOUR), FIRST_MATCH.fighterId, ...FIRST_MATCH.position.seats.flatMap((seat) => [...(seat.hand ?? []), ...(seat.deckTop ?? []), ...(seat.remove ?? [])])];
  for (const id of named) assert.ok(catalog.has(id), `${id} is a ${FIRST_MATCH.edition} card`);
});

test("every fact the copy fills in is one the mat provides", () => {
  const facts = tutorialTable().facts();
  facts.lastAttack = { card: 2, atk: 2, def: 1, damage: 3, power: 4 };
  const get = (path) => path.split(".").reduce((value, key) => value?.[key], facts);
  for (const path of placeholders(FIRST_MATCH_TOUR)) assert.notEqual(get(path), undefined, `{${path}}`);
});

test("every control the tour lights has its data-tour hook on the mat (phone and table layouts)", () => {
  const sources = [phoneMatSource(), tableMatSource()].join("\n");
  const literal = new Set([...sources.matchAll(/data-tour="([^"]+)"/g), ...sources.matchAll(/tourCard\("([^"]+)"/g), ...sources.matchAll(/"(hud-self|hud-opponent)"/g)].flatMap((match) => match[1].split(" ")));
  const dockIds = [...readFileSync(new URL("../../app/mat/mat-parts.tsx", import.meta.url), "utf8").matchAll(/buttons\.push\(\{ id: "([^"]+)"/g)].map((match) => `dock-${match[1]}`);
  assert.match(sources, /data-tour=\{`dock-\$\{button\.id\}`\}/);
  assert.match(sources, /data-tour=\{`desk-tab-\$\{(?:tab\.view|station)\}`\}/);
  assert.match(sources, /data-tour=\{`choice-\$\{pending\.kind\}`\}/);
  const families = [...dockIds, "desk-tab-market", "desk-tab-belt", "choice-attack-zone", "choice-sp-precommit"];
  const known = new Set([...literal, ...families]);
  for (const hook of tourHooks(FIRST_MATCH_TOUR)) assert.ok(known.has(hook), `the mat renders data-tour="${hook}"`);
});

test("the mat's coach strip folds each lesson into the next thing to do: no Next to press, and every lesson still read", () => {
  // Lead's brief (L15, Dec 22): the player does the thing instead of pressing Next. welcome, damage and belt read as the
  // lead-in of initiate, wild-swing and finish-turn; the main line is ten steps, all of them done by tapping the lit control.
  const table = tutorialTable();
  const { seen, runner } = playTour(table, { fold: true });
  assert.deepEqual(seen.map((step) => step.id), ["initiate", "choose-card", "throw-card", "wild-swing", "practice", "to-ascend", "buy", "finish-turn", "defend", "counter"]);
  assert.ok(seen.every((step) => step.kind === "do"), "no explain step waits for Next");
  assert.deepEqual(seen.map((step) => `${step.number} of ${step.total}`), seen.map((_, index) => `${index + 1} of 10`));
  const lead = (id) => seen.find((step) => step.id === id).lead;
  const explain = (id) => FIRST_MATCH_TOUR.steps.find((step) => step.id === id);
  assert.equal(lead("initiate"), fillText(runner.guide.say.welcome, seen[0].facts), "the guide's welcome, in their own words");
  assert.match(lead("wild-swing"), new RegExp(`= ${FIRST_MATCH.expect.firstHit} damage`), "how damage works, with the match's numbers");
  assert.equal(lead("finish-turn"), fillText(explain("belt").text, seen.find((step) => step.id === "finish-turn").facts), "Belts and XP");
  assert.equal(seen.filter((step) => step.lead).length, 3, "the three lessons, each once");
  assert.equal(table.game.winner, 0);
  assert.equal(runner.outcome, "completed");
});

test("folded, a lesson whose next step is not on offer still waits for Next, so nothing is skipped unread", () => {
  const table = tutorialTable();
  const store = memoryStore();
  startTour(FIRST_MATCH_TOUR, store);
  const runner = new TourRunner(FIRST_MATCH_TOUR, store, { fold: true });
  const facts = { ...table.facts(), phase: "player-yell" }; // Initiate already passed: the welcome has nothing to lead into
  runner.settle(facts, false);
  const { step } = runner.view(facts, false);
  assert.equal(step.id, "welcome");
  assert.equal(step.kind, "explain");
  assert.equal(step.number, 1, "a lesson read alone takes the place of the step it would lead into");
});

test("every do step has a brief of one short line: the coach strip's action, so a step's words never have to be opened to act", () => {
  for (const step of FIRST_MATCH_TOUR.steps.filter((entry) => entry.advance !== "next")) assert.ok(step.brief && step.brief.length <= 60, `${step.id}: a brief of one short line`);
});

test("every step that lights a standing card has a brief, so a note folded beside the card still says what to press", () => {
  const lightsStanding = FIRST_MATCH_TOUR.steps.filter((step) => step.targets.some((target) => target.tour === "standing-card"));
  assert.ok(lightsStanding.length >= 5);
  for (const step of lightsStanding) assert.ok(step.brief && step.brief.length <= 60, `${step.id}: a brief of one short line`);
});

}

baseTest("Orientation Day's mat shows the coach strip and folds its lessons; the strip keeps Pause, Skip tour, More and the live step", () => {
  assert.match(tableMatSource(), /useTour\(\{[^}]*fold: true,/, "the mat folds explain steps into the next thing to do");
  assert.match(tableMatSource(), /<SpotlightTour [\s\S]*? coach=\{\(\) => shellRef\.current\?\.querySelector\("\.pm-dock-row, \.pm-dock-buttons, \.qd-pill-primary"\)/, "the strip stands on the dock's buttons");
  const overlay = source("app/learn/tour/spotlight-overlay.tsx"), notes = source("app/learn/tour/tour-notes.tsx");
  assert.match(overlay, /\{coach \? <CoachStrip \{\.\.\.note\} \/> : <GuideNote /);
  assert.match(overlay, /<p className="sr-only" role="status" aria-live="polite">\{announcement\}<\/p>/, "each step, its lesson included, is read out");
  assert.match(overlay, /if \(event\.key !== "Escape"\) return;[\s\S]*latest\.current\.onPause\(\);/, "Escape still lets go of the page");
  assert.match(notes, /aria-expanded=\{expanded\} aria-controls=\{ids\.textId\}[^\n]*?>\{expanded \? "Less" : "More"\}/);
  assert.match(notes, /<p id=\{ids\.textId\} className=\{expanded \? "tour-coach-words" : "sr-only"\}>\{words\}<\/p>/, "the lit control is described by every word");
  assert.match(source("app/learn/tour/spotlight.css"), /\.tour-coach-head, \.tour-coach-actions \{[^}]*min-height: 44px;/, "44px controls");
});

baseTest("both printings' Orientation Day files have the same trainers in the same words, so a switch of printing keeps the voice", () => {
  const files = ALL_TOURS.filter((tour) => tour.id === "first-match");
  assert.equal(files.length, 2, "one first-match tour file per printing");
  assert.deepEqual(files[1].guides, files[0].guides);
  for (const guide of files[0].guides) for (const id of Object.keys(guide.say)) {
    assert.equal(files[0].steps.find((step) => step.id === id)?.text, files[1].steps.find((step) => step.id === id)?.text, `${guide.name} speaks for "${id}", which says the same in both printings`);
  }
});

baseTest("every tour guide's name fits on a phone without breaking inside a word (\"Formless\" once read FORMLES / S)", () => {
  const css = source("app/learn/tour/spotlight.css");
  const name = css.match(/\.tour-guide-name \{[^}]*font: 700 (\d+(?:\.\d+)?)px\/[^;]+;[^}]*letter-spacing: ([\d.]+)em/);
  const bleed = css.match(/\.tour-guide-wrap \{[^}]*margin-inline: -(\d+)px/);
  const phoneColumn = css.match(/@media \(max-width: 720px\) \{\s*\.tour-note \{ grid-template-columns: (\d+)px/);
  assert.ok(name && bleed && phoneColumn, "the guide name's font, the wrap's bleed and the phone column are where this test reads them");
  const [size, spacing] = [Number(name[1]), Number(name[2])];
  const room = Number(phoneColumn[1]) + 2 * Number(bleed[1]);
  const MONO_ADVANCE = 0.6; // SFMono, Liberation Mono: 0.6em a character (Consolas is narrower)
  const words = ALL_TOURS.flatMap((tour) => tour.guides.flatMap((guide) => guide.name.split(" ")));
  for (const word of words) {
    const width = word.length * size * (MONO_ADVANCE + spacing);
    assert.ok(width <= room, `"${word}" needs ${width.toFixed(1)}px; the name has ${room}px on a phone`);
  }
});
