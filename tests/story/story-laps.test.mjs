// Lap mutations (framework §3.5, SM2-225): the board changes as each new lap begins, from data. The package's lap
// mutations (shops restock, a visited event becomes a Carbon challenge, a new notice is planted ahead, won fights become
// training, a door is propped open) join a chapter's own; each is announced only when it changed a space, and the board
// marks those spaces as new this lap. A Carbon challenge is optional and never costs the run.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, demoRaw, testEnv, testRaw } from "../helpers/story-fixtures.mjs";
import { createChapterRun, describe, step } from "../../engine/story/chapter-run.mjs";
import { simulateMany, SIM_FLOORS } from "../../engine/story/sim.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";

const TEST = testEnv();
const fresh = (env = TEST, seed = 7) => createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed });
/** Throws a fixed die and keeps it: the peg moves exactly `steps`. */
const moveBy = (env, state, steps) => step(env, { ...state, thrown: { pair: [0, 1], results: [{ die: "d6", steps }, { die: "d6", steps }] } }, { type: "keep", index: 0 });
/** Walks the peg onto the Front Desk from the last space of the ring: a new lap begins. */
const newLap = (env, state) => moveBy(env, { ...state, peg: "t23" }, 1);

test("every demo chapter changes at least three spaces as each new lap begins (the sim's floor)", () => {
  const env = demoEnv();
  for (const arc of env.pkg.arcs.values()) for (const chapterId of arc.chapters) {
    if (!env.pkg.chapters.get(chapterId)?.board) continue;
    const { lapChanges } = simulateMany(env, { arcId: arc.id, chapterId }, 40);
    assert.ok(lapChanges.laps > 0, chapterId);
    assert.ok(lapChanges.median >= SIM_FLOORS.lapChanges, `${chapterId}: median ${lapChanges.median}`);
    assert.ok(lapChanges.thin / lapChanges.laps <= SIM_FLOORS.thinLapShare, `${chapterId}: ${lapChanges.thin} thin laps`);
  }
});

test("a visited event becomes a Carbon challenge, won fights become training, the shop restocks: announced and marked new", () => {
  let state = fresh();
  state = { ...state, visited: { ...state.visited, t02: 1 }, bouts: [{ kind: "fight", tile: "t04", won: true, opponentId: "x", attempt: 0, hpAfter: 20, how: "hand" }], tiles: { t05: { stock: [{ label: "old" }] } } };
  const { state: after, log } = newLap(TEST, state);
  const announced = log.filter((entry) => entry.kind === "mutation");
  assert.ok(announced.length >= 3, announced.map((entry) => entry.label).join(", "));
  const spaces = describe(TEST, after).spaces;
  const kind = (id) => spaces.find((space) => space.id === id).kind;
  const carbon = log.find((entry) => entry.kind === "transform" && entry.to === "carbon");
  assert.ok(carbon, "a visited event turned into a Carbon challenge");
  assert.equal(carbon.at, "t02", "the only visited event");
  assert.equal(kind("t02"), "carbon");
  assert.equal(kind("t04"), "training", "the won fight's space is training now");
  assert.equal(kind("t22"), "bout", "a fight not yet won stays a fight");
  assert.equal(after.tiles.t05.stock, null, "the shop restocked");
  for (const entry of announced) for (const id of entry.spaces) assert.ok(spaces.find((space) => space.id === id).fresh, `${id} is marked new this lap`);
  assert.ok(spaces.filter((space) => space.fresh).length >= 3);
  // One lap later, the marks belong to that lap's changes only.
  const later = newLap(TEST, { ...after, queue: [] }).state;
  assert.ok(!describe(TEST, later).spaces.find((space) => space.id === "t04").fresh);
});

test("a mutation that changes nothing is not announced, and a chapter may switch the package's mutations off", () => {
  const raw = testRaw();
  // No visited event, no won fight, no door the lap could open: those three stay silent.
  const quiet = newLap(TEST, fresh()).log.filter((entry) => entry.kind === "mutation").map((entry) => entry.label);
  for (const label of ["Fights you won are training mats now", "A Carbon challenge waits where an event was"]) assert.ok(!quiet.includes(label), label);
  raw.chapters[0].chapter.laps = { ...raw.chapters[0].chapter.laps, defaultMutations: false };
  const off = testEnv(raw);
  assert.equal(newLap(off, fresh(off)).log.filter((entry) => entry.kind === "mutation").length, 0);
});

test("a Carbon challenge is optional, off the docket, pays a card pick, and a loss halves HP but never ends the run", () => {
  let state = { ...fresh(), peg: "t01", tiles: { t02: { kind: "carbon" } }, hp: 20 };
  state = moveBy(TEST, state, 1).state;
  const challenge = state.queue[0];
  assert.equal(challenge.space, "carbon");
  assert.ok(challenge.options.some((option) => option.walkAway), "it can be turned down");
  const walked = step(TEST, state, { type: "choose", option: challenge.options.findIndex((option) => option.walkAway) }).state;
  assert.equal(walked.queue.length, 0);
  const taken = step(TEST, state, { type: "choose", option: 0 }).state;
  assert.equal(taken.queue[0].boutKind, "carbon");
  assert.deepEqual(taken.docket, state.docket, "off the docket");
  const spares = taken.tokens.spareUniform;
  const lost = step(TEST, taken, { type: "boutResult", won: false, hpAfter: 0 }).state;
  assert.equal(lost.status, "active");
  assert.equal(lost.hp, 10);
  assert.equal(lost.tokens.spareUniform, spares, "no Spare Uniform spent");
  const won = step(TEST, taken, { type: "boutResult", won: true, hpAfter: 15 }).state;
  assert.ok(won.queue.some((entry) => entry.kind === "choice" && entry.options.some((option) => option.card)), "a card pick");
});

test("story:check rejects a transform that touches the board's skeleton or an unknown where", () => {
  const raw = demoRaw();
  raw.package.rules = { ...raw.package.rules, lapMutations: [{ label: "Bad", effects: [{ kind: "board.transform", from: "story", tileKind: "event" }, { kind: "board.transform", from: "event", tileKind: "carbon", where: "seen" }] }] };
  const { errors } = checkPackage(raw, loadRefs("."));
  assert.ok(errors.some((line) => line.includes("rules.lapMutations[0].effects[0].from")), errors.join("\n"));
  assert.ok(errors.some((line) => line.includes("rules.lapMutations[0].effects[1].where")), errors.join("\n"));
  // The demo package as shipped is clean, and indexes with the default mutations.
  assert.deepEqual(checkPackage(demoRaw(), loadRefs(".")).errors, []);
  assert.ok(indexPackage(demoRaw()).rules.lapMutations.length >= 3);
});
