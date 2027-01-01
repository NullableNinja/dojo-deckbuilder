// The veteran save (scripts/probes/perf-veteran-save.mjs) takes its days from the caller's clock, never the real one:
// main went red on Jan 1, 2027, when its "past" Daily days, stamped from the real date, fell after the Dec 26 that
// phone-screens freezes #today at.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { localDayNumber } from "../../app/today/local-day.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const PROBE = join(root, "scripts/probes/perf-veteran-save.mjs");
// A real clock years away: Date.now() and new Date() with no argument both read it.
const FAR_CLOCK = `data:text/javascript,${encodeURIComponent("const Real = Date; const far = Real.UTC(2031, 6, 9, 12); globalThis.Date = class extends Real { constructor(...args) { super(...(args.length ? args : [far])); } static now() { return far; } };")}`;

const runProbe = (args, preload = []) => JSON.parse(execFileSync(process.execPath, [...preload, "--experimental-strip-types", "--no-warnings", PROBE, ...args], { cwd: root, encoding: "utf8" }));
const dailyDays = (save) => Object.keys(JSON.parse(save.more.find((entry) => entry.key.endsWith("paper-fu-daily-v1")).value).results).map(Number).sort((a, b) => a - b);

test("the veteran save's past Daily days are the five before the caller's clock", () => {
  const today = localDayNumber(new Date("2026-12-26T10:00:00").getTime());
  assert.deepEqual(dailyDays(runProbe(["--at", "2026-12-26T10:00:00"])), [5, 4, 3, 2, 1].map((back) => today - back));
});

test("the veteran save never reads the real clock", () => {
  const frozen = ["--at", "2026-12-26T10:00:00"];
  assert.deepEqual(runProbe(frozen, ["--import", FAR_CLOCK]), runProbe(frozen), "a different real date changed the save");
  assert.doesNotMatch(readFileSync(PROBE, "utf8"), /Date\.now\(|new Date\(\)/);
  assert.throws(() => runProbe([], ["--import", FAR_CLOCK]), /usage/, "without --at the probe refuses, rather than falling back on the real date");
});

// The app files the latest day a save has seen and never goes back before it: one page on the real date in a run of
// frozen ones carries that date into every later page (main, Jan 1, 2027: Saturday Dec 26 read as Friday Jan 1).
test("phone-screens runs every page on a frozen clock, none on the real date, and no later than the pages after it", async () => {
  const { SCREEN_PAGES, UNDATED_CLOCK } = await import("../../scripts/check/phone-screens.mjs");
  const screens = readFileSync(join(root, "scripts/check/phone-screens.mjs"), "utf8");
  assert.match(screens, /await page\.clock\.setFixedTime\(new Date\(clock \?\? UNDATED_CLOCK\)\);/);
  assert.doesNotMatch(screens, /setFixedTime\(clock \? new Date\(clock\) : new Date\(\)\)/);
  // Each dated page is no earlier than the latest clock before it, or it would read as that day instead.
  let latest = "";
  for (const { hash, clock = UNDATED_CLOCK } of SCREEN_PAGES) {
    if (clock !== UNDATED_CLOCK) assert.ok(clock >= latest, `${hash} at ${clock} comes after a page at ${latest}`);
    if (clock > latest) latest = clock;
  }
});

test("each check that freezes the page passes that clock to the save", () => {
  const screens = readFileSync(join(root, "scripts/check/phone-screens.mjs"), "utf8");
  assert.match(screens, /saves\.set\(clock, veteranSave\(new Date\(clock \?\? UNDATED_CLOCK\)\)\)/, "phone-screens keeps one save per page clock");
  assert.match(screens, /localStorage\.setItem\(key, value\); \}, saveAt\(clock\)\.more \?\? \[\]\);/, "and writes each page's day records before it loads");
  assert.match(screens, /veteranSave\(new Date\("2026-12-22T10:00:00"\)\)/, "the Jobs tab's save follows its Dec 22 clock");
  assert.match(readFileSync(join(root, "scripts/probes/shots.mjs"), "utf8"), /veteranSave\(opts\.live \? new Date\(\) : new Date\(opts\.date\)\)/);
  assert.match(readFileSync(join(root, "scripts/measure/perf-audit.mjs"), "utf8"), /perf-veteran-save\.mjs"\), "--at", local\]/);
});
