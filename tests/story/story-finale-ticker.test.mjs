// The UX desk's Act III follow-ups: the act's Night Book page stands alone (the run's notes wait for the arc complete
// screen), the board ticker steps aside while a sheet is up (still read out), and Home's Story gate reads the arc index.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");

test("the act's Night Book page carries no run notes: the foil note goes inside the arc complete paper", () => {
  const finale = read("app/story/story-finale.tsx");
  assert.match(finale, /return <SagaActFiled page=\{view\.filed\} onContinue=\{\(\) => setPageRead\(true\)\} \/>;/, "the page gets no extra");
  assert.match(finale, /<SagaArcComplete [^\n]*?extra=\{extra\} \/>/);
  assert.match(read("app/story/story-arc-complete.tsx"), /\{extra\}\s*<\/div>\s*<div className="saga-sheet-actions is-docked">/, "inside the paper, above the docked actions");
  const home = read("app/story/story-home.tsx");
  assert.match(home, /<SagaFinale [^\n]*?extra=\{<FoilNote foil=\{finished\?\.foil\} \/>\} \/>/);
  assert.doesNotMatch(home, /<\/Suspense>\s*<FoilNote/, "no foil note after the finale, under its docked button");
});

test("the board ticker steps aside while a sheet is up, and its words are still read out", () => {
  const play = read("app/story/story-play.tsx");
  assert.match(play, /\{notes\.length > 0 && !sheetUp && <p className="saga-ticker" aria-hidden="true">/);
  assert.match(play, /<p className="sr-only" aria-live="polite">\{notes\.join\(" · "\)\}<\/p>/);
  assert.match(play, /const sheetUp = Boolean\(peek \|\| menu\) \|\| \(choreSheets && CHORE_SHEETS\.has\(decision\.kind\)\)/);
});

test("Home's Story gate reads each package's arc index, never the arc files", () => {
  const live = read("app/story/story-live.ts");
  assert.match(live, /packages\/\*\/arc-index\.json/);
  assert.doesNotMatch(live, /packages\/\*\/arcs\/\*\.json/);
  const index = JSON.parse(read("content/story/packages/act-one-invoices/arc-index.json"));
  assert.ok(index.every((arc) => Object.keys(arc).join() === "id,protagonistId,act,status"), "four fields only");
});
