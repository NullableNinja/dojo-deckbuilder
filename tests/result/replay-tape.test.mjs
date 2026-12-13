// Auto-play M7 (docs/auto-play.md, docs/cleanup/autoplay.md §4): Instant Replay, the Incident Report, Sensei's Review
// and the K.O. poster read one recorder (app/replay/replay-tape.ts) instead of each walking the match again. Old saves
// and replay codes (format 1, the Highlight Binder) still play, and Redo cuts a finished match with `cutAt`.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { controlSummary } from "../../engine/bout/control.mjs";
import { withEdition } from "../../app/play/editions.ts";
import { cutAt, eventsOf, replayTape } from "../../app/replay/replay-tape.ts";
import { buildFrames } from "../../app/replay/replay-frames.ts";
import { buildReel } from "../../app/replay/replay-reel.ts";
import { incidentReport } from "../../app/replay/incident-report.ts";
import { senseiReview } from "../../app/learn/sensei-review.ts";
import { decodeReplay, encodeReplay } from "../../app/replay/replay-code.ts";

function finishedMatch(seed) {
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [], rulesVersion: "test", table, difficulty: "certified" });
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  return session;
}

test("one tape per save: a record for every decision, ending on the match's own table", () => {
  const session = finishedMatch(77);
  const saved = session.save();
  const played = replayTape(saved);
  assert.ok(played);
  assert.equal(replayTape(saved), played, "the reel, the frames and the report share one recording");
  assert.equal(played.tape.records.length, saved.decisions.length);
  const last = played.tape.records.at(-1);
  assert.deepEqual(last.hp, session.game.players.map((seat) => seat.hp));
  assert.equal(last.eventsAfter, session.game.events.length);
  assert.equal(last.status.round, session.game.round);
  assert.equal(last.status.winner, session.game.winner);
  const sliced = played.tape.records.flatMap((_, index) => eventsOf(played, index));
  assert.deepEqual(sliced, session.game.events.slice(played.tape.start.events), "the decisions' events tile the log");
});

test("every reader reads the same tape: the frames' last table is the reel's finish and the report's last round", () => {
  const saved = finishedMatch(91).save();
  const { frames } = buildFrames(saved);
  const reel = buildReel(saved);
  const report = incidentReport(saved, 0);
  assert.equal(frames.length, saved.decisions.length + 1);
  assert.deepEqual(frames.at(-1).seats.map((seat) => seat.hp), reel.beats.at(-1).hp);
  assert.deepEqual(report.timeline.at(-1).hp, reel.beats.at(-1).hp);
  assert.equal(report.rounds, frames.at(-1).round);
});

test("a save that no longer replays is refused by every reader, not half-read", () => {
  const saved = finishedMatch(77).save();
  const broken = { ...saved, decisions: [...saved.decisions.slice(0, 4), { kind: "choice", optionId: "no-such-option" }, ...saved.decisions.slice(4)] };
  assert.equal(replayTape(broken), null);
  assert.equal(buildReel(broken), null);
  assert.equal(buildFrames(broken), null);
  assert.equal(incidentReport(broken), null);
  assert.deepEqual(senseiReview(broken, 0), { notes: [], praise: null });
});

test("an old replay code (a format-1 save) still plays back through the tape", async () => {
  const saved = finishedMatch(77).save();
  assert.equal(saved.format, 1, "a plain watched match still saves as format 1");
  const back = await decodeReplay(await encodeReplay(saved));
  assert.ok(back);
  const data = ({ cardName: _cardName, ...rest }) => rest;
  assert.deepEqual(data(buildReel(back)), data(buildReel(saved)));
  assert.deepEqual(incidentReport(back, 0), incidentReport(saved, 0));
  assert.deepEqual(senseiReview(back, 0), senseiReview(saved, 0));
});

test("Redo: cutAt keeps the decisions before the cut and hands the seat to its person from there", () => {
  const session = finishedMatch(77);
  const saved = session.save();
  const cut = Math.floor(saved.decisions.length / 2);
  const redo = cutAt(saved, cut, 0);
  assert.deepEqual(redo.decisions, saved.decisions.slice(0, cut));
  assert.deepEqual(redo.setup.humanSeats, [0]);
  assert.deepEqual(redo.control.at(-1), { at: cut, seat: 0, controller: { kind: "person" } });
  const restored = EngineSession.restore(redo);
  assert.ok(restored, "the cut save restores");
  assert.equal(restored.decisions.length, cut);
  assert.equal(restored.game.events.length, replayTape(saved).tape.records[cut - 1].eventsAfter);
  const ledger = controlSummary(restored, 0);
  assert.ok(ledger.turns > 0);
  assert.equal(ledger.autoTurns, ledger.turns, "the computer's earlier decisions stay the computer's");
});
