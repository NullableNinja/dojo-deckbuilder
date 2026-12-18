// Between the knockout and the result the mat holds its last strike (app/mat/use-mat-timers.ts). In that window it must
// take no input: a stray tap on the clash card used to open a Dossier over the K.O., and Leave could skip the result.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { tableMatSource } from "../helpers/mat-source.mjs";

const { matHeldAfterKnockout } = await import("../../app/mat/use-mat-timers.ts");

test("the mat takes no input between the knockout and the result", () => {
  assert.equal(matHeldAfterKnockout({ over: true, lastBeatDone: false, awayCard: false }), true);
  assert.equal(matHeldAfterKnockout({ over: false, lastBeatDone: false, awayCard: false }), false, "a live match takes input");
  assert.equal(matHeldAfterKnockout({ over: true, lastBeatDone: true, awayCard: false }), false, "the result has taken over");
  assert.equal(matHeldAfterKnockout({ over: true, lastBeatDone: false, awayCard: true }), false, "Auto's finished card stays usable");
});

test("the table mat applies the hold to its whole <main>", () => {
  assert.match(tableMatSource(), /<main ref=\{shellRef\}[^>]*inert=\{matHeldAfterKnockout\(\{ over, lastBeatDone, awayCard \}\)\}/);
});
