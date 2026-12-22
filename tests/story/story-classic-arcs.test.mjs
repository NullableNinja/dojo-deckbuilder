// Every fighter's chapters are Story Mode arcs (owner, Dec 12: the Classic boards retire, nothing playable is lost).
// scripts/story/story-classic-plan.mjs builds them from the Classic boards' data: one arc per fighter, one chapter per Living
// Dojo chapter with that chapter's opponent as its boss and its act's terms, then a closing chapter; an act opens as it
// did on the Classic boards.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unstagedEnv } from "../helpers/story-fixtures.mjs";
import { emptySaga, recordChapterResult, sagaSpine } from "../../engine/story/saga.mjs";
import { livingDojoNodesOf } from "../../engine/story/package.mjs";

const STORY = JSON.parse(readFileSync("content/story/story-mode.json", "utf8"));
// Later acts once they ship: the package with its staging off (what players can play today: story-availability.test.mjs).
const ENV = unstagedEnv();
const PKG = ENV.pkg;
const arcOf = (fighterId) => [...PKG.arcs.values()].find((arc) => arc.protagonistId === fighterId);

test("every fighter the Classic boards held has an arc, with every Living Dojo chapter on it", () => {
  // One arc per fighter, and the Renewal Hearing (tests/story/story-hearing.test.mjs).
  assert.equal(PKG.arcs.size, STORY.campaigns.length + 1);
  for (const campaign of STORY.campaigns) {
    const arc = arcOf(campaign.id);
    assert.ok(arc, campaign.id);
    assert.equal(arc.act, campaign.act, campaign.id);
    const nodes = arc.chapters.flatMap((id) => livingDojoNodesOf(PKG.chapters.get(id)));
    assert.deepEqual(nodes, campaign.chapters.map((chapter) => chapter.nodeId), `${campaign.id}: chapter completion files the same Living Dojo nodes`);
    for (const chapterId of arc.chapters) assert.ok(PKG.chapters.get(chapterId).playable, chapterId);
  }
});

test("a cut chapter's boss is its Classic opponent, at its act's chapter difficulty; the fights draw from the act", () => {
  for (const campaign of STORY.campaigns) {
    const arc = arcOf(campaign.id);
    if (!arc.chapters.some((id) => PKG.chapters.get(id).source === "classic")) continue;
    const act = STORY.acts.find((entry) => entry.id === campaign.act);
    const actFighters = new Set(STORY.campaigns.filter((other) => other.act === campaign.act).map((other) => other.id));
    campaign.chapters.forEach((node, index) => {
      const chapter = PKG.chapters.get(arc.chapters[index]);
      assert.equal(chapter.bouts.boss.opponentId, node.opponentId, chapter.id);
      assert.equal(chapter.bouts.boss.difficulty, act.chapters.difficulty, chapter.id);
      assert.ok(chapter.bouts.fights.opponents.every((id) => actFighters.has(id) && id !== campaign.id), chapter.id);
    });
  }
});

test("key testimony opens in order without requiring side arcs", () => {
  const spine = (saga) => new Map(sagaSpine(PKG, saga).map((arc) => [arc.id, arc.open]));
  const fresh = spine(emptySaga(PKG));
  assert.deepEqual([...fresh].filter(([, open]) => open).map(([id]) => id), ["arc-parry"]);
  let saga = emptySaga(PKG);
  const keyArcs = STORY.campaigns.filter((campaign) => campaign.path === "key").map((campaign) => arcOf(campaign.id));
  for (const [index, arc] of keyArcs.entries()) {
    const open = spine(saga);
    assert.equal(open.get(arc.id), true, arc.id);
    assert.ok(keyArcs.slice(index + 1).every((later) => !open.get(later.id)), `${arc.id}: later testimony stays locked`);
    for (const chapterId of arc.chapters) saga = recordChapterResult(PKG, saga, { arcId: arc.id, chapterId, won: true }).saga;
  }
  assert.equal(spine(saga).get("arc-hearing"), true);
});

test("a previously started testimony can still be resumed or replayed", () => {
  // The last key testimony that still has Classic chapters (Act II's key line is all one-chapter cases now).
  const classicKeyArcs = STORY.campaigns.filter((campaign) => campaign.path === "key").map((campaign) => arcOf(campaign.id));
  const arc = classicKeyArcs.filter((entry) => entry?.chapters.length > 1).at(-1);
  const chapterId = arc.chapters[0];
  const empty = emptySaga(PKG);
  const open = (saga) => sagaSpine(PKG, saga).find((entry) => entry.id === arc.id);
  assert.equal(open(empty).open, false);
  assert.equal(open({ ...empty, run: { arcId: arc.id, chapterId } }).chapters[0].open, true);
  assert.equal(open({ ...empty, parkedRun: { arcId: arc.id, chapterId } }).chapters[0].open, true);
  const won = recordChapterResult(PKG, empty, { arcId: arc.id, chapterId, won: true }).saga;
  assert.equal(open(won).chapters[1].open, true);
});

test("the plan names no fighter, card or chapter: every choice is read from the data or taken by position", () => {
  const source = readFileSync("scripts/story/story-classic-plan.mjs", "utf8").replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "");
  assert.doesNotMatch(source, /DDB-|CHR-|\d{3}-chapter/);
});
