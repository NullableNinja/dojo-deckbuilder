// Every fighter's chapters are Story Mode arcs (owner, Dec 12: the Classic boards retire, nothing playable is lost).
// scripts/story/story-classic-plan.mjs builds them from the Classic boards' data: one arc per fighter, one chapter per Living
// Dojo chapter with that chapter's opponent as its boss and its act's terms, then a closing chapter; an act opens as it
// did on the Classic boards.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { emptySaga, recordChapterResult, sagaSpine } from "../../engine/story/saga.mjs";

const STORY = JSON.parse(readFileSync("content/story/story-mode.json", "utf8"));
const ENV = demoEnv();
const PKG = ENV.pkg;
const arcOf = (fighterId) => [...PKG.arcs.values()].find((arc) => arc.protagonistId === fighterId);

test("every fighter the Classic boards held has an arc, with every Living Dojo chapter on it", () => {
  // One arc per fighter, and the Renewal Hearing (tests/story/story-hearing.test.mjs).
  assert.equal(PKG.arcs.size, STORY.campaigns.length + 1);
  for (const campaign of STORY.campaigns) {
    const arc = arcOf(campaign.id);
    assert.ok(arc, campaign.id);
    assert.equal(arc.act, campaign.act, campaign.id);
    const nodes = arc.chapters.map((id) => PKG.chapters.get(id).livingDojoNode).filter(Boolean);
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

test("acts open as they did on the Classic boards: Act I from Parry's arc, a later act once the act before is filed", () => {
  const spine = (saga) => new Map(sagaSpine(PKG, saga).map((arc) => [arc.id, arc.open]));
  const fresh = spine(emptySaga(PKG));
  assert.deepEqual([...fresh].filter(([, open]) => open).map(([id]) => id), ["arc-parry"]);
  // Winning every chapter of Act I's key arcs opens Act II; Act III stays shut.
  let saga = emptySaga(PKG);
  for (const campaign of STORY.campaigns.filter((entry) => entry.act === "I" && entry.path === "key")) {
    const arc = arcOf(campaign.id);
    for (const chapterId of arc.chapters) saga = recordChapterResult(PKG, saga, { arcId: arc.id, chapterId, won: true }).saga;
  }
  const after = spine(saga);
  for (const campaign of STORY.campaigns) {
    const open = after.get(arcOf(campaign.id).id);
    if (campaign.act === "II") assert.equal(open, true, campaign.id);
    if (campaign.act === "III") assert.equal(open, false, campaign.id);
  }
});

test("the plan names no fighter, card or chapter: every choice is read from the data or taken by position", () => {
  const source = readFileSync("scripts/story/story-classic-plan.mjs", "utf8").replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "");
  assert.doesNotMatch(source, /DDB-|CHR-|\d{3}-chapter/);
});
