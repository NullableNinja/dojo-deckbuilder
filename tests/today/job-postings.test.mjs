// Home's first paint counts the Job Board from the postings slice (app/today/job-postings.ts), not the full board file:
// the two must post exactly the same contracts every day, or Home would count a board the Job Board page never shows.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import * as full from "../../app/today/job-board.ts";
import * as postings from "../../app/today/job-postings.ts";

const ids = (contracts) => contracts.map((contract) => contract.id);
const DAYS = Array.from({ length: 400 }, (_, offset) => full.shiftDay("2025-12-20", offset));

test("Home's postings and the Job Board page post the same contracts, in the same order, every day", () => {
  for (const day of DAYS) assert.deepEqual(ids(postings.boardFor(day, new Set(), {})), ids(full.boardFor(day, new Set(), {})), day);
});

test("a reroll swaps in the same contract on both", () => {
  for (const day of DAYS.slice(0, 60)) {
    const swapped = full.dayBoard(day)[1].id;
    const progress = { rerolls: { [day]: swapped } };
    assert.deepEqual(ids(postings.boardFor(day, new Set(), progress)), ids(full.boardFor(day, new Set(), progress)), day);
  }
});

test("a Story epilogue posts on both once its World Change is set, and leaves both once done", () => {
  const epilogues = full.BOARD.contracts.filter((contract) => contract.requires?.worldFlag);
  assert.ok(epilogues.length, "the board file has a Story epilogue to test with");
  const flags = new Set(epilogues.flatMap((contract) => [contract.requires.worldFlag].flat()));
  const day = "2026-12-18";
  assert.deepEqual(ids(postings.boardFor(day, flags, {})), ids(full.boardFor(day, flags, {})));
  const done = { completions: epilogues.map((contract) => ({ day: "2026-12-01", contractId: contract.id })) };
  assert.deepEqual(ids(postings.boardFor(day, flags, done)), ids(full.boardFor(day, flags, done)));
});

test("Home's readers import the postings, never the full board file with its briefs", () => {
  for (const reader of ["app/home/mobile-dojo-home.tsx", "app/today/today-checklist.tsx", "app/today/open-tasks-facts.ts", "app/today/activity-schedule.ts", "app/today/job-postings.ts"]) {
    assert.doesNotMatch(readFileSync(reader, "utf8"), /^import [^\n]*"\.{1,2}\/(?:today\/)?job-board(?:\.ts)?"|^import [^\n]*content\/job-board\.json"/m, reader);
  }
});
