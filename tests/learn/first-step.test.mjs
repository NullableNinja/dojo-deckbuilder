// Design study W1-06: one clear first step for a new player, and never "first day" for a veteran. One question,
// needsOrientation(), decides it everywhere; on a phone the invitation is Home's lead card (one ember action in the thumb
// slot, a quiet "I know the drill"), not a band above a second illustrated call to action; and the veteran test save
// carries what a real veteran has.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("a new agent is invited; one who finished, skipped or filed any match is not", () => {
  const launch = read("app/learn/orientation-launch.ts");
  assert.match(launch, /export const careerHasFiled = \(\) => \{ const state = careerStore\.get\(\)\.state; return \(state\?\.merit \?\? 0\) > 0 \|\| \(state\?\.receipts\?\.length \?\? 0\) > 0; \};/);
  assert.match(launch, /export const needsOrientation = \(\) => !orientationStatus\(\)\.completed && !careerHasFiled\(\);/, "skipping marks it completed (declined), so it counts too");
});

test("every place that invited a 'first day' asks needsOrientation", () => {
  const shell = read("app/shell/companion-app.tsx");
  assert.match(shell, /if \(needsOrientation\(\)\) return \{ eyebrow: "Start here"/, "the Desk's strip");
  assert.match(shell, /useState\(\(\) => !needsOrientation\(\)\)/, "Home");
  assert.doesNotMatch(shell, /orientationStatus\(\)\.completed/);
  assert.match(read("app/learn/learn-path.tsx"), /useState\(\(\) => orientationStatus\(\)\.declined \? "skipped" : needsOrientation\(\) \? "open" : "passed"\);/, "Learn's training path");
  const quick = read("app/learn/reference-pages.tsx");
  assert.match(quick, /const \[orientationDue\] = useState\(needsOrientation\);/);
  assert.match(quick, /\{orientationDue \? "Play Orientation Day" : "Replay Orientation Day"\}/, "Quick Start's hero");
});

test("on a phone the invitation is Home's lead: Fight the Dummy in the thumb slot, I know the drill beside it", () => {
  const lead = read("app/home/home-lead.ts");
  assert.match(lead, /if \(orientation && hero\.kind === "play"\) return \{\s*route: \{ page: "learn" \}, title: "Orientation Day", detail: "One guided fight with the Crash Test Dummy · 2 min",\s*action: "Fight the Dummy"/);
  assert.match(lead, /secondary: \{ label: "I know the drill", onAct: orientation\.onSkip \}/);
  const home = read("app/home/mobile-dojo-home.tsx");
  assert.match(home, /lead\.onAct \? <button type="button" className=\{actionClass\} onClick=\{lead\.onAct\}>/);
  assert.match(home, /<LeadActions lead=\{lead\} actionClass="mobile-dojo-feature-action button primary" secondaryClass="mobile-dojo-feature-secondary button ghost" \/>/);
  assert.match(home, /\.\.\.\(lead\.route\.page !== "fieldtest" && !otherLadder && shown\("fieldtest"\) \? \[\{ route: \{ page: "fieldtest" \}, label: "Corporate Ladder"/, "the Ladder stays in More ways to play");
  assert.match(read("app/home/mobile-dojo-home.css"), /\.mobile-dojo-feature-secondary\.button \{[^}]*min-height: 44px;/);
});

test("the veteran test save carries Orientation done and past Daily results, today left open", () => {
  const save = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", new URL("../../scripts/probes/perf-veteran-save.mjs", import.meta.url).pathname, "--at", "2026-12-26T10:00:00"], { encoding: "utf8" }));
  const byKey = Object.fromEntries(save.more.map((entry) => [entry.key.replace(/^.*?:(?=paper-fu-)/, ""), JSON.parse(entry.value)]));
  assert.deepEqual(byKey["paper-fu-orientation-v1"], { completed: true, won: true });
  const days = Object.keys(byKey["paper-fu-daily-v1"].results).map(Number);
  assert.equal(days.length, 5);
  assert.ok(days.every((day, index) => index === 0 || day === days[index - 1] + 1), "five days in a row: a real streak");
  for (const path of ["scripts/probes/shots.mjs", "scripts/probes/a11y-axe.mjs", "scripts/probes/a11y-manual.mjs", "scripts/probes/route-smoke.mjs", "scripts/measure/perf-audit.mjs"]) {
    assert.match(read(path), /saveEntries\((save|saved)\)/, `${path} writes every record of the save`);
  }
});
