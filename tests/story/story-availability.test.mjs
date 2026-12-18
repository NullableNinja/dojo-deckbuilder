// What players may play (owner, Dec 18: "lock anything after act 1 and anything incomplete and make it so that it's
// technically playable even if I need resources from Chat"): one gate over a content flag (engine/story/availability.mjs).
// Act I's four key cases and Bento's side case are live; every later act and every case below the quality bar is
// coming soon, nothing points into one, and a live case plays with its pictures or their declared fallbacks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv, demoRaw } from "../helpers/story-fixtures.mjs";
import { arcIsLive, arcLive, nextComingSoonAct } from "../../engine/story/availability.mjs";
import { liveAssetReport } from "../../engine/story/asset-check.mjs";
import { arcHandoff, emptySaga, nextOnDocket, sagaSpine } from "../../engine/story/saga.mjs";
import { step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { finishRun, readSaga, runState, startChapter, startRun } from "../../app/story/story-store.ts";
import { docketFor } from "../../app/story/story-docket-words.ts";

const ENV = demoEnv();
const PKG = ENV.pkg;
const LIVE = ["arc-parry", "arc-bento", "arc-006", "arc-033", "arc-005"];
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const FALLBACKS = JSON.parse(read("content/story/asset-fallbacks.json")).fallbacks;

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } };
};

/** Plays a run with the simulator's choices to its end; bouts are won at full HP. */
function playOut(state) {
  let at = state;
  for (let guard = 0; guard < 2000 && at.status === "active"; guard += 1) {
    const action = at.queue[0]?.kind === "bout" ? { type: "boutResult", won: true, hpAfter: at.hp, how: "sim" } : autoAction(ENV, at);
    at = step(ENV, at, action).state;
  }
  return at;
}

test("one gate over the data: Act I's key cases and Bento's side case are live; every other arc and act is coming soon", () => {
  assert.deepEqual([...PKG.arcs.keys()].filter((id) => arcLive(PKG, id)).sort(), [...LIVE].sort());
  assert.equal(PKG.meta.saga.actStatus.I, "live");
  for (const act of ["II", "III", "IV", "V", "VI"]) assert.equal(PKG.meta.saga.actStatus[act], "coming-soon", `Act ${act}`);
  assert.equal(nextComingSoonAct(PKG), "II");
  // Unsaid is coming soon: a live act's arc with no status stays locked, and a package that stages nothing is all live.
  const meta = { actStatus: { I: "live" } };
  assert.equal(arcIsLive(meta, { act: "I" }), false);
  assert.equal(arcIsLive(meta, { act: "II", status: "live" }), false, "a live case in an act still coming soon waits for its act");
  assert.equal(arcIsLive({}, { act: "IV" }), true, "an unstaged package (a fork's, a fixture) is all live");
  // No act or arc id in code: the gate reads the flag alone.
  for (const file of ["engine/story/availability.mjs", "engine/story/asset-check.mjs"]) assert.doesNotMatch(read(file), /arc-\d|"(?:II|III|IV|V|VI)"|parry|bento/i, file);
});

