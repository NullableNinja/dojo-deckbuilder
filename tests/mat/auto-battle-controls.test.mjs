// The mat's side of Auto battle (app/mat/auto-battle-controls.ts, docs/auto-battle-plan.md §3.5-§3.8, §3.11): handing the
// seat over and back through the session, the card Auto is about to play (previewed on a copy, never moving the real
// table), the pace at each speed, the per-player style and per-viewer speed memory, the fight log's Auto marks, the
// Merit split words and the "finished" card's facts.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { fightLogEntries } from "../../app/mat/fight-log.ts";
import {
  AUTO_BEAT_MS, autoAllowed, autoFightLog, autoNextCard, autoStyleOf, autoWait, eventCounts, handToAuto, holderAt,
  meritRate, meritSplitWords, personToAct, readAutoSpeed, readAutoStyle, skipToResult, stepPaced, switchNow, switchesFromControl,
  takeSeatBack, turnSplitOf, writeAutoSpeed, writeAutoStyle,
} from "../../app/mat/auto-battle-controls.ts";
import { finishedFacts, finishedSummary } from "../../app/mat/auto-finished-facts.ts";
import { BOT_THINK_MS } from "../../app/mat/pose-sequence.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const TABLE = { tempo: true, locations: true, balancedMarket: true };
const setup = (seed, extra = {}) => ({ mode: "quick-duel", seed, fighters: [fighters[2], fighters[9]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", table: TABLE, ...extra });

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const brokenStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };

/** Play the person's seat with the engine's default until the game waits on seat 0 to decide. */
function untilSeatZeroDecides(session) {
  for (let guard = 0; guard < 400 && !session.over && session.waitingOn() !== 0; guard += 1) session.stepBots({ maxSteps: 1 });
}

test("the seat goes to Auto and back through the session, and only where Auto is allowed", () => {
  const session = new EngineSession(setup(11));
  assert.equal(autoAllowed(session, 0), true);
  assert.equal(autoAllowed(session, 1), false, "never the computer's seat");
  assert.equal(autoStyleOf(session, 0), null);
  assert.ok(handToAuto(session, 0, "offensive"));
  assert.equal(autoStyleOf(session, 0)?.name, "Offensive");
  assert.ok(takeSeatBack(session, 0));
  assert.equal(autoStyleOf(session, 0), null);
  const lesson = new EngineSession(setup(11, { event: { kind: "kata" } }));
  assert.equal(autoAllowed(lesson, 0), false, "a puzzle needs its player");
  assert.equal(handToAuto(lesson, 0, "balanced"), false);
  const older = { game: session.game, decisions: [], over: false, waitingOn: () => 0, stepBots: () => [] };
  assert.equal(autoAllowed(older, 0), false, "a session without seat controllers offers no Auto");
});

test("the card that stands up is the card Auto then plays, and previewing never moves the table", () => {
  let checked = 0;
  for (const seed of [3, 17, 29]) {
    const session = new EngineSession(setup(seed));
    handToAuto(session, 0, "balanced");
    for (let step = 0; step < 120 && !session.over; step += 1) {
      untilSeatZeroDecides(session);
      if (session.over) break;
      const before = JSON.stringify({ rng: session.game.rng?.state, events: session.game.events.length, decisions: session.decisions.length });
      const pick = autoNextCard(session, 0);
      assert.equal(JSON.stringify({ rng: session.game.rng?.state, events: session.game.events.length, decisions: session.decisions.length }), before);
      const index = session.decisions.length;
      stepPaced(session);
      const decision = session.decisions[index];
      if (!pick || !decision) continue;
      const played = decision.kind === "choice" ? decision.optionId : decision.action.cardId;
      assert.equal(played, pick, `seed ${seed}, decision ${index}`);
      checked += 1;
    }
  }
  assert.ok(checked > 10, `previews checked: ${checked}`);
});

test("no card stands up while a person holds the seat", () => {
  const session = new EngineSession(setup(5));
  untilSeatZeroDecides(session);
  assert.equal(autoNextCard(session, 0), null);
  assert.ok(personToAct(session, 0));
});

test("Skip to result plays the match out, and the split counts Auto's turns", () => {
  const session = new EngineSession(setup(9));
  handToAuto(session, 0, "tempo");
  assert.ok(skipToResult(session));
  assert.notEqual(session.game.winner, null);
  const split = turnSplitOf(session, 0);
  assert.ok(split.turns > 0);
  assert.equal(split.autoTurns, split.turns);
  const facts = finishedFacts(session.game, 0, { eligible: true, merit: 180, lines: [{ id: "auto-share", turns: split.turns, autoTurns: split.autoTurns, rate: 0.75 }] });
  assert.equal(facts.won, session.game.winner === 0);
  assert.equal(facts.round, session.game.round);
  assert.equal(facts.merit, 180);
  assert.equal(facts.split, `Auto played ${split.turns} of ${split.turns} turns: bonus pay used up for today, still earning Merit`);
  assert.match(finishedSummary(facts), /^(Won|Lost) in round \d+, \d+ of \d+ HP left, 180 Merit\.$/);
  assert.equal(finishedFacts(session.game, 0, null).merit, null);
});

test("the Merit split reads as the plan words it: full Merit on full pay, never a percentage past it (lead, Dec 22)", () => {
  assert.equal(meritSplitWords({ turns: 8, autoTurns: 6 }, 1), "Auto played 6 of 8 turns: full Merit");
  assert.equal(meritSplitWords({ turns: 1, autoTurns: 1 }, 1), "Auto played 1 of 1 turn: full Merit");
  assert.equal(meritSplitWords({ turns: 8, autoTurns: 6 }), "Auto played 6 of 8 turns: bonus pay used up for today, still earning Merit");
  assert.equal(meritSplitWords({ turns: 8, autoTurns: 4 }), "Auto played 4 of 8 turns: bonus pay used up for today, still earning Merit");
  assert.equal(meritSplitWords({ turns: 8, autoTurns: 8 }), "Auto played 8 of 8 turns: bonus pay used up for today, still earning Merit");
  assert.equal(meritSplitWords({ turns: 1, autoTurns: 1 }), "Auto played 1 of 1 turn: bonus pay used up for today, still earning Merit");
  assert.equal(meritSplitWords({ turns: 8, autoTurns: 0 }), null);
  assert.equal(meritSplitWords({ turns: 8, autoTurns: 6, rate: 0.8125 }), "Auto played 6 of 8 turns: bonus pay used up for today, still earning Merit");
  assert.equal(meritRate({ turns: 8, autoTurns: 2 }), 0.9375);
});

test("Auto's pace: a whole beat for its own move, the opponent's floor otherwise, every wait divided by the speed", () => {
  assert.equal(autoWait({ speed: 1, beatLeft: 0, gap: 250, autoToAct: true }), AUTO_BEAT_MS);
  assert.equal(autoWait({ speed: 2, beatLeft: 0, gap: 250, autoToAct: true }), AUTO_BEAT_MS / 2);
  assert.equal(autoWait({ speed: 4, beatLeft: 0, gap: 250, autoToAct: false }), Math.round(BOT_THINK_MS / 4), "the mat's own quiet-step think, at 4x");
  assert.equal(autoWait({ speed: 1, beatLeft: 1400, gap: 250, autoToAct: true }), 1650, "a hit on screen is seen whole first");
  assert.equal(autoWait({ speed: 4, beatLeft: 300, gap: 250, autoToAct: true }), 363);
});

test("the speed is remembered per viewer and the style per player, and blocked storage is harmless", () => {
  const storage = memoryStorage();
  assert.equal(readAutoSpeed(storage), 1);
  writeAutoSpeed(4, storage);
  assert.equal(readAutoSpeed(storage), 4);
  storage.setItem("paper-fu:auto-speed", "3");
  assert.equal(readAutoSpeed(storage), 1, "only 1x, 2x and 4x");
  assert.equal(readAutoStyle("p1", storage).id, "balanced", "the styles file's default");
  writeAutoStyle("p1", "combo-hunter", storage);
  writeAutoStyle("p2", "defensive", storage);
  assert.equal(readAutoStyle("p1", storage).id, "combo-hunter");
  assert.equal(readAutoStyle("p2", storage).id, "defensive");
  storage.setItem("paper-fu:auto-style:p3", "retired-style");
  assert.equal(readAutoStyle("p3", storage).id, "balanced", "a style no longer on file falls back to the default");
  assert.equal(readAutoSpeed(brokenStorage), 1);
  assert.equal(readAutoStyle("p1", brokenStorage).id, "balanced");
  assert.doesNotThrow(() => { writeAutoSpeed(2, brokenStorage); writeAutoStyle("p1", "tempo", brokenStorage); });
});

test("the fight log marks Auto's plays and notes each change of hands", () => {
  const entries = [
    { at: 9, line: "Computer hits You with Jab for 2.", seats: [1] },
    { at: 7, line: "You buy Guard Up for 2 Focus.", seats: [0] },
    { at: 5, line: "You hit Computer with Kick for 3.", seats: [0] },
    { at: 2, line: "You buy Jab for 1 Focus.", seats: [0] },
  ];
  const switches = [{ event: 4, seat: 0, controller: { kind: "auto", style: "offensive" } }, { event: 8, seat: 0, controller: { kind: "person" } }];
  const lines = autoFightLog(entries, switches, 0);
  assert.deepEqual(lines.map((line) => [line.line, line.auto, line.kind]), [
    ["Computer hits You with Jab for 2.", false, "play"],
    ["You took your seat back.", false, "switch"],
    ["You buy Guard Up for 2 Focus.", true, "play"],
    ["You hit Computer with Kick for 3.", true, "play"],
    ["Auto took your seat (Offensive).", true, "switch"],
    ["You buy Jab for 1 Focus.", false, "play"],
  ]);
  assert.equal(holderAt(switches, 0, 3).kind, "person");
  assert.equal(holderAt(switches, 0, 4).kind, "auto");
});

test("a live match's log and a restored save's log mark the same plays", () => {
  const session = new EngineSession(setup(23));
  for (let step = 0; step < 30 && !session.over; step += 1) session.stepBots({ maxSteps: 1 });
  untilSeatZeroDecides(session);
  const switches = [];
  handToAuto(session, 0, "defensive");
  switches.push(switchNow(session, 0, { kind: "auto", style: "defensive" }));
  for (let step = 0; step < 40 && !session.over; step += 1) stepPaced(session);
  if (!session.over) { untilSeatZeroDecides(session); takeSeatBack(session, 0); switches.push(switchNow(session, 0, { kind: "person" })); }
  const live = autoFightLog(fightLogEntries(session.game, 0, 400), switches, 0);
  assert.ok(live.some((line) => line.auto && line.kind === "play"), "Auto made plays");

  const saved = JSON.parse(JSON.stringify(session.save()));
  const restored = EngineSession.restore(saved);
  const counts = eventCounts(saved, EngineSession.restore({ ...saved, decisions: [] }));
  assert.equal(counts.length, saved.decisions.length + 1);
  const fromSave = autoFightLog(fightLogEntries(restored.game, 0, 400), switchesFromControl(saved.control, counts), 0);
  assert.deepEqual(fromSave.map((line) => [line.line, line.auto]), live.map((line) => [line.line, line.auto]));
});
