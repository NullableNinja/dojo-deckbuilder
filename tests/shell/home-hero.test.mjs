// Home's hero leads with the player's own game (owner, Dec 7): a Story Mode run in progress, else the Renewal Hearing
// in session, else a calm Play preview of the fighter played last. The Daily Bout is a quiet row in Today, never the hero.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homeFighter, homeHero, sparringPartner } from "../../app/home/home-hero.ts";
import { saveKey, resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { readSavedNightStatus, readStoryRecovery } from "../../app/story/story-status.ts";

const ROSTER = ["F1", "F2", "F3", "F4"];
const NO_STORY = { active: null };
const record = (lastPlayed, matches = 1) => ({ matches, wins: 0, damage: 0, biggest: 0, fastestWin: null, cards: {}, lastPlayed });
const run = (overrides = {}) => ({ active: { chapterId: "parry-2", night: false, lap: 2, hp: 14, maxHp: 20, level: 3, fighterId: "F2", ...overrides } });

test("a fresh profile gets Play, previewing the first fighter on the roster against the next", () => {
  assert.deepEqual(homeHero(NO_STORY, {}, ROSTER), { kind: "play", faceOff: { fighterId: "F1", opponentId: "F2" }, lastPlayed: false });
});

test("Play previews the fighter played most recently; ties go to more matches, then to roster order", () => {
  const records = { F2: record("2026-12-01T10:00:00Z", 9), F3: record("2026-12-06T10:00:00Z", 1), F4: record("2026-12-03T10:00:00Z", 4) };
  assert.deepEqual(homeFighter(records, ROSTER), { id: "F3", lastPlayed: true });
  assert.equal(homeFighter({ F2: record("2026-12-06T10:00:00Z", 2), F4: record("2026-12-06T10:00:00Z", 5) }, ROSTER).id, "F4");
  assert.equal(homeFighter({ F2: record("2026-12-06T10:00:00Z", 2), F4: record("2026-12-06T10:00:00Z", 2) }, ROSTER).id, "F2");
  assert.deepEqual(homeHero(NO_STORY, records, ROSTER), { kind: "play", faceOff: { fighterId: "F3", opponentId: "F4" }, lastPlayed: true });
});

test("fighters without a match, or not on Home's roster, are not anyone's last fighter", () => {
  assert.deepEqual(homeFighter({ F3: record("2026-12-06T10:00:00Z", 0), X9: record("2026-12-07T10:00:00Z", 3) }, ROSTER), { id: "F1", lastPlayed: false });
});

test("the sparring partner is the next fighter on the roster, wrapping round, and nobody when there is no one else", () => {
  assert.equal(sparringPartner("F4", ROSTER), "F1");
  assert.equal(sparringPartner("F1", ["F1"]), null);
});

test("a Story Mode run in progress leads: the run as saved, with its lead fighter alone on the stage", () => {
  assert.deepEqual(homeHero(run(), { F4: record("2026-12-06T10:00:00Z") }, ROSTER), {
    kind: "story", run: run().active, faceOff: { fighterId: "F2", opponentId: null },
  });
});

test("a run whose lead Home cannot show (or an older save without one) stands the player's own fighter", () => {
  assert.deepEqual(homeHero(run({ fighterId: "X9" }), { F4: record("2026-12-06T10:00:00Z") }, ROSTER).faceOff, { fighterId: "F4", opponentId: null });
  assert.deepEqual(homeHero(run({ fighterId: null }), {}, ROSTER).faceOff, { fighterId: "F1", opponentId: null });
});

test("Story Mode's status reads the Saga save's snapshot, and an empty or damaged save has no run", async () => {
  const { sagaRunLine, sagaStatusFrom } = await import("../../app/story/story-status.ts");
  const saved = { version: 1, run: { arcId: "arc-parry", chapterId: "parry-2", seed: 4, actions: [], snapshot: { lap: 2, hp: 14, maxHp: 20, level: 3, peg: "a", fighterId: "F2" } } };
  assert.deepEqual(sagaStatusFrom(JSON.stringify(saved)), run());
  assert.equal(sagaRunLine(run().active), "Lap 2 · 14/20 HP");
  assert.equal(sagaRunLine(run({ night: true }).active), "Night Shift · Lap 2 · 14/20 HP");
  assert.equal(sagaStatusFrom(JSON.stringify({ ...saved, run: { ...saved.run, snapshot: null } })).active.fighterId, null, "an older run has no lead on file");
  for (const raw of [null, "", "{", JSON.stringify({ version: 1, run: null })]) assert.deepEqual(sagaStatusFrom(raw), NO_STORY);
});

test("recovery distinguishes the active board, saved chapter and unfinished shifts", () => {
  const activeDay = "2026-12-13";
  const parkedDay = "2026-12-12";
  const filedDay = "2026-12-06";
  const chapter = { arcId: "arc-parry", chapterId: "parry-2", seed: 4, actions: [] };
  let record = JSON.stringify({
    version: 2,
    run: { ...chapter, night: activeDay },
    parkedRun: chapter,
    parkedNights: {
      [activeDay]: { ...chapter, night: activeDay },
      [parkedDay]: { ...chapter, night: parkedDay },
      [filedDay]: { ...chapter, night: filedDay },
      "2026-12-05": { ...chapter, night: "2026-12-04" },
      "2026-11-28": { night: "2026-11-28" },
    },
    nights: { archive: [{ day: filedDay }] },
  });
  setSaveBackend("local", () => ({ getItem: (key) => key === saveKey("paper-fu-story-saga-v1") ? record : null }));
  try {
    assert.deepEqual(readStoryRecovery(), { board: "night", parkedChapter: true, parkedShift: true });
    assert.deepEqual(readSavedNightStatus(filedDay), { filedToday: true, resumable: 2 });
    record = JSON.stringify({ run: chapter, parkedRun: { ...chapter, night: parkedDay } });
    assert.deepEqual(readStoryRecovery(), { board: "chapter", parkedChapter: false, parkedShift: true });
    assert.deepEqual(readSavedNightStatus(filedDay), { filedToday: false, resumable: 1 });
    record = "{";
    assert.deepEqual(readStoryRecovery(), { board: null, parkedChapter: false, parkedShift: false });
    assert.deepEqual(readSavedNightStatus(activeDay), { filedToday: false, resumable: 0 });
  } finally { resetSaveBackends(); }
});

test("Home's hero no longer launches the Daily Bout; Today keeps it as a quiet row and The Fundamentals is no gate", () => {
  const shell = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(shell, /launchDailyBout|Fight the Daily Bout|Bout of the day/);
  const today = readFileSync(new URL("../../app/today/today-checklist.tsx", import.meta.url), "utf8");
  assert.match(today, /navigate\(\{ page: "daily" \}\)/);
  assert.doesNotMatch(today, /Begin with The Fundamentals|fundamentals-progress|Today's bout is waiting/);
});