test("a coming-soon case can't be launched: the store refuses it, the spine never opens it, and the picker has no way in", () => {
  const saga = emptySaga(PKG);
  assert.throws(() => startRun(ENV, saga, "arc-031", "ch-031-1", 7), /not live/);
  assert.throws(() => startChapter(ENV, saga, "arc-hearing", PKG.arcs.get("arc-hearing").chapters[0], 7), /not live/);
  assert.throws(() => startRun(ENV, saga, "arc-parry", "ch-031-1", 7), /not live/, "a live arc cannot smuggle in a locked chapter");
  // Even with every gate met (Act I filed), Act II stays shut and reads as coming soon.
  let filed = saga;
  for (const arcId of LIVE) filed = { ...filed, arcs: { ...filed.arcs, [arcId]: { chapters: Object.fromEntries(PKG.arcs.get(arcId).chapters.map((id) => [id, { won: true }])), complete: true, flags: [] } } };
  for (const arc of sagaSpine(PKG, filed)) {
    assert.equal(arc.comingSoon, !LIVE.includes(arc.id), arc.id);
    if (arc.comingSoon) assert.ok(!arc.open && arc.chapters.every((chapter) => !chapter.open), `${arc.id} has no open chapter`);
  }
  const picker = read("app/story/story-arc.tsx");
  assert.match(picker, /\{!comingSoon && <ChapterList/, "a coming-soon arc lists no chapters to tap into");
  assert.match(picker, /\{locked \? \(comingSoon \? "Coming soon" : "Locked"\)/, "its Play button reads Coming soon, disabled");
  assert.match(picker, /<b>Coming soon<\/b> This case is still being written\./);
});

test("nothing points into a coming-soon case: the docket, hand-offs, the ledger, search and Personnel", () => {
  let saga = emptySaga(PKG);
  for (let guard = 0; guard < 10; guard += 1) {
    const next = nextOnDocket(PKG, saga);
    if (next.kind === "caught-up") { assert.equal(next.comingSoon, "II"); break; }
    assert.ok(arcLive(PKG, next.arcId), `the docket points at ${next.arcId}`);
    const arc = PKG.arcs.get(next.arcId);
    saga = { ...saga, arcs: { ...saga.arcs, [arc.id]: { chapters: { [next.chapterId]: { won: true } }, complete: true, flags: [] } } };
    const handoff = arcHandoff(PKG, saga, arc.id);
    if (handoff) assert.ok(arcLive(PKG, handoff.arcId), `${arc.id} hands off to ${handoff.arcId}`);
  }
  assert.equal(docketFor(PKG, JSON.stringify(saga)).line, "Act II: coming soon");
  // A run saved in a case now coming soon is never offered to continue.
  const stale = { ...emptySaga(PKG), run: { arcId: "arc-031", chapterId: "ch-031-1", seed: 3, actions: [], carry: {}, snapshot: null, bout: null } };
  assert.notEqual(nextOnDocket(PKG, stale).kind, "run");
  // The ledger says so on the arc card a deep link lands on; search indexes no Story chapter.
  assert.match(read("app/story/story-ledger.tsx"), /arc\.comingSoon \? "Coming soon" : "Locked"/);
  assert.doesNotMatch(read("app/shell/search.ts"), /story: \{[^}]*chapterId/, "search never links into a chapter");
  // Personnel deals a fighter's Story tab only from a live arc, read through the same gate.
  assert.match(read("app/career/personnel-story.tsx"), /arcIsLive\(SAGAS\[packageOf\(path\)\], arc\)/);
  const raw = demoRaw();
  const leads = raw.arcs.filter((arc) => arcIsLive(raw.package.saga, arc)).map((arc) => arc.protagonistId);
  assert.equal(new Set(leads).size, LIVE.length);
});

test("every live case names only pictures it has or that have a declared fallback, and story:check lists the fallbacks", () => {
  const raw = demoRaw();
  const refs = loadRefs(".");
  const report = liveAssetReport(raw, refs, FALLBACKS);
  assert.deepEqual(report.errors, []);
  for (const entry of report.missing) assert.ok(LIVE.includes(entry.arc) && FALLBACKS[entry.kind], JSON.stringify(entry));
  // Without a fallback for a kind, a missing picture of that kind fails the check.
  const { cover, ...noCover } = FALLBACKS; // eslint-disable-line no-unused-vars
  const failing = liveAssetReport(raw, refs, noCover);
  assert.ok(failing.errors.some((line) => line.includes("cover")), "a live case's missing cover with no fallback is an error");
  assert.match(read("scripts/story/check-story-mode.mjs"), /liveAssetReport\(raw, refs,/);
});

test("Act I plays start to finish, seeded: every live case from the docket, through the store, to Act II coming soon", () => {
  const store = memoryStorage();
  let saga = readSaga(store);
  const played = [];
  for (let seed = 1; seed < 12; seed += 1) {
    const next = nextOnDocket(PKG, saga);
    if (next.kind === "caught-up") break;
    saga = startChapter(ENV, saga, next.arcId, next.chapterId, seed);
    const end = playOut(runState(ENV, saga.run));
    assert.equal(end.status, "won", `${next.chapterId} is won with every bout won`);
    saga = finishRun(ENV, saga, end).saga;
    played.push(next.arcId);
  }
  assert.deepEqual([...played].sort(), [...LIVE].sort(), "each live case once");
  assert.equal(nextOnDocket(PKG, saga).comingSoon, "II");
});
