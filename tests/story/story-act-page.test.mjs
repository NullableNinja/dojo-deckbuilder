// The Night Book page that closes an act (RT-P3): which page a Saga change files, story:check's rules for the pages,
// and the screen's order (the page, then the arc complete), its docked step and its still twin under reduced motion.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv, demoRaw } from "../helpers/story-fixtures.mjs";
import { emptySaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";
import { actNotices, actPageClosedBy } from "../../app/story/story-act-page.ts";
import { COMING_SOON_NEXT_STEP, comingSoonLine } from "../../app/story/story-docket-words.ts";

const PKG = demoEnv().pkg;
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const arcOf = (chapterId) => [...PKG.arcs.values()].find((arc) => arc.chapters.includes(chapterId)).id;
const win = (saga, chapterId) => recordChapterResult(PKG, saga, { arcId: arcOf(chapterId), chapterId, won: true }).saga;

test("closing Act I files its page; no other Act I completion does", () => {
  let saga = emptySaga(PKG);
  for (const chapterId of ["parry-1", "bento-1", "ch-006-1", "ch-033-1"]) {
    const before = saga;
    saga = win(saga, chapterId);
    assert.equal(actPageClosedBy(PKG, before, saga), null, chapterId);
  }
  const page = actPageClosedBy(PKG, saga, win(saga, "ch-005-1"));
  assert.equal(page.act, "I");
  assert.equal(page.title, "Act I filed");
  assert.equal(page.comingSoon, null, "Act II is live (Davey's case, S3): the page sends the player on");
  assert.equal(page.lines.length, 4);
  assert.ok(page.lines.every((line) => line.length <= 140));
});

test("closing Act II's key line files its page and sends the player on into Act III; no other Act II case does", () => {
  let saga = ["parry-1", "bento-1", "ch-006-1", "ch-033-1", "ch-005-1"].reduce(win, emptySaga(PKG));
  for (const chapterId of ["ch-040-1", "ch-007-1", "ch-036-1"]) {
    const before = saga;
    saga = win(saga, chapterId);
    assert.equal(actPageClosedBy(PKG, before, saga), null, chapterId);
  }
  const page = actPageClosedBy(PKG, saga, win(saga, "ch-026-1"));
  assert.equal(page.act, "II");
  assert.equal(page.title, "Act II filed");
  assert.equal(page.comingSoon, null, "Act III is live (the Baron's case, S4): the page sends the player on");
  assert.ok(page.lines.length >= 1 && page.lines.length <= 4);
  assert.ok(page.lines.every((line) => line.length <= 140));
  assert.ok(page.lines.every((line) => !/\bAct [IVX]+\b/.test(line)), "Ida's book never names an act");
});

test("closing Act III's key line files its page and sends the player on into Act IV; no other Act III key case does", () => {
  let saga = ["parry-1", "bento-1", "ch-006-1", "ch-033-1", "ch-005-1", "ch-040-1", "ch-007-1", "ch-036-1", "ch-026-1"].reduce(win, emptySaga(PKG));
  for (const chapterId of ["ch-002-1", "ch-028-1", "ch-039-1"]) {
    const before = saga;
    saga = win(saga, chapterId);
    assert.equal(actPageClosedBy(PKG, before, saga), null, chapterId);
  }
  const page = actPageClosedBy(PKG, saga, win(saga, "ch-025-1"));
  assert.equal(page.act, "III");
  assert.equal(page.title, "Act III filed");
  assert.equal(page.comingSoon, null, "Act IV is live (Panda's case, S5): the page sends the player on");
  assert.equal(page.lines.length, 4);
  assert.ok(page.lines.every((line) => line.length <= 140));
  assert.ok(page.lines.every((line) => !/\bAct [IVX]+\b/.test(line)), "Ida's book never names an act");
});

test("closing Act IV's key line files its page and sends the player on into Act V; Panda's case does not", () => {
  const actThree = ["parry-1", "bento-1", "ch-006-1", "ch-033-1", "ch-005-1", "ch-040-1", "ch-007-1", "ch-036-1", "ch-026-1", "ch-002-1", "ch-028-1", "ch-039-1", "ch-025-1"];
  const before = actThree.reduce(win, emptySaga(PKG));
  const pandaFiled = win(before, "ch-015-1");
  assert.equal(actPageClosedBy(PKG, before, pandaFiled), null, "ch-015-1");
  const page = actPageClosedBy(PKG, pandaFiled, win(pandaFiled, "ch-034-1"));
  assert.equal(page.act, "IV");
  assert.equal(page.title, "Act IV filed");
  assert.equal(page.comingSoon, null, "Act V is live (Lin's case, S6): the page sends the player on");
  assert.equal(page.lines.length, 4);
  assert.ok(page.lines.every((line) => line.length <= 140));
  assert.ok(page.lines.every((line) => !/\bAct [IVX]+\b/.test(line)), "Ida's book never names an act");
});

test("story:check: an act page belongs to a Saga act and is a title with one to four lines in the line budget", () => {
  const errorsFor = (actPages) => { const raw = demoRaw(); raw.package.saga = { ...raw.package.saga, actPages }; return checkPackage(raw, loadRefs(".")).errors.filter((line) => line.includes("saga.actPages")); };
  assert.deepEqual(errorsFor(demoRaw().package.saga.actPages), []);
  assert.ok(errorsFor({ IX: { title: "Nine", lines: ["One."] } }).some((line) => line.includes("saga.actPages.IX")));
  assert.ok(errorsFor({ I: { title: "", lines: ["One."] } }).some((line) => line.includes("saga.actPages.I.title")));
  assert.ok(errorsFor({ I: { title: "Five", lines: ["1", "2", "3", "4", "5"] } }).some((line) => line.includes("saga.actPages.I.lines")));
  assert.ok(errorsFor({ I: { title: "Long", lines: ["x".repeat(141)] } }).some((line) => line.includes("saga.actPages.I.lines[0]")));
});

test("the page comes first, with one docked step on to the arc complete, and its stamp is still under reduced motion", () => {
  assert.match(read("app/story/story-finale.tsx"), /if \(view\.filed && !pageRead\) return <SagaActFiled page=\{view\.filed\} onContinue=\{\(\) => setPageRead\(true\)\} \/>;\s*return <SagaArcComplete /);
  assert.match(read("app/story/story-home.tsx"), /<SagaFinale key=\{celebrating\.arcId\} view=\{celebrating\}/, "keyed by arc: each finale starts on its page");
  const page = read("app/story/story-act-filed.tsx");
  // The one step on, with the next act named when it is still coming soon (engine/story/availability.mjs).
  assert.match(page, /<div className="saga-sheet-actions is-docked">\s*\{page\.comingSoon && <p className="saga-note is-on-ink">\{page\.comingSoon\}\. \{COMING_SOON_NEXT_STEP\}\.<\/p>\}\s*<button type="button" className="saga-primary" onClick=\{onContinue\}>Continue<\/button>/);
  assert.match(page, /<h1 id="saga-act-filed-title" ref=\{headingRef\} tabIndex=\{-1\}>/, "focus lands on the page's heading");
  // The stamp shares the heading's row (#702 review: at 390 it sat over the first body line), so the lines start below it.
  assert.match(page, /<header className="saga-act-filed-head">\s*<span className="saga-eyebrow">[^\n]*\n\s*<h1 [^\n]*\n\s*<b className="saga-act-filed-stamp" aria-hidden="true">Filed<\/b>\s*<\/header>\s*\{page\.lines\.map/);
  const css = read("app/story/story.css");
  assert.match(css, /\.saga-act-filed-head \{ display: grid; grid-template-columns: minmax\(0, 1fr\) auto;/);
  assert.match(css, /\.saga-act-filed-stamp \{ grid-column: 2; grid-row: 1 \/ span 2;/);
  assert.doesNotMatch(css, /\.saga-act-filed-stamp \{[^}]*position: absolute/, "the stamp is in the flow, never over the text");
  assert.match(read("app/story/story.css"), /@media \(prefers-reduced-motion: no-preference\) \{ :root:not\(\[data-motion="reduced"\]\) \.saga-act-filed-stamp \{ animation:/);
});

test("closing Act V's key line files its page and says Act VI is coming soon; no other Act V key case does", () => {
  const actFour = ["parry-1", "bento-1", "ch-006-1", "ch-033-1", "ch-005-1", "ch-040-1", "ch-007-1", "ch-036-1", "ch-026-1", "ch-002-1", "ch-028-1", "ch-039-1", "ch-025-1", "ch-015-1", "ch-034-1"];
  let saga = actFour.reduce(win, emptySaga(PKG));
  for (const chapterId of ["ch-021-1", "ch-004-1", "ch-003-1", "ch-016-1", "ch-010-1"]) {
    const before = saga;
    saga = win(saga, chapterId);
    assert.equal(actPageClosedBy(PKG, before, saga), null, chapterId);
  }
  const page = actPageClosedBy(PKG, saga, win(saga, "ch-038-1"));
  assert.equal(page.act, "V");
  assert.equal(page.title, "Act V filed");
  assert.equal(page.comingSoon, "Act V side cases and Act VI: coming soon", "what is still written, in the receipt's words, instead of sending the player in");
  assert.equal(page.lines.length, 4);
  assert.ok(page.lines.every((line) => line.length <= 140));
  assert.ok(page.lines.every((line) => !/\bAct [IVX]+\b/.test(line)), "Ida's book never names an act");
});

test("the arc complete screen says an act is coming soon only when it offers no next lead (UX review, #665)", () => {
  // An act opened while it is still being written, as Act V was when the Belt Collector's case first closed Act IV.
  const opened = [{ act: "VI", arcs: 0, comingSoon: true }];
  assert.deepEqual(actNotices(opened, true), [], "a next lead: no coming-soon box above it");
  // With nothing left to lead to, the box is the screen's way on.
  assert.deepEqual(actNotices(opened, false).map(({ act }) => act), ["VI"], "no next lead: the coming-soon box shows");
  // An act that opens is always named, lead or not.
  const live = [{ act: "V", arcs: 1, comingSoon: false }];
  assert.deepEqual(actNotices(live, true).map(({ act }) => act), ["V"]);
  assert.deepEqual(actNotices(live, false).map(({ act }) => act), ["V"]);
  assert.match(read("app/story/story-arc-complete.tsx"), /actNotices\(view\.opened, Boolean\(view\.handoff && next\)\)/);
});

test("every place that says coming soon says it in the same words (#702 review)", () => {
  assert.equal(comingSoonLine(PKG), "Act V side cases and Act VI: coming soon");
  assert.equal(COMING_SOON_NEXT_STEP, "Replay a filed case while it is written");
  // The receipt's docket note, the act page's docked note and the arc complete's box: the one line and the one step.
  assert.match(read("app/story/story-home.tsx"), /\(soon \? `\$\{soon\}\. \$\{COMING_SOON_NEXT_STEP\}\.` :/);
  assert.match(read("app/story/story-home.tsx"), /comingSoon: comingSoonLine\(env\.pkg\),/);
  assert.match(read("app/story/story-act-filed.tsx"), /\{page\.comingSoon\}\. \{COMING_SOON_NEXT_STEP\}\./);
  assert.match(read("app/story/story-arc-complete.tsx"), /<b>\{view\.comingSoon \?\? `Act \$\{act\}: coming soon`\}<\/b> \{COMING_SOON_NEXT_STEP\}\./);
  assert.match(read("app/story/story-docket-words.ts"), /detail: COMING_SOON_NEXT_STEP/, "Home's docket detail too");
});
