// A writer can add a chapter in data alone: tests/fixtures/story-packages/late-shift is a tiny Story Package written
// only as JSON files (no code), the way a finished story will be delivered. It loads through the same folder loader,
// passes the validator, plays to its end headlessly, replays from its seed, and pays Gold Stars once.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { indexPackage, resolveSpeaker } from "../../engine/story/package.mjs";
import { createChapterRun, describe, replay } from "../../engine/story/chapter-run.mjs";
import { simulateChapter, simulateMany } from "../../engine/story/sim.mjs";
import { emptySaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { loadCatalog, loadPackageDir, loadRefs } from "../../scripts/lib/story-package-fs.mjs";

const FOLDER = "tests/fixtures/story-packages/late-shift";
const RAW = loadPackageDir(FOLDER);
const ENV = { pkg: indexPackage(RAW), catalog: loadCatalog(".") };
const LATE_1 = { arcId: "arc-late", chapterId: "late-1" };

test("a package written only in JSON passes the validator with no errors", () => {
  assert.deepEqual(checkPackage(RAW, loadRefs(".")).errors, []);
});

test("no engine or loader code names the writer's package, arc, chapters or scenes", () => {
  const names = ["late-shift", "arc-late", "late-1", "late1."];
  // Every .mjs below each folder: the scripts keep their code in subfolders (scripts/story, scripts/lib), none at the top.
  for (const dir of ["engine/story", "scripts"]) {
    const files = readdirSync(dir, { recursive: true }).filter((file) => file.endsWith(".mjs"));
    assert.ok(files.length > 0, `${dir} has loader code to read`);
    for (const name of files) {
      const source = readFileSync(`${dir}/${name}`, "utf8");
      for (const id of names) assert.ok(!source.includes(id), `${dir}/${name} names ${id}`);
    }
  }
});

test("the writer's chapter plays headlessly to its end: no soft-locks, every bout has an opponent, a run replays from its seed", () => {
  const summary = simulateMany(ENV, LATE_1, 60);
  assert.equal(summary.softLocks, 0);
  assert.equal(summary.repeats, 0);
  assert.equal(summary.badOpponents, 0);
  assert.ok(summary.reachedGate > 0 && summary.winRate > 0, "some runs reach the boss and win");
  const run = simulateChapter(ENV, { ...LATE_1, seed: 4242 });
  assert.notEqual(run.state.status, "active");
  assert.deepEqual(replay(ENV, run.start, run.actions), run.state);
  assert.ok(run.state.bouts.every((bout) => bout.opponentId && bout.opponentId !== "DDB-CHR-CORE-001"));
});

test("the writer's numbers drive the run: aliases resolve, and the gate text reads the chapter's own lap count", () => {
  assert.equal(resolveSpeaker(ENV.pkg, "LEAD"), "DDB-CHR-CORE-001");
  assert.equal(resolveSpeaker(ENV.pkg, "DDB-CHR-CORE-014"), "DDB-CHR-CORE-014");
  const start = createChapterRun(ENV, { ...LATE_1, seed: 1 });
  assert.equal(describe(ENV, start).gate.text, "Gate closed: 2 story stops and 2 laps to go.");
  const oneLap = structuredClone(RAW);
  oneLap.chapters.find((entry) => entry.chapter.id === "late-1").chapter.laps.gateOpens.allOf[1].lapsDone = 1;
  const env = { ...ENV, pkg: indexPackage(oneLap) };
  assert.equal(describe(env, createChapterRun(env, { ...LATE_1, seed: 1 })).gate.text, "Gate closed: 2 story stops and 1 lap to go.");
});

test("winning the writer's chapter pays its Gold Stars once, to the protagonist", () => {
  const won = recordChapterResult(ENV.pkg, emptySaga(ENV.pkg), { ...LATE_1, won: true });
  assert.deepEqual(won.grants.map((grant) => grant.rewards), [[{ kind: "forgeMaterial", id: "gold-star", amount: 2, for: "DDB-CHR-CORE-001" }]]);
  assert.equal(recordChapterResult(ENV.pkg, won.saga, { ...LATE_1, won: true }).grants.length, 0);
  assert.equal(won.saga.arcs["arc-late"].complete, false, "planned chapters keep the arc open");
});
