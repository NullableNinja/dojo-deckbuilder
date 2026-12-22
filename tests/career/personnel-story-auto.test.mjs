// A Story bout counts toward its fighter's Personnel File and seals however it was played: on the mat, or by Auto in
// Watch, Brief or Quick-file (app/career/personnel-filing.ts). Story bouts start from a position (the run's HP carried
// in), so they opt in through their event (app/story/story-chapter.ts storyBoutEvent); Kata and Daily positions never
// file. Every way of playing one bout files under the career's match id, so the bout counts once.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
setSaveBackend("local", memory);

const { filesPersonnel, personnelFiling } = await import("../../app/career/personnel-filing.ts");
const { emptyPersonnel, fileMatch, readPersonnel, recordFiling, sealsFor } = await import("../../app/career/personnel.ts");
const { matchIdFor } = await import("../../app/career/career.ts");
const { quickFileSagaBout, sagaBoutSession, playToEnd } = await import("../../app/story/story-bout-play.ts");
const { storyBoutEvent } = await import("../../app/story/story-chapter.ts");
const { seatingRequest } = await import("../../app/story/story-seating.ts");
const { sagaTable } = await import("../../app/story/story-launch.ts");
const { matSetup } = await import("../../app/mat/mat-session.ts");
const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { briefBout } = await import("../../app/story/story-watch.tsx");

const FIGHTER = "DDB-CHR-CORE-001";
const bout = (seed, opponentHp = 14) => ({ kind: "fight", protagonistId: FIGHTER, opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp: opponentHp, maxHp: 14 }] });
const AT = "2026-12-22T10:00:00.000Z";
const key = (seed) => `run-1:bout-${seed}`;
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** A Story bout Watch plays to its end (the session the reel files at its last beat). */
function watched(story) {
  const { session, game } = sagaBoutSession(story, sagaTable(), storyBoutEvent(story, key(story.seed)));
  playToEnd(session, game);
  return session;
}

/** The same bout launched on the mat (Story's own launch request through the mat's setup), played out by the computer. */
function onTheMat(story) {
  const setup = matSetup({ ...seatingRequest(story), seed: story.seed, table: sagaTable(), difficulty: story.difficulty, event: storyBoutEvent(story, key(story.seed)) }, { rulesVersion: "test", table: sagaTable(), difficulty: "student" });
  const session = new EngineSession({ ...setup, humanSeats: [] });
  playToEnd(session, session.game);
  return personnelFiling(session, 0, `${matchIdFor(setup)}:${session.save().decisions.length}`);
}

const fileAll = (filings) => filings.reduce((personnel, filing) => fileMatch(personnel, { ...filing, at: AT }), emptyPersonnel());

test("which matches file: any from the opening; from a position only when its event opts in, as every Story bout does", () => {
  assert.equal(filesPersonnel({}), true);
  assert.equal(filesPersonnel({ position: { seats: [] }, event: { kind: "kata" } }), false, "a Kata Problem or Daily Bout position never files");
  assert.equal(filesPersonnel({ position: { seats: [] }, event: storyBoutEvent(bout(1), "k") }), true);
});

test("one bout, every way of playing it: Watch, then Quick-file, then the mat give exactly one match", () => {
  const story = bout(21);
  const filings = [personnelFiling(watched(story)), quickFileSagaBout(story, sagaTable()).filing, onTheMat(story)];
  assert.deepEqual(new Set(filings.map((filing) => filing.id)).size, 1, "one id: the career's match id");
  assert.equal(filings[0].id, matchIdFor(filings[0].saved.setup));
  assert.equal(fileAll(filings).fighters[FIGHTER].matches, 1);
});

test("a hand-played Story bout and a watched one count the same toward a seal; three reach the Bronze Seal", () => {
  const handPlayed = fileAll([onTheMat(bout(31))]).fighters[FIGHTER];
  const watchedOne = fileAll([personnelFiling(watched(bout(31)))]).fighters[FIGHTER];
  assert.deepEqual([handPlayed.matches, handPlayed.wins], [watchedOne.matches, watchedOne.wins]);
  const three = fileAll([onTheMat(bout(32)), personnelFiling(watched(bout(33))), quickFileSagaBout(bout(34), sagaTable()).filing]).fighters[FIGHTER];
  assert.equal(three.matches, 3);
  assert.equal(sealsFor(three).find((seal) => seal.id === "bronze").earned, true);
});

test("a Spare Uniform retry is the same match: no second match played, no fast win toward the Gold Seal, its win counts", () => {
  const knockout = personnelFiling(watched(bout(41)));
  const retry = personnelFiling(watched(bout(42, 5)));
  assert.equal(knockout.continues, undefined);
  assert.equal(retry.continues, true, "the opponent starts below their max HP");
  const after = fileAll([{ ...knockout, winner: 1 }, { ...retry, winner: 0, rounds: 2 }]).fighters[FIGHTER];
  assert.deepEqual([after.matches, after.wins, after.fastestWin], [1, 1, null]);
});

test("the worker sends only the events the record reads: the filing files the same as the whole match would", () => {
  const session = watched(bout(7));
  const filing = personnelFiling(session);
  assert.deepEqual(fileAll([filing]), fileAll([{ ...filing, events: session.game.events }]));
  assert.ok(filing.events.length < session.game.events.length);
});

test("wiring: a Brief bout's result carries its filing, and filing it reaches the Personnel store once", () => {
  const before = readPersonnel().fighters[FIGHTER]?.matches ?? 0;
  const brief = briefBout(bout(51), key(51), "The Mailroom");
  assert.ok(brief.filing, "Brief hands its filing to fileAuto like Watch and Quick-file");
  recordFiling(brief.filing, AT);
  recordFiling(brief.filing, AT);
  assert.equal(readPersonnel().fighters[FIGHTER].matches, before + 1, "filed once");
});

test("wiring: Watch files at the reel's last beat, Quick-file returns its filing, and only fileAuto records it, past its guards", () => {
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /fileOnceAtEnd\(\(\) => \{[^}]*onFile\(\{[^}]*filing: personnelFiling\(watched\.session\) \}\)( \?\? null)?;/s, "Watch's one-time filing callback carries the filing");
  assert.doesNotMatch(watch, /recordFiling|recordPersonnel/, "the reel never files the Personnel record itself");
  assert.doesNotMatch(read("app/story/story-odds.ts"), /recordFiling|recordPersonnel/, "nor does Quick-file's worker call");
  assert.match(read("app/story/story-play.tsx"), /canFileBout\?\.\(run\.actions\.length\) === false\) return( null)?;\n[^\n]*\n    (const seal = )?recordFiling\(result\.filing \?\? null\);/, "fileAuto files it after its guards");
  assert.match(read("app/result/match-filing.ts"), /recordPersonnel: \(session, resultId\) => recordFiling\(personnelFiling\(session, session\.setup\.humanSeats\[0\] \?\? 0, resultId\)\)/, "the mat names a Story bout by its match id too");
});
