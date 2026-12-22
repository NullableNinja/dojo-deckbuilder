// A Story bout counts toward its fighter's Personnel File and seals however it was played: on the mat, or by Auto in
// Watch, Brief or Quick-file (app/career/personnel-filing.ts). Story bouts start from a position (the run's HP carried
// in), so they opt in through their event (app/story/story-chapter.ts storyBoutEvent); other positions never file.
import assert from "node:assert/strict";
import test from "node:test";
import { filesPersonnel, personnelFiling } from "../../app/career/personnel-filing.ts";
import { emptyPersonnel, fileMatch, sealsFor } from "../../app/career/personnel.ts";
import { quickFileSagaBout, sagaBoutSession, playToEnd } from "../../app/story/story-bout-play.ts";
import { storyBoutEvent } from "../../app/story/story-chapter.ts";
import { withEdition } from "../../app/play/editions.ts";

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const FIGHTER = "DDB-CHR-CORE-001";
const bout = (seed) => ({ protagonistId: FIGHTER, opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }] });
const AT = "2026-12-22T10:00:00.000Z";

/** A Story bout Watch plays to its end (the session the reel closes on). */
function watched(seed) {
  const story = bout(seed);
  const { session, game } = sagaBoutSession(story, TABLE, storyBoutEvent(story, `run-1:bout-${seed}`));
  playToEnd(session, game);
  return session;
}

test("which matches file: any from the opening; from a position only when its event opts in, as every Story bout does", () => {
  assert.equal(filesPersonnel({}), true);
  assert.equal(filesPersonnel({ position: { seats: [] }, event: { kind: "kata" } }), false, "a Kata Problem, Field Test or Daily position never files");
  assert.equal(filesPersonnel({ position: { seats: [] }, event: storyBoutEvent(bout(1), "k") }), true);
  assert.equal(storyBoutEvent(bout(1), "k").filesPersonnel, true);
});

test("a Story-on-Auto player's fighter reaches the Bronze Seal after three watched bouts, and filing again counts nothing", () => {
  let personnel = emptyPersonnel();
  const filings = [3, 4, 5].map((seed) => personnelFiling(watched(seed)));
  for (const filing of filings) personnel = fileMatch(personnel, { ...filing, at: AT });
  const record = personnel.fighters[FIGHTER];
  assert.equal(record.matches, 3);
  assert.equal(sealsFor(record).find((seal) => seal.id === "bronze").earned, true);
  for (const filing of filings) assert.equal(fileMatch(personnel, { ...filing, at: AT }), personnel, "a reload or a second close files the bout once");
});

test("Quick-file brings its filing back from the worker, filed like a watched bout", () => {
  const quick = quickFileSagaBout(bout(9), TABLE);
  assert.ok(quick.filing, "a Story bout's Quick-file carries its filing");
  const personnel = fileMatch(emptyPersonnel(), { ...quick.filing, at: AT });
  assert.equal(personnel.fighters[FIGHTER].matches, 1);
  assert.equal(personnel.fighters[FIGHTER].wins, quick.won ? 1 : 0);
  if (quick.won) assert.equal(personnel.fighters[FIGHTER].fastestWin, quick.filing.rounds, "rounds to win count toward the Gold Seal");
});

test("the worker sends only the events the record reads: the filing files the same as the whole match would", () => {
  const session = watched(7);
  const filing = personnelFiling(session);
  const whole = fileMatch(emptyPersonnel(), { ...filing, events: session.game.events, at: AT });
  assert.deepEqual(fileMatch(emptyPersonnel(), { ...filing, at: AT }), whole);
  assert.ok(filing.events.length < session.game.events.length);
});

test("the mat files a Story bout to the Personnel File too, and still skips a Kata Problem's position", async () => {
  const { fileFinishedMatch } = await import("../../app/result/match-filing.ts");
  const filed = [];
  const deps = { storage: null, recordResult: () => null, recordForge: () => undefined, recordPersonnel: (session) => filed.push(session.setup.event?.kind), fileDaily: () => false, fileRivalry: () => {} };
  const finished = (event, seed) => ({ over: true, setup: { humanSeats: [0], fighters: [FIGHTER, "b"], mode: "quick-duel", seed, position: { seats: [] }, event }, decisions: [], game: { events: [], winner: 0, players: [{ hp: 5 }, { hp: 0 }] }, turnSplit: () => ({ autoTurns: 0, turns: 1 }) });
  fileFinishedMatch(finished(storyBoutEvent(bout(1), "run-1:bout-1"), 11), deps);
  fileFinishedMatch(finished({ kind: "kata", id: "k-1" }, 12), deps);
  assert.deepEqual(filed, ["saga"]);
});
