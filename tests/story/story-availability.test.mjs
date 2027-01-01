// What players may play (owner, Dec 18: "lock anything after act 1 and anything incomplete and make it so that it's
// technically playable even if I need resources from Chat"): one gate over a content flag (engine/story/availability.mjs).
// Act I's four key cases and Bento's side case are live, and Act II goes live case by case (Davey's first, S3); every
// other case is coming soon, nothing points into one, and a live case plays with its pictures or their declared fallbacks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv, demoRaw, CLASSIC } from "../helpers/story-fixtures.mjs";
import { arcIsLive, arcLive, comingSoonNotice, comingSoonPending, nextComingSoonAct, noticeShown } from "../../engine/story/availability.mjs";
import { nightRota, nightShiftFor } from "../../engine/story/night-shift.mjs";
import { liveAssetReport } from "../../engine/story/asset-check.mjs";
import { arcHandoff, emptySaga, nextOnDocket, sagaSpine } from "../../engine/story/saga.mjs";
import { step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { finishRun, readSaga, reconcileSaga, runState, startChapter, startNight, startRun } from "../../app/story/story-store.ts";
import { sagaStatusFrom } from "../../app/story/story-status.ts";
import { comingSoonWords, docketFor } from "../../app/story/story-docket-words.ts";

const ENV = demoEnv();
const PKG = ENV.pkg;
const LIVE = ["arc-parry", "arc-bento", "arc-006", "arc-033", "arc-005", "arc-040", "arc-007", "arc-036", "arc-026", "arc-031", "arc-037", "arc-012", "arc-019", "arc-018", "arc-002", "arc-028", "arc-039", "arc-025", "arc-015", "arc-034", "arc-009", "arc-041", "arc-013", "arc-024", "arc-032", "arc-035", "arc-011", "arc-029", "arc-021", "arc-004", "arc-003", "arc-016", "arc-010", "arc-038"];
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

test("one gate over the data: Acts I to V are live, every case shipped in them; every other arc is coming soon", () => {
  assert.deepEqual([...PKG.arcs.keys()].filter((id) => arcLive(PKG, id)).sort(), [...LIVE].sort());
  assert.equal(PKG.meta.saga.actStatus.I, "live");
  assert.equal(PKG.meta.saga.actStatus.II, "live");
  assert.equal(PKG.meta.saga.actStatus.III, "live", "Act III ships case by case");
  assert.equal(PKG.meta.saga.actStatus.IV, "live", "Act IV ships its key line, then its side cases (AT4-5)");
  assert.equal(PKG.meta.saga.actStatus.V, "live", "Act V ships case by case (AV5-4)");
  assert.equal(PKG.meta.saga.actStatus.VI, "coming-soon", "Act VI");
  assert.equal(nextComingSoonAct(PKG), "V", "Act V's side cases are still being written, so Act V is still the act coming soon");
  // Unsaid is coming soon: a live act's arc with no status stays locked, and a package that stages nothing is all live.
  const meta = { actStatus: { I: "live" } };
  assert.equal(arcIsLive(meta, { act: "I" }), false);
  assert.equal(arcIsLive(meta, { act: "II", status: "live" }), false, "a live case in an act still coming soon waits for its act");
  assert.equal(arcIsLive({}, { act: "IV" }), true, "an unstaged package (a fork's, a fixture) is all live");
  // No act or arc id in code: the gate reads the flag alone.
  for (const file of ["engine/story/availability.mjs", "engine/story/asset-check.mjs"]) assert.doesNotMatch(read(file), /arc-\d|"(?:II|III|IV|V|VI)"|parry|bento/i, file);
});

test("what is still being written: a live act with only its side cases staged names them and the next act, from data alone", () => {
  const fixture = (arcs, actStatus) => ({ meta: { saga: { actStatus, arcs: arcs.map((arc) => arc.id) } }, arcs: new Map(arcs.map((arc) => [arc.id, arc])) });
  const arc = (id, act, path, status) => ({ id, act, path, status });
  const keyLineFiled = fixture([arc("k1", "A", "key", "live"), arc("k2", "A", "key", "live"), arc("s1", "A", "side", "coming-soon"), arc("n1", "B", "key", "coming-soon")], { A: "live", B: "coming-soon" });
  assert.deepEqual(comingSoonPending(keyLineFiled), { act: "B", sidesOf: "A" });
  assert.equal(comingSoonWords(comingSoonPending(keyLineFiled)), "Act A side cases and Act B: coming soon");
  // A key case still staged: the act itself is what is coming, as before.
  const keyStaged = fixture([arc("k1", "A", "key", "live"), arc("k2", "A", "key", "coming-soon"), arc("s1", "A", "side", "coming-soon"), arc("n1", "B", "key", "coming-soon")], { A: "live", B: "coming-soon" });
  assert.deepEqual(comingSoonPending(keyStaged), { act: "A", sidesOf: null });
  assert.equal(comingSoonWords(comingSoonPending(keyStaged)), "Act A: coming soon");
  // Once the side cases ship, it reads as the next act alone; with nothing staged, nothing is pending.
  const sidesLive = fixture([arc("k1", "A", "key", "live"), arc("s1", "A", "side", "live"), arc("n1", "B", "key", "coming-soon")], { A: "live", B: "coming-soon" });
  assert.equal(comingSoonWords(comingSoonPending(sidesLive)), "Act B: coming soon");
  assert.equal(comingSoonPending({ meta: { saga: {} }, arcs: new Map() }), null);
  // One source for both screens: Home's line and the receipt's note both read comingSoonWords.
  assert.match(read("app/story/story-docket-words.ts"), /const soon = next\.kind === "caught-up" \? comingSoonWords\(next\.pending\)/);
  assert.match(read("app/story/story-home.tsx"), /const soon = next\.kind === "caught-up" \? comingSoonWords\(next\.pending\)/);
});

test("a coming-soon case can't be launched: the store refuses it, the spine never opens it, and the picker has no way in", () => {
  const saga = emptySaga(PKG);
  assert.throws(() => startRun(ENV, saga, CLASSIC.arcId, CLASSIC.chapters[0], 7), /not live/);
  assert.throws(() => startChapter(ENV, saga, "arc-hearing", PKG.arcs.get("arc-hearing").chapters[0], 7), /not live/);
  assert.throws(() => startRun(ENV, saga, "arc-parry", CLASSIC.chapters[0], 7), /not live/, "a live arc cannot smuggle in a locked chapter");
  // Even with every gate met (Act I filed), Act II stays shut and reads as coming soon.
  let filed = saga;
  for (const arcId of LIVE) filed = { ...filed, arcs: { ...filed.arcs, [arcId]: { chapters: Object.fromEntries(PKG.arcs.get(arcId).chapters.map((id) => [id, { won: true }])), complete: true, flags: [] } } };
  for (const arc of sagaSpine(PKG, filed)) {
    assert.equal(arc.comingSoon, !LIVE.includes(arc.id), arc.id);
    if (arc.comingSoon) assert.ok(!arc.open && arc.chapters.every((chapter) => !chapter.open), `${arc.id} has no open chapter`);
  }
  const picker = read("app/story/story-arc.tsx");
  assert.match(picker, /\{!comingSoon && <ChapterList/, "a coming-soon arc lists no chapters to tap into");
  assert.match(picker, /comingSoon \? <button type="button" className="saga-ghost saga-chapter-go is-soon" disabled>Coming soon<\/button>/, "its dock button reads Coming soon: quiet and disabled, not an ember primary");
  assert.match(picker, /<b>Coming soon<\/b> This case is still being written\./);
});

test("nothing points into a coming-soon case: the docket, hand-offs, the ledger, search and Personnel", () => {
  let saga = emptySaga(PKG);
  for (let guard = 0; guard <= LIVE.length; guard += 1) {
    const next = nextOnDocket(PKG, saga);
    if (next.kind === "caught-up") { assert.equal(next.comingSoon, "V"); break; }
    assert.ok(arcLive(PKG, next.arcId), `the docket points at ${next.arcId}`);
    const arc = PKG.arcs.get(next.arcId);
    saga = { ...saga, arcs: { ...saga.arcs, [arc.id]: { chapters: { [next.chapterId]: { won: true } }, complete: true, flags: [] } } };
    const handoff = arcHandoff(PKG, saga, arc.id);
    if (handoff) assert.ok(arcLive(PKG, handoff.arcId), `${arc.id} hands off to ${handoff.arcId}`);
  }
  assert.equal(docketFor(PKG, JSON.stringify(saga)).line, "Act V side cases and Act VI: coming soon", "Act V's key line is filed and its side cases are still staged: both are named");
  // A run saved in a case now coming soon is never offered to continue.
  const stale = { ...emptySaga(PKG), run: { arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[0], seed: 3, actions: [], carry: {}, snapshot: null, bout: null } };
  assert.notEqual(nextOnDocket(PKG, stale).kind, "run");
  // The ledger says so on the arc card a deep link lands on; search indexes no Story chapter.
  assert.match(read("app/story/story-ledger.tsx"), /arc\.comingSoon \? "Coming soon" : "Locked"/);
  assert.doesNotMatch(read("app/shell/search.ts"), /story: \{[^}]*chapterId/, "search never links into a chapter");
  // Personnel deals a fighter's Story tab only from a live arc, read through the same gate.
  assert.match(read("app/career/personnel-story.tsx"), /const LEADS = new Set\(LIVE_ARCS\.map/);
  assert.match(read("app/story/story-live.ts"), /arcIsLive\(SAGAS\[packageOf\(path\)\], arc\)/);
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

test("every live case plays start to finish, seeded: from the docket, through the store, to the next act coming soon", () => {
  const store = memoryStorage();
  let saga = readSaga(store);
  const played = [];
  for (let seed = 1; seed <= LIVE.length + 1; seed += 1) {
    const next = nextOnDocket(PKG, saga);
    if (next.kind === "caught-up") break;
    saga = startChapter(ENV, saga, next.arcId, next.chapterId, seed);
    const end = playOut(runState(ENV, saga.run));
    assert.equal(end.status, "won", `${next.chapterId} is won with every bout won`);
    saga = finishRun(ENV, saga, end).saga;
    played.push(next.arcId);
  }
  assert.deepEqual([...played].sort(), [...LIVE].sort(), "each live case once");
  assert.equal(nextOnDocket(PKG, saga).comingSoon, "V");
});

test("the Night Shift deals only live cases: every day of a year, and startNight goes through the gate", () => {
  assert.ok(nightRota(PKG).every((entry) => arcLive(PKG, entry.arcId)));
  for (let day = new Date("2026-12-01T12:00:00Z"); day < new Date("2027-12-01T12:00:00Z"); day.setUTCDate(day.getUTCDate() + 1)) {
    const night = nightShiftFor(PKG, day.toISOString().slice(0, 10));
    assert.ok(arcLive(PKG, night.arcId), `${day.toISOString().slice(0, 10)} deals ${night.arcId}`);
  }
  const saga = startNight(ENV, emptySaga(PKG), "2026-12-19");
  assert.ok(arcLive(PKG, saga.run.arcId), "Saturday Dec 19's night is a live case");
});

test("a save inside a coming-soon case is closed when Story opens, nothing offers to continue it, and the notice shows once", () => {
  const act2 = (extra) => ({ arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[0], seed: 3, actions: [], carry: {}, snapshot: { lap: 2, hp: 18, maxHp: 25, level: 3 }, bout: null, ...extra });
  const stored = { ...emptySaga(PKG), run: act2({ night: "2026-12-12" }), parkedRun: act2(), parkedNights: { "2026-12-05": act2({ night: "2026-12-05" }) } };
  assert.equal(sagaStatusFrom(JSON.stringify(stored), (arcId) => arcLive(PKG, arcId)).active, null, "Home, Today and Play say nothing about continuing it");
  assert.ok(sagaStatusFrom(JSON.stringify({ ...stored, run: { ...stored.run, arcId: "arc-006", chapterId: "ch-006-1" } }), (arcId) => arcLive(PKG, arcId)).active, "a live case's run still shows");
  assert.match(read("app/story/story-status.ts"), /const active = live\(savedStoryRun\(saved\?\.run\)\);\s*const parked = live\(savedStoryRun\(saved\?\.parkedRun\)\);/, "the resume links skip them too");
  const reconciled = reconcileSaga(ENV, stored);
  assert.equal(reconciled.run, null);
  assert.equal(reconciled.parkedRun, null, "the arc run parked behind a night is closed too");
  assert.deepEqual(reconciled.parkedNights, {});
  assert.ok(reconciled.receipts.every((receipt) => receipt.kind === "case-reassigned" && receipt.comingSoon));
  const notice = comingSoonNotice(reconciled);
  assert.equal(notice.arcId, CLASSIC.arcId);
  assert.equal(comingSoonNotice(noticeShown(reconciled)), null, "once shown, it is not shown again");
  assert.equal(reconcileSaga(ENV, noticeShown(reconciled)).receipts.length, reconciled.receipts.length, "a second reconcile adds nothing");
  const words = read("app/story/story-closed-notice.tsx");
  assert.match(words, /<b>Act \{arc\?\.act \?\? ""\}: coming soon<\/b> Your saved run in \{arc\?\.title \?\? "that case"\} was closed; anything you earned is kept\./);
  assert.match(words, />Replay a case<\/button>[\s\S]*>Corporate Ladder<\/button>/);
  assert.match(read("app/story/story-home.tsx"), /notice=\{<ClosedRunNotice env=\{env\} saga=\{saga\} \/>\}/);
});
