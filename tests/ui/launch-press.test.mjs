// A launch tap's feedback (app/ui/launch-press.tsx, decision B33): the desks' Fight buttons show pressed at once, run
// their launch after that paint, and say "Setting up the mat…" if the mat is not up 300 ms later, in a paper note for
// the eye (aria-hidden) and a status line for a screen reader, without moving the desk.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the press paints before the launch runs, and the note waits 300 ms", () => {
  const source = read("app/ui/launch-press.tsx");
  assert.match(source, /const LAUNCH_NOTE_MS = 300;/);
  assert.match(source, /setPhase\("pressed"\);\n    afterNextPaint\(\(\) => \{ void Promise\.resolve\(launch\(\)\)\.then\(\(started\) => \{ if \(started === false\) setPhase\("ready"\); \}\); \}\);/, "a declined launch, even one decided after a load, offers the button again");
  assert.match(read("app/today/daily-launch.ts"), /export function launchDailyBout\(.*\): Promise<boolean> \{\n  return new Promise\(\(opened\) => withMatchTable\(\(matchTable\) => \{ opened\(openActivityBout\(/, "the Daily Bout reports a kept saved match after its table builder loads");
  assert.match(source, /if \(phase !== "ready"\) return;/, "one press is one launch");
  assert.match(source, /"data-launching": pressed \? "" : undefined, "aria-busy": pressed \|\| undefined/);
  assert.match(source, /className="launch-note" aria-hidden="true"/);
  assert.match(source, /className="sr-only" role="status"/);
});

test("the Daily Bout desk and the Job Board launch through it", () => {
  const daily = read("app/today/daily-bout-ui.tsx");
  assert.match(daily, /const fight = useLaunchPress\(\(\) => launchDailyBout\(bout, Boolean\(result\)\)\);/);
  assert.match(daily, /className="bout-fight" \{\.\.\.WARM_ON_INTENT\} \{\.\.\.fight\.buttonProps\} onClick=\{fight\.press\}/);
  assert.match(daily, /<LaunchNote shown=\{fight\.settingUp\} \/><\/button><LaunchStatus shown=\{fight\.settingUp\} \/>/);
  const jobs = read("app/today/job-board-page.tsx");
  assert.match(jobs, /const launch = useLaunchPress\(take\);/);
  assert.equal(jobs.match(/onClick=\{needsFighter \? chooseFighter : launch\.press\}/g)?.length, 2, "both of a posting's launch buttons");
});

test("the note never moves the desk, and stays still under reduced motion", () => {
  const css = read("app/ui/launch-press.css");
  assert.match(css, /\.launch-note \{\n    position: absolute;/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\n    :root:not\(\[data-motion="reduced"\]\) \.launch-note \{ animation:/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, "colours come from the theme tokens");
});
