// Seat controllers (docs/auto-battle-plan.md §3.1-§3.2, §3.5): a person's seat can be handed to Auto and taken back at
// any decision, mid-window included, without touching the game or its RNG; the log of who played when is saved with
// the match and replays exactly; "start this bout over" is the same match from the first bell.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession, autoAllowedFor } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { coachedPolicy, difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { controllerAt, turnSplit } from "../../engine/seat-control.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const TABLES = { first: { tempo: true, locations: true, balancedMarket: true }, second: { tempo: true, locations: true, balancedMarket: true, printing: "combat-v3" } };
const setup = (seed, printing = "first", extra = {}) => ({ mode: "quick-duel", seed, fighters: [fighters[2], fighters[9]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", table: TABLES[printing], ...extra });
const AUTO = (style = "balanced") => ({ kind: "auto", style });
const PERSON = { kind: "person" };
const fingerprint = (session) => JSON.stringify({ events: session.game.events, rng: session.game.rng?.state, winner: session.game.winner, decisions: session.decisions });

/** A person's move: the engine's own default for whatever is asked. */
function personMove(session) {
  if (session.game.pendingChoice) return session.choose(session.game.defaultChoice().optionId);
  return session.act(session.game.defaultAction(session.legalFor(session.waitingOn())));
}

/** Step until `stop` says so or the match ends, one decision at a time. */
function stepUntil(session, stop, limit = 20000) {
  for (let guard = 0; guard < limit && !session.over && !stop(session); guard += 1) {
    if (session.personToAct()) personMove(session);
    else session.stepBots({ maxSteps: 1 });
  }
}

const allAuto = (seed, printing, style = "balanced") => {
  const session = new EngineSession(setup(seed, printing));
  assert.ok(session.setController(0, AUTO(style)));
  session.runToEnd();
  return session;
};

test("the control log names who decides each seat; owned seats start with their person, others with the computer", () => {
  const log = [{ at: 4, seat: 0, controller: AUTO("tempo") }, { at: 9, seat: 0, controller: PERSON }];
  assert.deepEqual(controllerAt(log, 0, 0, true), PERSON);
  assert.deepEqual(controllerAt(log, 0, 4, true), AUTO("tempo"));
  assert.deepEqual(controllerAt(log, 0, 8, true), AUTO("tempo"));
  assert.deepEqual(controllerAt(log, 0, 9, true), PERSON);
  assert.deepEqual(controllerAt(log, 1, 5, false), { kind: "computer" });
});

test("only a person's own seat can go on Auto, and never in a match between friends or one that needs the player", () => {
  const session = new EngineSession(setup(11));
  assert.equal(session.setController(1, AUTO()), false, "the computer's seat is not the player's");
  assert.equal(session.setController(0, { kind: "computer" }), false);
  assert.ok(session.setController(0, AUTO("not-a-style")), "an unknown style (an older save) plays the default");
  assert.deepEqual(session.controllerOf(0), AUTO(AUTO_STYLES.default));
  assert.ok(session.setController(0, AUTO("offensive")));
  assert.ok(session.setController(0, PERSON));
  assert.equal(session.control.length, 0, "changes with no decision between them leave nothing behind");
  const friends = new EngineSession({ ...setup(11), humanSeats: [0, 1] });
  assert.equal(friends.canAuto(0), false);
  assert.equal(friends.setController(0, AUTO()), false);
  for (const kind of ["kata", "exam", "orientation"]) assert.equal(autoAllowedFor({ humanSeats: [0], event: { kind } }), false, kind);
  for (const kind of [undefined, "daily", "story-mode", "field-test", "case", "contract"]) assert.equal(autoAllowedFor({ humanSeats: [0], event: kind ? { kind } : undefined }), true, String(kind));
  assert.equal(autoAllowedFor({ humanSeats: [0] }, { offer: false }), false, "a launch can narrow the rule");
  const closed = new EngineSession({ ...setup(11), auto: { allowed: false } });
  assert.equal(closed.setController(0, AUTO()), false, "a setup that said no keeps saying no");
});

test("an Auto turn is reproducible from the seed and the style, and plays like the Ladder's seat wrapper", () => {
  for (const printing of ["first", "second"]) for (const style of ["balanced", "defensive"]) {
    const first = allAuto(31, printing, style);
    const again = allAuto(31, printing, style);
    assert.ok(first.over, `${printing} ${style} finishes`);
    assert.equal(fingerprint(again), fingerprint(first), `${printing} ${style} replays move for move`);
    // The Corporate Ladder's way: no person at the table, one wrapper policy choosing by seat.
    const habits = AUTO_STYLES.styles.find((entry) => entry.id === style).habits;
    const mine = coachedPolicy(AUTO_STYLES.base, habits, { peeksAtHand: AUTO_STYLES.peeksAtHand });
    const theirs = difficultyPolicy("certified");
    const seatOf = (game) => (game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer);
    const wrapper = { chooseAction: (game, legal) => (seatOf(game) === 0 ? mine : theirs).chooseAction(game, legal), chooseChoice: (game, pending) => (pending.playerId === 0 ? mine : theirs).chooseChoice(game, pending) };
    const ladder = new EngineSession({ ...setup(31, printing), humanSeats: [] }, wrapper);
    for (let guard = 0; guard < 3000 && !ladder.over; guard += 1) ladder.stepBots(200);
    assert.deepEqual(ladder.decisions, first.decisions, `${printing} ${style}: same decisions as the wrapper`);
  }
});

test("Auto's choices never move the RNG: taking over at any decision and playing what Auto would have is the same match", () => {
  for (const printing of ["first", "second"]) {
    const reference = allAuto(47, printing);
    const total = reference.decisions.length;
    for (const at of [0, 1, Math.floor(total / 3), Math.floor(total / 2), total - 2]) {
      const session = new EngineSession(setup(47, printing));
      session.setController(0, AUTO());
      stepUntil(session, (current) => current.decisions.length >= at);
      assert.ok(session.setController(0, PERSON));
      for (let guard = 0; guard < 20000 && !session.over; guard += 1) {
        if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
        const decision = reference.decisions[session.decisions.length];
        assert.ok(decision.kind === "choice" ? session.choose(decision.optionId) : session.act(decision.action), `${printing}: decision ${session.decisions.length} replays`);
      }
      assert.equal(fingerprint(session), fingerprint(reference), `${printing}: taken over at decision ${at}`);
      assert.ok(session.turnSplit().autoTurns <= reference.turnSplit().autoTurns);
    }
  }
});

test("switching hands at every kind of decision point never breaks a match", () => {
  for (const printing of ["first", "second"]) {
    const reference = allAuto(53, printing);
    // Every kind of moment seat 0 decided in: each window kind, and each kind of action on its own turn.
    const kinds = new Map();
    reference.marks.forEach((mark, index) => {
      const decision = reference.decisions[index];
      const kind = mark.window ?? `own:${decision.kind === "action" ? decision.action.type : "choice"}`;
      if (mark.seat === 0 && !kinds.has(kind)) kinds.set(kind, index);
    });
    assert.ok(kinds.size >= 3, `${printing}: several kinds of decision points (${[...kinds.keys()].join(", ")})`);
    for (const [kind, at] of kinds) {
      const session = new EngineSession(setup(53, printing));
      session.setController(0, AUTO("tempo"));
      stepUntil(session, (current) => current.decisions.length >= at);
      // The person takes the seat mid-window, answers a few decisions, then hands it back mid-whatever.
      session.setController(0, PERSON);
      let answered = 0;
      stepUntil(session, () => answered >= 3, 400);
      for (let guard = 0; guard < 400 && !session.over && answered < 3; guard += 1) if (session.personToAct()) { assert.ok(personMove(session)); answered += 1; } else session.stepBots({ maxSteps: 1 });
      session.setController(0, AUTO("combo-hunter"));
      assert.ok(session.runToEnd(), `${printing} ${kind}: the match finishes`);
      assert.equal(session.stuck, null, `${printing} ${kind}: no stuck window`);
      assert.deepEqual(session.game.checkInvariants?.() ?? [], [], `${printing} ${kind}: the table is intact`);
    }
  }
});

test("Auto answers a window that was already open when it took the seat", () => {
  const session = new EngineSession(setup(59));
  stepUntil(session, (current) => current.game.pendingChoice?.playerId === 0);
  assert.equal(session.game.pendingChoice?.playerId, 0, "a window waits on the person");
  const before = session.decisions.length;
  session.stepBots();
  assert.equal(session.decisions.length, before, "the computer never answers the person's window");
  session.setController(0, AUTO());
  session.stepBots({ pace: "decision" });
  assert.equal(session.decisions.length, before + 1, "a paced step stops after Auto's one decision");
  assert.equal(session.marks.at(-1).auto, true);
  assert.equal(session.marks.at(-1).seat, 0);
});

test("the controller log is saved with the match and replays exactly, mid-match and after", () => {
  const session = new EngineSession(setup(61, "second"));
  stepUntil(session, (current) => current.decisions.length >= 12);
  session.setController(0, AUTO("defensive"));
  stepUntil(session, (current) => current.decisions.length >= 40);
  session.setController(0, PERSON);
  stepUntil(session, (current) => current.decisions.length >= 55);
  session.setController(0, AUTO("offensive"));
  const saved = JSON.parse(JSON.stringify(session.save()));
  assert.equal(saved.control.length, 3);
  const restored = EngineSession.restore(saved);
  assert.ok(restored);
  assert.deepEqual(restored.controllerOf(0), AUTO("offensive"));
  assert.deepEqual(restored.marks, session.marks, "every decision keeps its maker");
  assert.deepEqual(restored.turnSplit(), session.turnSplit());
  session.runToEnd();
  restored.runToEnd();
  assert.equal(fingerprint(restored), fingerprint(session), "the reloaded match ends the same way");
  const older = EngineSession.restore({ format: 1, setup: saved.setup, decisions: saved.decisions });
  assert.equal(older.turnSplit().autoTurns, 0, "a save without a log was played by its person");
  const tampered = EngineSession.restore({ ...saved, control: [{ at: -1, seat: 0, controller: { kind: "auto" } }] });
  assert.ok(tampered && tampered.control.length === 0, "a malformed log is ignored");
});

test("start this bout over: the same match from the first bell, with the person on the seat", () => {
  for (const printing of ["first", "second"]) {
    const original = new EngineSession(setup(67, printing));
    original.setController(0, AUTO("tempo"));
    stepUntil(original, (current) => current.decisions.length >= 30);
    const fresh = original.restart();
    const untouched = new EngineSession(setup(67, printing));
    assert.equal(fresh.decisions.length, 0);
    assert.deepEqual(fresh.controllerOf(0), PERSON);
    assert.equal(fingerprint(fresh), fingerprint(untouched), `${printing}: the same opening table`);
    for (const decision of original.decisions) assert.ok(decision.kind === "choice" ? fresh.choose(decision.optionId) : fresh.act(decision.action));
    assert.equal(JSON.stringify(fresh.game.events), JSON.stringify(original.game.events), `${printing}: the same opening plays the same`);
  }
});

test("runToEnd stops for a person and finishes an Auto match; the turn split counts any Auto decision", () => {
  const session = new EngineSession(setup(71));
  assert.equal(session.runToEnd(), false, "a person's seat stops it at once");
  assert.ok(session.personToAct());
  session.setController(0, AUTO());
  assert.ok(session.runToEnd());
  const split = session.turnSplit();
  assert.ok(split.turns > 0 && split.autoTurns === split.turns);
  assert.deepEqual(turnSplit([{ seat: 0, own: false, turn: 0, auto: false }, { seat: 0, own: true, turn: 1, auto: false }, { seat: 0, own: true, turn: 3, auto: true }, { seat: 0, own: false, turn: 4, auto: false }, { seat: 0, own: true, turn: 5, auto: false }], 0), { turns: 3, autoTurns: 1 }, "a window before the first turn joins it");
  // Handed to Auto as turn 3 opens, with an upkeep choice waiting: that choice is turn 3's, not turn 1's.
  const upkeep = [{ seat: 0, own: true, turn: 1, auto: false }, { seat: 0, own: false, turn: 2, auto: false }, { seat: 0, own: false, turn: 3, auto: true }, { seat: 0, own: true, turn: 3, auto: true }];
  assert.deepEqual(turnSplit(upkeep, 0), { turns: 2, autoTurns: 1 }, "a choice as the seat's own turn opens belongs to that turn");
});

test("a saved log keeps only hand-offs the match could have made: no person in the computer's chair, no computer in the person's", () => {
  const start = new EngineSession(setup(73));
  const base = JSON.parse(JSON.stringify(start.save()));
  const restoreWith = (control, extra = {}) => EngineSession.restore({ ...base, setup: { ...base.setup, ...extra }, control });
  const computerPlays = restoreWith([{ at: 0, seat: 0, controller: { kind: "computer" } }]);
  assert.deepEqual(computerPlays.controllerOf(0), PERSON, "the computer never plays the person's seat at the person's rate");
  const personSits = restoreWith([{ at: 0, seat: 1, controller: PERSON }]);
  assert.deepEqual(personSits.controllerOf(1), { kind: "computer" }, "a person never takes the computer's seat");
  const kata = restoreWith([{ at: 0, seat: 0, controller: AUTO() }], { event: { kind: "kata", id: "probe" } });
  assert.deepEqual(kata.controllerOf(0), PERSON, "a puzzle that needs its player stays theirs");
  const ahead = restoreWith([{ at: 5, seat: 0, controller: AUTO() }]);
  assert.equal(ahead.control.length, 0, "no hand-off after the save's last decision");
  const retired = restoreWith([{ at: 0, seat: 0, controller: AUTO("a-retired-style") }]);
  assert.deepEqual(retired.controllerOf(0), AUTO(AUTO_STYLES.default), "a style no longer on file plays the default");
  assert.ok(retired.runToEnd(), "and the match plays on instead of throwing");
});

test("start over mid-match: the same fighters and table, a reshuffled seed derived from the old one and the count", async () => {
  const { restartSeed } = await import("../../app/mat/engine-session.ts");
  const original = new EngineSession(setup(67, "second"));
  stepUntil(original, (current) => current.decisions.length >= 10);
  const once = original.startOver(1), twice = original.startOver(2);
  assert.equal(once.decisions.length, 0);
  assert.deepEqual(once.setup.fighters, original.setup.fighters);
  assert.notEqual(once.setup.seed, original.setup.seed, "not the deal the player has seen");
  assert.notEqual(twice.setup.seed, once.setup.seed);
  assert.equal(original.startOver(1).setup.seed, once.setup.seed, "seeded, never random");
  assert.equal(restartSeed(67, 1), once.setup.seed);
});

test("a bout started over files as a forfeit: a loss, even with no winner yet", async () => {
  const { matchReceipt } = await import("../../app/career/career-match.ts");
  const session = new EngineSession(setup(83, "second"));
  stepUntil(session, (current) => current.decisions.length >= 12);
  assert.equal(session.game.winner, null);
  assert.equal(matchReceipt(session), null, "an unfinished bout files nothing by itself");
  assert.equal(matchReceipt(session, { forfeit: true })?.result, "loss");
});
