// Event sets (owner, Dec 11): seasonal and special event pools ship as data (events/sets/<id>.json), switched on or off
// in content and by a date window, layered on the chapter's pools or replacing the general pool while they run; a set
// may carry perks. Which sets are on is fixed when a run starts, so replays match. No set is named in code.
import test from "node:test";
import assert from "node:assert/strict";
import { demoRaw, unstagedRaw, CATALOG } from "../helpers/story-fixtures.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { activeEventSets, inWindow } from "../../engine/story/event-sets.mjs";
import { createChapterRun, replay } from "../../engine/story/chapter-run.mjs";
import { dealEvent } from "../../engine/story/events.mjs";
import { emptySaga } from "../../engine/story/saga.mjs";
import { simulateChapter, simulateMany, bandFailures } from "../../engine/story/sim.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { runState, startRun } from "../../app/story/story-store.ts";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";

/** The demo package with a winter set: 14 events copied from the general pool under new ids, and one seasonal perk. */
function withWinter(extra = {}) {
  const raw = demoRaw();
  const events = raw.events.global.slice(0, 14).map((event, index) => ({ ...structuredClone(event), id: `winter-e${String(index + 1).padStart(2, "0")}`, title: `Holiday party ${index + 1}` }));
  const perk = { ...structuredClone(raw.perks.find((entry) => !entry.unlock && !entry.board)), id: "winter-perk-eggnog", name: "Eggnog Stamina" };
  raw.events.sets = { winter: { id: "winter", label: "The office holiday party", window: { from: "12-01", to: "01-06" }, weight: 0.6, events, perks: [perk], ...extra } };
  return raw;
}
const envOf = (raw) => ({ pkg: indexPackage(raw), catalog: CATALOG });
const drawnFrom = (env, sets, prefix) => {
  let hits = 0;
  for (let seed = 1; seed <= 40; seed += 1) hits += simulateChapter(env, { arcId: "arc-parry", chapterId: "parry-1", seed: seed * 7919, carry: { eventSets: sets } }).state.eventsSeen.filter((id) => id.startsWith(prefix)).length;
  return hits;
};

test("a window runs between two days, across New Year too", () => {
  const winter = { from: "12-01", to: "01-06" };
  assert.ok(inWindow(winter, "2026-12-12") && inWindow(winter, "2027-01-06"));
  assert.ok(!inWindow(winter, "2027-01-07") && !inWindow(winter, "2026-11-30"));
  assert.ok(inWindow({ from: "07-01", to: "08-31" }, "2026-08-15") && !inWindow({ from: "07-01", to: "08-31" }, "2026-09-01"));
  assert.ok(inWindow(null, "2026-03-03"), "no window: always");
});

test("a set is on in its window unless switched off in data, and a switch overrides", () => {
  const pkg = indexPackage(withWinter());
  assert.deepEqual(activeEventSets(pkg, { date: "2026-12-24" }), ["winter"]);
  assert.deepEqual(activeEventSets(pkg, { date: "2026-06-01" }), []);
  assert.deepEqual(activeEventSets(indexPackage(withWinter({ enabled: false })), { date: "2026-12-24" }), [], "switched off in content");
  assert.deepEqual(activeEventSets(pkg, { date: "2026-12-24", switches: { winter: false } }), []);
});

test("a run with the set on deals its events and perks; without it, never", () => {
  const env = envOf(withWinter());
  assert.equal(drawnFrom(env, [], "winter-"), 0);
  assert.ok(drawnFrom(env, ["winter"], "winter-") > 20, "the set's events are dealt");
  const offered = (sets) => { const seen = new Set(); for (let seed = 1; seed <= 60; seed += 1) for (const id of simulateChapter(env, { arcId: "arc-parry", chapterId: "parry-1", seed: seed * 31, carry: { eventSets: sets } }).state.perksOffered) seen.add(id); return seen; };
  assert.ok(!offered([]).has("winter-perk-eggnog"));
  assert.ok(offered(["winter"]).has("winter-perk-eggnog"));
});

test("a replace-global set mutes the general pool while it runs", () => {
  const env = envOf(withWinter({ mode: "replace-global" }));
  // Dealt from the general pool itself (a chain's follow-up may still live there).
  const globalIds = new Set(env.pkg.pools.get("global").filter((id) => !env.pkg.events.get(id).chainOnly));
  let general = 0;
  for (let seed = 1; seed <= 30; seed += 1) general += simulateChapter(env, { arcId: "arc-parry", chapterId: "parry-1", seed: seed * 7919, carry: { eventSets: ["winter"] } }).state.eventsSeen.filter((id) => globalIds.has(id)).length;
  assert.equal(general, 0);
});

test("the sets a run began with are kept on it, so a replay deals the same events", () => {
  const env = envOf(withWinter());
  const run = simulateChapter(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 4242, carry: { eventSets: ["winter"] } });
  assert.deepEqual(run.start.eventSets, ["winter"]);
  assert.deepEqual(replay(env, run.start, run.actions).eventsSeen, run.state.eventsSeen);
  assert.deepEqual(createChapterRun(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 1, carry: { eventSets: ["no-such-set"] } }).eventSets, [], "an unknown set is ignored");
  assert.deepEqual(bandFailures(simulateMany(env, { arcId: "arc-parry", chapterId: "parry-1", carry: { eventSets: ["winter"] } }, 60)).filter((line) => !/goal|reach/.test(line)), [], "the chapter stays in band with the set on");
});

test("local events unlock for new runs without changing earlier chapter deals", () => {
  const raw = unstagedRaw(); // a later act's chapter, staging off: what its events do once it ships
  const chapter = raw.chapters.find(({ chapter }) => chapter.id === "ch-021-1");
  const options = { arcId: "arc-021", chapterId: chapter.chapter.id, seed: 211 };
  assert.ok(chapter.chapter.events.newRunMix.chapter > 0);
  const env = envOf(raw);
  const legacy = structuredClone(raw);
  legacy.chapters.find(({ chapter }) => chapter.id === options.chapterId).events = [];
  const legacyEnv = envOf(legacy);
  const deal = (env, state) => {
    for (let draw = 0; draw < 8; draw += 1) dealEvent(env, state, []);
    return state.eventsSeen;
  };
  const oldStart = createChapterRun(env, options);
  assert.deepEqual(deal(env, oldStart), deal(legacyEnv, createChapterRun(legacyEnv, options)));

  const saga = startRun(env, emptySaga(), options.arcId, options.chapterId, options.seed);
  const stored = JSON.parse(JSON.stringify(saga.run));
  assert.deepEqual(stored.carry.eventMix, chapter.chapter.events.newRunMix);
  const hits = deal(env, runState(env, stored));
  assert.ok(hits.some((id) => chapter.events.some((event) => event.id === id)));
  const nextWeights = structuredClone(raw);
  nextWeights.chapters.find(({ chapter }) => chapter.id === options.chapterId).chapter.events.newRunMix = { chapter: 0, act: 1, global: 0 };
  const reloaded = envOf(nextWeights);
  assert.deepEqual(deal(reloaded, runState(reloaded, stored)), hits);
});

test("the validator checks a set's window, mode, weight, id and perks", () => {
  const refs = loadRefs(".");
  assert.deepEqual(checkPackage(withWinter(), refs).errors, []);
  const errors = checkPackage(withWinter({ window: { from: "December", to: "01-06" }, mode: "sometimes", weight: 2, id: "summer" }), refs).errors.join("\n");
  for (const pattern of [/a window is/, /mode is add or replace-global/, /weight is the set's share/, /must match its file name/]) assert.match(errors, pattern);
});
