// "Finish it" never offers a knockout that is not there: every line the search found, played on the REAL table with the
// rival answering through its own session policy (as it will when you take the turn), wins. The rival's seeded reads
// hash the match record's event count, so the search's private copies must count events as the real game does.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { autoBattle, takeOverSave } = await import("../../app/ladder/ladder-bout.ts");
const { newRun } = await import("../../app/ladder/ladder-run.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { knockoutLine } = await import("../../engine/bout/knockout.mjs");
const { cloneGame } = await import("../../engine/game-clone.mjs");

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const AT = "2026-12-01T08:00:00Z";

/** Plays `line` on the real game, every other seat answering by its controller's own policy; returns the winner. */
function playOnTheRealTable(session, line, seat = 0) {
  const game = session.game;
  const answer = () => {
    for (let guard = 0; guard < 60 && game.winner === null; guard += 1) {
      game.advanceAutomaticEvents();
      const pending = game.pendingChoice;
      if (!pending || pending.playerId === seat) return;
      assert.ok(game.resolveChoice(session.policyOf(session.controllerOf(pending.playerId)).chooseChoice(game, game.getPendingChoice())));
    }
  };
  answer();
  for (const step of line) {
    game.advanceAutomaticEvents();
    assert.ok(step.choice ? game.resolveChoice(step.choice) : game.applyAction(step.action), "each play of the line is legal on the real table");
    answer();
    if (game.winner !== null) break;
  }
  return game.winner;
}

test("every knockout Finish it offers wins on the real table, against the rival's real answers", () => {
  let offered = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, AT);
    const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String, finishChance: true });
    if (!bout.reel.finish) continue;
    offered += 1;
    const session = EngineSession.restore(takeOverSave(bout, bout.reel.finish.eventIndex));
    const answer = (sim, pending) => session.policyOf(session.controllerOf(pending.playerId)).chooseChoice(sim, pending);
    const line = knockoutLine(session.game, 0, { answer });
    assert.ok(line, `seed ${seed}: the line is still there at the cut`);
    assert.equal(playOnTheRealTable(session, line), 0, `seed ${seed}: the offered line knocks the rival out`);
  }
  assert.ok(offered >= 5, `offered in ${offered} of 40 bouts`);
});

test("a faithful copy counts the real game's events; a plain copy, and a plain copy of it, start from zero as before", () => {
  const run = newRun("DDB-CHR-CORE-001", 3, AT);
  const { session } = autoBattle(run, { table: TABLE, style: "balanced", names: String });
  const real = session.game.recordedEventCount();
  assert.ok(real > 0);
  const faithful = cloneGame(session.game, { keepEventCount: true });
  assert.equal(faithful.recordedEventCount(), real);
  assert.equal(cloneGame(faithful, { keepEventCount: true }).recordedEventCount(), real, "a faithful copy of a faithful copy");
  assert.equal(cloneGame(session.game).recordedEventCount(), 0, "plain copies (bot look-ahead, previews) are unchanged");
  assert.equal(cloneGame(faithful).recordedEventCount(), 0, "a bot's look-ahead inside the search sees what it sees in the real game");
  // The boss memo keys on the decision log's length (engine/bots/boss-memo.mjs): a faithful copy counts that too.
  assert.equal(faithful.decisionLogLength(), session.game.decisionLogLength(), "a boss answers on the copy as on the table");
  assert.equal(cloneGame(faithful, { keepEventCount: true }).decisionLogLength(), session.game.decisionLogLength());
  assert.equal(cloneGame(faithful).decisionLogLength(), 0, "and a plain copy still starts from zero");
});
