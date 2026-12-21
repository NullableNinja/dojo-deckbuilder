// The Renewal Hearing and the act elites, hosted in the Saga (owner, Dec 12: the Classic boards retire, nothing playable
// is lost). The hearing is the last arc (scripts/story/story-classic-plan.mjs hearingArc): it opens when the finale act's key
// arcs are complete; each claim is answered by presenting an exhibit; its final bout is a Boss fight against the
// finale's Boss profile. Every act elite is the Boss fight of the chapter it stood before on the Classic boards.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unstagedEnv } from "../helpers/story-fixtures.mjs";
import { emptySaga, recordChapterResult, sagaSpine } from "../../engine/story/saga.mjs";
import { createChapterRun } from "../../engine/story/chapter-run.mjs";
import { finishScene } from "../../engine/story/scenes.mjs";
import { bossPreview } from "../../engine/story/bouts.mjs";
import { boutSeating } from "../../app/story/story-seating.ts";
import { livingDojoNodesOf } from "../../engine/story/package.mjs";

const STORY = JSON.parse(readFileSync("content/story/story-mode.json", "utf8"));
// Later acts once they ship: the package with its staging off (what players can play today: story-availability.test.mjs).
const ENV = unstagedEnv();
const HEARING = ENV.pkg.arcs.get("arc-hearing");
const arcOf = (fighterId) => [...ENV.pkg.arcs.values()].find((arc) => arc.protagonistId === fighterId);

test("the hearing is the last arc and opens once every key arc of the finale's act is complete", () => {
  const keys = STORY.campaigns.filter((campaign) => campaign.act === STORY.finale.act && campaign.path === "key").sort((a, b) => a.order - b.order);
  assert.ok(HEARING);
  assert.equal(HEARING.protagonistId, keys.at(-1).id);
  assert.deepEqual(HEARING.opensAfter, { allOf: keys.map((campaign) => ({ arcComplete: arcOf(campaign.id).id })) });
  const open = (saga) => sagaSpine(ENV.pkg, saga).find((arc) => arc.id === HEARING.id).open;
  let saga = emptySaga(ENV.pkg);
  assert.equal(open(saga), false);
  for (const [index, campaign] of keys.entries()) {
    const arc = arcOf(campaign.id);
    for (const chapterId of arc.chapters) saga = recordChapterResult(ENV.pkg, saga, { arcId: arc.id, chapterId, won: true }).saga;
    assert.equal(open(saga), index === keys.length - 1, `${index + 1} of ${keys.length} key arcs complete`);
  }
});

test("every claim is answered by presenting an exhibit: the right one takes the ruling; a wrong one gets the dry line and a second try", () => {
  const claimsSeen = [];
  for (const chapterId of HEARING.chapters) {
    const chapter = ENV.pkg.chapters.get(chapterId);
    for (const [sceneId, scene] of Object.entries(chapter.script.scenes)) {
      const choice = (scene.beats ?? []).find((beat) => beat.kind === "choice");
      if (!choice || sceneId.endsWith("-again")) continue;
      const claim = STORY.finale.claims.find((entry) => scene.legacyIds?.includes(`finale:claim:${entry.id}`));
      assert.ok(claim, sceneId);
      claimsSeen.push(claim.id);
      const right = STORY.corkboard.find((item) => item.exhibit === claim.exhibit).title;
      assert.ok(choice.options.length >= 2 && choice.options.length <= 3);
      assert.equal(choice.options.find((option) => option.label === right).goto, `${sceneId}-ruled`);
      // Right first time: the ruling and the claim's flag.
      const first = createChapterRun(ENV, { arcId: HEARING.id, chapterId, seed: 3 });
      finishScene(ENV, first, sceneId, [{ scene: sceneId, beat: choice.id, option: choice.options.findIndex((option) => option.label === right) }], []);
      assert.ok(first.flags.includes(`arc.hearing-${claim.id}`) && first.seenScenes.includes(`${sceneId}-ruled`));
      // Wrong, then right on the second try.
      const wrong = choice.options.findIndex((option) => option.label !== right);
      const again = chapter.script.scenes[`${sceneId}-again`].beats.find((beat) => beat.kind === "choice");
      const second = createChapterRun(ENV, { arcId: HEARING.id, chapterId, seed: 3 });
      finishScene(ENV, second, sceneId, [
        { scene: sceneId, beat: choice.id, option: wrong },
        { scene: `${sceneId}-again`, beat: again.id, option: again.options.findIndex((option) => option.label === right) },
      ], []);
      assert.ok(second.flags.includes(`arc.hearing-${claim.id}`) && second.seenScenes.includes(`${sceneId}-again`));
    }
  }
  assert.deepEqual(claimsSeen.sort(), STORY.finale.claims.map((claim) => claim.id).sort());
});

