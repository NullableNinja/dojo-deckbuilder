// A chapter's breather before its boss (`bouts.boss.recover.hpAtLeast`): a run that reaches the open gate hurt is
// raised to that share of its max HP before the boss bout is dealt; a run above it is left alone; and story:check
// holds the share to (0, 1]. Data only: no chapter is named in the engine.
import test from "node:test";
import assert from "node:assert/strict";
import { CATALOG, demoRaw } from "../helpers/story-fixtures.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";

const CHAPTER = "bento-1";

function withBreather(recover) {
  const raw = demoRaw();
  const entry = raw.chapters.find(({ chapter }) => chapter.id === CHAPTER);
  if (recover === undefined) delete entry.chapter.bouts.boss.recover; else entry.chapter.bouts.boss.recover = recover;
  return raw;
}

/** Plays Auto, winning every bout at 1 HP, until the boss bout is queued; returns the run's HP then and its log. */
function hpAtBoss(raw) {
  const env = { pkg: indexPackage(raw), catalog: CATALOG };
  let state = createChapterRun(env, { arcId: "arc-bento", chapterId: CHAPTER, seed: 7 });
  const log = [];
  for (let guard = 0; guard < 3000 && state.status === "active"; guard += 1) {
    const head = state.queue[0];
    if (head?.kind === "bout" && head.boutKind === "boss") return { hp: state.hp, maxHp: state.maxHp, log };
    const action = head?.kind === "bout" ? { type: "boutResult", won: true, hpAfter: 1, how: "sim" } : autoAction(env, state);
    const next = step(env, state, action);
    log.push(...(next.log ?? []));
    state = next.state;
  }
  throw new Error("the run never reached its boss");
}

test("a run that reaches the gate hurt is raised to the breather's share of max HP", () => {
  const { hp, maxHp, log } = hpAtBoss(withBreather({ hpAtLeast: 1 }));
  assert.equal(hp, maxHp);
  assert.ok(log.some((entry) => entry.kind === "bossRecover" && entry.to === hp));
});

test("without a breather the run meets its boss as it arrived", () => {
  const { hp, maxHp } = hpAtBoss(withBreather(undefined));
  assert.ok(hp < maxHp, "the fixture arrives hurt, so the breather is what lifts it");
});

test("story:check holds the breather's share to more than 0 and at most 1", () => {
  const refs = loadRefs(".");
  const errorsFor = (recover) => checkPackage(withBreather(recover), refs).errors.filter((line) => line.includes("bouts.boss.recover"));
  assert.deepEqual(errorsFor({ hpAtLeast: 0.75 }), []);
  assert.equal(errorsFor({ hpAtLeast: 0 }).length, 1);
  assert.equal(errorsFor({ hpAtLeast: 1.5 }).length, 1);
});
