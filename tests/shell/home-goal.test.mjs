// The one goal always in view on Home (app/home/next-goal.ts, x-factor proposal 5): read only from what the economy
// pays (the level track's milestones and each open series), nearest first, never a reward the career would not get.
import assert from "node:assert/strict";
import test from "node:test";
import { goalsAhead, nearestGoal, winsFor } from "../../app/home/next-goal.ts";
import { economy } from "../../app/career/career.ts";

const career = (merit, extra = {}) => ({ ...economy.newCareer({ profileId: "test", createdAt: "2026-12-21T00:00:00.000Z", rngSeed: 1 }), merit, ...extra });

const STAR = (milestone) => milestone.rewards.some((reward) => reward.kind === "gold-star");

test("a new career's track goal is the first Gold Star the level track pays, with the Merit to go and about how many wins", () => {
  const state = career(0);
  const first = economy.upcomingMilestones(state, 10_000).find(STAR);
  const goal = goalsAhead(state, 10).find((entry) => entry.id.startsWith("track:"));
  assert.equal(goal.id, `track:${first.key}`);
  assert.equal(goal.label, `Gold Star · ${first.merit.toLocaleString("en-US")} Merit`, "the reward first, with thousands separators");
  assert.equal(goal.detail, winsFor(first.merit));
  assert.deepEqual(goal.route, { page: "collection", tab: "record" });
  assert.ok(goalsAhead(state, 10).every((entry) => !/Merit to Level/.test(entry.label)), "Clearance unlocks stay Today's Work's goal");
});

test("a Gold Star milestone says so; the bar measures the stretch since the milestone before", () => {
  const star = economy.upcomingMilestones(career(0), 10_000).find(STAR);
  assert.ok(star, "the level track pays Gold Stars");
  const state = career(star.merit - 40);
  const goal = goalsAhead(state, 8).find((entry) => entry.id === `track:${star.key}`);
  assert.equal(goal.label, "Gold Star · 40 Merit");
  assert.ok(goal.fraction > 0 && goal.fraction < 1);
});

test("goals ahead are real, unreached and nearest first; a milestone already reached is not a goal", () => {
  const state = career(3000);
  const goals = goalsAhead(state, 4);
  assert.ok(goals.length > 0 && goals.length <= 4);
  for (let index = 1; index < goals.length; index += 1) assert.ok(goals[index - 1].fraction >= goals[index].fraction, "nearest first");
  const known = new Set([...economy.upcomingMilestones(state, 10_000).filter(STAR).map((milestone) => `track:${milestone.key}`), ...economy.seriesStatus(state).map((series) => `series:${series.id}`)]);
  for (const goal of goals) {
    assert.ok(known.has(goal.id), `${goal.id} is a reward the economy pays`);
    assert.doesNotMatch(goal.label, / 0 Merit/, "never a goal already reached");
    assert.match(goal.label, /^(\d+ )?Gold Stars? · /, "every goal names its reward first");
  }
});

test("an open series is a goal by cards owned of the series; no career, no goal", () => {
  const state = career(20000);
  const open = economy.seriesStatus(state).find((series) => series.unlocked && !series.complete && !series.retired && series.total > 0);
  assert.ok(open, "a Level 30 career has an open series");
  const goal = goalsAhead(state, 50).find((entry) => entry.id === `series:${open.id}`);
  const left = open.total - open.owned;
  assert.equal(goal.label, `Gold Star · ${open.name} ${open.owned}/${open.total}`, "the reward the series pays, first");
  assert.equal(goal.detail, `${left} ${left === 1 ? "card" : "cards"} to go`);
  assert.deepEqual(goal.route, { page: "collection", tab: "packs", seriesId: open.id }, "the Pack Counter opens on that series");
  assert.equal(nearestGoal(null), null);
  assert.deepEqual(goalsAhead(null), []);
});

test("a goal whose page is locked is never shown, and a list keeps the next level-track Gold Star", () => {
  const state = career(20000);
  const lockedRecord = (route) => !(route.page === "collection" && route.tab === "record");
  assert.ok(goalsAhead(state, 10, lockedRecord).every((goal) => !goal.id.startsWith("track:")), "no link into a locked page");
  assert.deepEqual(goalsAhead(state, 10, () => false), [], "nothing open, no goal");
  const ahead = goalsAhead(state, 4);
  assert.ok(ahead.some((goal) => goal.id.startsWith("track:")), "series nearer to done never push the level track out of What's ahead");
  for (let index = 1; index < ahead.length; index += 1) assert.ok(ahead[index - 1].fraction >= ahead[index].fraction, "still nearest first");
});

test("the goal line: hidden until Orientation is done, one 44px row of up to two lines, tokens only, its sheet a lazy chunk", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const view = read("app/home/home-goal.tsx");
  assert.match(view, /if \(needsOrientation\(\) \|\| !goal\) return null;/, "a new player's first screen stays the Dummy");
  assert.match(view, /const GoalsAhead = lazy\(\(\) => import\("\.\/home-goal-ahead"\)\);/, "What's ahead loads on the first tap");
  assert.doesNotMatch(view, /file-sheet/, "Home's first screen does not carry the sheet");
  assert.match(view, /access\.forRoute\(route\)\?\.open/, "a locked page's goal stays hidden");
  const css = read("app/home/home-goal.css");
  assert.match(css, /\.next-goal-line \{[^}]*min-height: 44px;/);
  assert.match(css, /\.next-goal-ahead \{[^}]*min-height: 44px;/);
  assert.match(css, /\.next-goal-words \{[^}]*-webkit-line-clamp: 2;/, "two lines at most, inside the 44px row");
  assert.match(css, /\.mobile-dojo-home \.next-goal \{ margin-block: calc\(8px - var\(--home-lobby-gap\)\); \}/, "8px above and below, not the column gap plus 8px (the lobby's one gap, inside its phone screen or not)");
  assert.match(css, /@media \(max-height: 500px\) and \(orientation: landscape\) \{ \.next-goal \{ display: none; \} \}/, "a sideways phone keeps the lead's action on screen 1");
  assert.match(css, /\.next-goal-bar \{[^}]*border: 1px solid var\(--pf-brass\);/, "an empty bar still reads in dark");
  assert.match(view, />What's ahead<\/button>/);
  assert.doesNotMatch(css, /--pf-action\b|--pf-guard|#[0-9a-f]{3,8}\b/i, "brass and tokens only: not the ember action, never green");
  assert.match(read("app/shell/companion-app.tsx"), /\{!compact && <div className="shell"><NextGoal \/><\/div>\}/, "the wide stage shows it too");
});