test("the hearing's final bout is a Boss fight against the finale's Boss profile, on its stage, with its encounter", () => {
  const finalId = HEARING.chapters.find((id) => ENV.pkg.chapters.get(id).bouts.boss.bossProfileId);
  const state = createChapterRun(ENV, { arcId: HEARING.id, chapterId: finalId, seed: 5 });
  const setup = bossPreview(ENV, state);
  assert.equal(setup.opponentId, STORY.finale.boss.bossProfileId);
  const { corner, ...boss } = setup.bossFight;
  assert.deepEqual(boss, { bossProfileId: STORY.finale.boss.bossProfileId, stage: STORY.finale.boss.stage, encounter: STORY.finale.boss.encounter });
  // A Boss fight seats a corner of three: the protagonist and the chapter's own two fighters.
  assert.deepEqual(corner, ENV.pkg.chapters.get(finalId).bouts.fights.opponents.slice(0, 2));
  const seating = boutSeating(setup);
  assert.equal(seating.mode, "dojo-drama");
  assert.deepEqual(seating.fighters, [HEARING.protagonistId]);
  assert.deepEqual(seating.rosters, [[HEARING.protagonistId, ...corner]]);
  assert.deepEqual(seating.bossProfiles, [STORY.finale.boss.bossProfileId]);
  assert.equal(seating.position.seats.length, 1, "the Boss keeps its own HP");
});

test("every act elite is the Boss fight of the chapter it stood before; a plain bout stays a Quick Duel", () => {
  for (const act of STORY.acts) for (const elite of act.elites) {
    const chapter = [...ENV.pkg.chapters.values()].find((entry) => livingDojoNodesOf(entry).includes(elite.placement.node));
    assert.ok(chapter, elite.placement.node);
    assert.equal(chapter.bouts.elite.bossProfileId, elite.bossProfileId, chapter.id);
    assert.equal(chapter.bouts.elite.opponentId, elite.bossProfileId);
    assert.deepEqual(chapter.bouts.elite.encounter, elite.encounter);
  }
  const plain = boutSeating({ protagonistId: "A", opponentId: "B", seats: [{ hp: 3 }, { hp: 4 }] });
  assert.deepEqual(plain, { mode: "quick-duel", fighters: ["A", "B"], position: { seats: [{ hp: 3 }, { hp: 4 }] } });
});

test("a Boss fight's corner reaches the mat's launch and its run strip; its between-stage heals never raise the run's HP", async () => {
  await import("../helpers/tsx-hooks.mjs"); // resolves the app's extensionless imports and virtual:saga-cards
  const { boutContext } = await import("../../app/story/story-launch.ts");
  const { fileBout } = await import("../../engine/story/bouts.mjs");
  const elite = STORY.acts[0].elites[0];
  const chapter = [...ENV.pkg.chapters.values()].find((entry) => livingDojoNodesOf(entry).includes(elite.placement.node));
  const arcId = ENV.pkg.arcOfChapter.get(chapter.id);
  const state = createChapterRun(ENV, { arcId, chapterId: chapter.id, seed: 2 });
  const pending = { kind: "bout", boutKind: "elite", tile: null, attempt: 0, opponentId: chapter.bouts.elite.opponentId };
  state.queue.unshift(pending);
  const { boutSetup } = await import("../../engine/story/bouts.mjs");
  const setup = boutSetup(ENV, state);
  assert.equal(setup.bossFight.corner.length, 2);
  // The mat seats one roster of three (protagonist first), the setup app/mat/mat-session.ts turns into a Boss Blitz team.
  const seating = boutSeating(setup);
  assert.deepEqual(seating.rosters[0], [setup.protagonistId, ...setup.bossFight.corner]);
  const strip = boutContext(ENV, state, setup).facts;
  assert.ok(strip.some((fact) => fact.label === "Corner" && fact.value.split(" / ").length === 3), JSON.stringify(strip));
  assert.match(strip[0].value, /Boss fight$/);
  // Won on more HP than it started (the stage-clear heal): the run keeps what it brought in.
  const before = state.hp - 5;
  state.hp = before;
  fileBout(ENV, state, state.queue.shift(), { won: true, hpAfter: before + 4, how: "hand" }, [], () => {});
  assert.equal(state.bouts.at(-1).hpAfter, before, "the bout is filed at the HP the run brought in");
});

test("a Boss fight won without losing HP reads 'no HP lost', never 'about −0 HP'", async () => {
  const { boutOdds } = await import("../../engine/story/odds.mjs");
  // Every seed won on more HP than it started (a Boss fight's stage heals): nothing lost.
  const odds = boutOdds({ seats: [{ hp: 18 }] }, () => ({ won: true, hpAfter: 24 }), [1, 2, 3]);
  assert.deepEqual(odds, { win: 1, hpLost: 0, runs: 3 });
  const sheet = readFileSync("app/story/story-sheet.tsx", "utf8");
  assert.match(sheet, /odds\.hpLost > 0 \? ` · about −\$\{odds\.hpLost\} HP on a win` : " · no HP lost on a win"/);
});
