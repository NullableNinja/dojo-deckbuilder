// "Next on the docket" (framework §6.5, SM2-160, SM2-033): one line, the engine's, on Home and on the receipt: the run
// in progress (linking to its board), else the next open chapter, else caught up.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, unstagedEnv, CLASSIC } from "../helpers/story-fixtures.mjs";
const PKG = demoEnv().pkg;
import { emptySaga, nextOnDocket, recordChapterResult, sagaSpine } from "../../engine/story/saga.mjs";
import { docketFor } from "../../app/story/story-docket-words.ts";
const docketFrom = (text) => docketFor(PKG, text);



test("the docket is the run in progress, else the first open chapter not won, else caught up", () => {
  const saga = emptySaga(PKG);
  assert.deepEqual(nextOnDocket(PKG, saga), { kind: "chapter", arcId: "arc-parry", chapterId: "parry-1", snapshot: null });
  const won = recordChapterResult(PKG, saga, { arcId: "arc-parry", chapterId: "parry-1", won: true }).saga;
  assert.equal(nextOnDocket(PKG, won).chapterId, "bento-1", "Parry hands off to Bento's side of the same lunch rush");
  const running = { ...won, run: { arcId: "arc-006", chapterId: "ch-006-1", seed: 3, actions: [], carry: {}, snapshot: { lap: 2, hp: 18, maxHp: 25, level: 3, peg: "t04" }, bout: null } };
  assert.equal(nextOnDocket(PKG, running).kind, "run");
  let all = saga;
  for (const arc of PKG.arcs.values()) for (const chapterId of arc.chapters) if (PKG.chapters.get(chapterId)?.board) all = recordChapterResult(PKG, all, { arcId: arc.id, chapterId, won: true }).saga;
  assert.equal(nextOnDocket(PKG, all).kind, "caught-up");
});

test("Home's line reads the save alone (no scripts or boards) and links the run straight to its board", () => {
  const fresh = docketFrom(null);
  assert.equal(fresh.line, `Next on the docket: ${PKG.chapters.get("parry-1").title}`, "a one-chapter case is named by its title alone");
  assert.deepEqual(fresh.route, { page: "campaigns", story: {} });
  const saga = { ...emptySaga(PKG), run: { arcId: "arc-006", chapterId: "ch-006-1", seed: 3, actions: [], carry: {}, snapshot: { lap: 2, hp: 18, maxHp: 25, level: 3, peg: "t04" }, bout: null } };
  const running = docketFrom(JSON.stringify(saga));
  assert.equal(running.line, `Continue ${PKG.chapters.get("ch-006-1").title}`);
  assert.equal(running.detail, "Lap 2 · 18/25 HP · level 3");
  assert.deepEqual(running.route, { page: "campaigns", story: { view: "board" } });
  assert.ok(running.inProgress);
  assert.equal(running.fighterId, PKG.arcs.get("arc-006").protagonistId);
  const locked = { ...saga, run: { ...saga.run, arcId: CLASSIC.arcId, chapterId: CLASSIC.chapters[1] } };
  assert.doesNotMatch(docketFrom(JSON.stringify(locked)).line, /^Continue/, "a run left in a case now coming soon is never offered");
});

test("Home's line reads an old save against the current arcs: a half-finished arc retold as a case is not 'caught up'", () => {
  const old = { ...emptySaga(PKG), revision: 3, arcs: { "arc-parry": { chapters: { "parry-1": { won: true }, "parry-2": { won: true }, "parry-3": { won: true } }, complete: false, keepsake: null, card: null, flags: [] } } };
  const line = docketFrom(JSON.stringify(old));
  assert.doesNotMatch(line.line, /caught up/i);
  assert.match(line.line, /^Next on the docket: /);
});

test("RT-P4 for Act III: with Act II's key line filed and its side cases unplayed, Home and the picker open on the Baron's case", () => {
  const arcOf = (chapterId) => [...PKG.arcs.values()].find((arc) => arc.chapters.includes(chapterId)).id;
  const win = (saga, chapterId) => recordChapterResult(PKG, saga, { arcId: arcOf(chapterId), chapterId, won: true }).saga;
  const keyLine = ["parry-1", "bento-1", "ch-006-1", "ch-033-1", "ch-005-1", "ch-040-1", "ch-007-1", "ch-036-1", "ch-026-1"].reduce(win, emptySaga(PKG));
  const opened = docketFrom(JSON.stringify(keyLine));
  assert.equal(opened.line, `Act III is open: ${PKG.chapters.get("ch-002-1").title}`, "the key line comes before Act II's optional side cases");
  assert.equal(opened.detail, PKG.arcs.get("arc-002").title);
  assert.equal(nextOnDocket(PKG, keyLine).arcId, "arc-002");
  const spine = sagaSpine(PKG, keyLine);
  assert.equal(spine.find((arc) => arc.open && !arc.complete)?.id, "arc-002", "the picker lights the Baron's case first");
  for (const side of ["arc-031", "arc-037", "arc-012", "arc-019", "arc-018"]) assert.ok(spine.find((arc) => arc.id === side).open, `${side} stays open`);
});

test("RT-P4: with Act I filed, Home says Act II is open on its first live case; with every live case filed, the rest is coming soon", () => {
  const arcOf = (chapterId) => [...PKG.arcs.values()].find((arc) => arc.chapters.includes(chapterId)).id;
  const win = (saga, chapterId) => recordChapterResult(PKG, saga, { arcId: arcOf(chapterId), chapterId, won: true }).saga;
  const actOne = ["parry-1", "bento-1", "ch-006-1", "ch-033-1", "ch-005-1"].reduce(win, emptySaga(PKG));
  const opened = docketFrom(JSON.stringify(actOne));
  assert.equal(opened.line, `Act II is open: ${PKG.chapters.get("ch-040-1").title}`, "a one-chapter case is named by its title alone");
  assert.equal(opened.detail, PKG.arcs.get("arc-040").title);
  // Every live case filed: the cases still to ship are named, and the line points at what can be replayed.
  const waiting = docketFrom(JSON.stringify(["ch-040-1", "ch-007-1", "ch-036-1", "ch-026-1", "ch-031-1", "ch-037-1", "ch-012-1", "ch-019-1", "ch-018-1", "ch-002-1", "ch-028-1", "ch-039-1", "ch-025-1", "ch-015-1", "ch-034-1", "ch-009-1", "ch-041-1", "ch-013-1", "ch-024-1", "ch-032-1", "ch-035-1", "ch-011-1", "ch-029-1", "ch-021-1", "ch-004-1", "ch-003-1", "ch-016-1", "ch-010-1", "ch-038-1", "ch-027-1", "ch-022-1"].reduce(win, actOne)));
  assert.equal(waiting.line, "Act VI: coming soon");
  assert.equal(waiting.detail, "Replay a filed case while it is written");
  assert.deepEqual(waiting.route, { page: "campaigns", story: {} }, "to the Saga, where the filed cases replay");
  // With staging off (every case shipped), a case into Act II under way reads as the plain docket.
  const LATER = unstagedEnv().pkg;
  const later = recordChapterResult(LATER, actOne, { arcId: "arc-040", chapterId: "ch-040-1", won: true }).saga;
  assert.match(docketFor(LATER, JSON.stringify(later)).line, /^Next on the docket: /, "once Act II is under way the line is the plain docket");
  assert.match(docketFrom(JSON.stringify(win(emptySaga(PKG), "parry-1"))).line, /^Next on the docket: /, "Act I is the first act: it never 'opens'");
});
