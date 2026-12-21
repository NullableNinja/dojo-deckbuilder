import { test } from "node:test";
import assert from "node:assert/strict";
import { dotLabel, openTasks, tasksByKey, TASK_RULES } from "../../app/today/open-tasks.ts";

const NONE = { dailyUnplayed: false, jobsOpen: 0, reviewAttemptsLeft: 0, nightShiftUnfiled: false, storyRunParked: false, ladderRunParked: false };

test("nothing open gives no tasks", () => {
  assert.deepEqual(openTasks(NONE), []);
});

test("each fact opens exactly its own row of the table", () => {
  const all = openTasks({ dailyUnplayed: true, jobsOpen: 2, reviewAttemptsLeft: 1, nightShiftUnfiled: true, storyRunParked: true, ladderRunParked: true });
  assert.deepEqual(all.map((task) => task.id), TASK_RULES.map((rule) => rule.id));
  assert.equal(all.find((task) => task.id === "job-board").label, "2 contracts open on the Job Board");
});

test("work in a place the player cannot reach is not counted", () => {
  const tasks = openTasks({ ...NONE, dailyUnplayed: true, jobsOpen: 1 }, (place) => place !== "jobs");
  assert.deepEqual(tasks.map((task) => task.id), ["daily-bout"]);
});

test("tasks roll up to every key of their place, once each", () => {
  const tasks = openTasks({ ...NONE, dailyUnplayed: true, jobsOpen: 1, storyRunParked: true });
  const keys = { daily: ["today", "tab:play"], jobs: ["today", "tab:play"], campaigns: ["tab:story", "tab:story"] };
  const byKey = tasksByKey(tasks, (place) => keys[place] ?? []);
  assert.equal(byKey.get("today").length, 2);
  assert.equal(byKey.get("tab:play").length, 2);
  assert.equal(byKey.get("tab:story").length, 1);
  assert.match(dotLabel(byKey.get("today")), /^2 things to do: /);
});
