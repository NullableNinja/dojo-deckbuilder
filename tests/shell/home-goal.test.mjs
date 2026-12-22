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
  assert.equal(goal.label, `${first.merit} Merit to your next Gold Star`);
  assert.equal(goal.detail, winsFor(first.merit));
  assert.deepEqual(goal.route, { page: "collection", tab: "record" });
  assert.ok(goalsAhead(state, 10).every((entry) => !/Merit to Level/.test(entry.label)), "Clearance unlocks stay Today's Work's goal");
});

test("a Gold Star milestone says so; the bar measures the stretch since the milestone before", () => {
  const star = economy.upcomingMilestones(career(0), 10_000).find(STAR);
  assert.ok(star, "the level track pays Gold Stars");
  const state = career(star.merit - 40);
  const goal = goalsAhead(state, 8).find((entry) => entry.id === `track:${star.key}`);
  assert.equal(goal.label, "40 Merit to your next Gold Star");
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
    assert.doesNotMatch(goal.label, /^0 Merit/, "never a goal already reached");
  }
});

test("an open series is a goal by cards owned of the series; no career, no goal", () => {
  const state = career(20000);
  const open = economy.seriesStatus(state).find((series) => series.unlocked && !series.complete && !series.retired && series.total > 0);
  assert.ok(open, "a Level 30 career has an open series");
  const goal = goalsAhead(state, 50).find((entry) => entry.id === `series:${open.id}`);
  const left = open.total - open.owned;
  assert.equal(goal.label, `${left} ${left === 1 ? "card" : "cards"} to finish ${open.name}`, "the number first, so an ellipsis cuts the name");
  assert.equal(goal.detail, `${open.owned} of ${open.total} collected`);
  assert.deepEqual(goal.route, { page: "collection", tab: "packs", seriesId: open.id }, "the Pack Counter opens on that series");
  assert.equal(nearestGoal(null), null);
  assert.deepEqual(goalsAhead(null), []);
});

test("the goal line: hidden until Orientation is done, one 44px row that ellipsizes, tokens only, its taps counted per visit", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const view = read("app/home/home-goal.tsx");
  assert.match(view, /if \(needsOrientation\(\)\) return null;/, "a new player's first screen stays the Dummy");
  assert.match(view, /onClick=\{countTap\}/);
  assert.match(read("app/platform/save-manifest.ts"), /"home-goal-taps",/, "the counter is a per-visit record");
  const css = read("app/home/home-goal.css");
  assert.match(css, /\.next-goal-line \{[^}]*min-height: 44px;/);
  assert.match(css, /\.next-goal-ahead \{[^}]*min-height: 44px;/);
  assert.match(css, /\.next-goal-words \{[^}]*text-overflow: ellipsis; white-space: nowrap;/, "one row, never a wrap");
  assert.match(css, /\.mobile-dojo-home > \.next-goal \{ margin-block: calc\(8px - clamp\(12px, 3\.4vw, 28px\)\); \}/, "8px above and below, not the column gap plus 8px");
  assert.match(css, /@media \(max-height: 500px\) and \(orientation: landscape\) \{ \.next-goal \{ display: none; \} \}/, "a sideways phone keeps the lead's action on screen 1");
  assert.match(css, /\.next-goal-bar \{[^}]*border: 1px solid var\(--pf-brass\);/, "an empty bar still reads in dark");
  assert.match(view, />What's ahead<\/button>/);
  assert.doesNotMatch(css, /--pf-action\b|--pf-guard|#[0-9a-f]{3,8}\b/i, "brass and tokens only: not the ember action, never green");
  assert.match(read("app/shell/companion-app.tsx"), /\{!compact && <div className="shell"><NextGoal \/><\/div>\}/, "the wide stage shows it too");
});
