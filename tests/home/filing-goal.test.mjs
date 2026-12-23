// Home's goal when Gold Stars are waiting (lead, Dec 22, from Gold Stars' owner-path pass): a fighter who can file a
// level today outranks a far series at 0%; otherwise the nearest goal stands. Read from the workshop's own rules.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { economy } from "../../app/career/career.ts";
import { emptyWorkshop, fileTrackLevel, nextTrackLevel, stampWallet } from "../../app/forge/workshop.ts";
import { goldStarCount, goldStarGoals } from "../../app/home/filing-goal.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const careerAt = (merit) => ({ ...economy.newCareer({ profileId: "test", createdAt: "2026-12-11T00:00:00.000Z", rngSeed: 1 }), merit });
const meritFor = (level) => economy.levels.find((entry) => entry.level === level).meritTotal;
const NONE = new Set();
const filingGoal = (...args) => goldStarGoals(...args).filing;
const parry = { id: "DDB-CHR-CORE-001", name: "Auntie Parry", seals: NONE };
const baron = { id: "DDB-CHR-CORE-002", name: "Baron von Backflip", seals: NONE };

test("with Gold Stars to spend and a level ready, the goal line says both and opens that fighter's file", () => {
  const state = careerAt(meritFor(30));
  const wallet = stampWallet(emptyWorkshop(), state);
  assert.ok(wallet.balance > 1, "a Level 30 career has Gold Stars");
  const goal = filingGoal(emptyWorkshop(), wallet, [parry]);
  assert.equal(goal.label, `${wallet.balance} Gold Stars to spend`);
  assert.equal(goal.detail, "File Auntie Parry's level 1");
  assert.deepEqual(goal.route, { page: "forge", screen: "fighter", fighterId: parry.id }, "the upgrade screen, File level one tap away");
  assert.equal(goal.fraction, 1, "ready: a full bar");
});

test("a level that asks for a seal the fighter lacks is not ready: the next fighter whose level is ready is named", () => {
  const state = careerAt(meritFor(30));
  let workshop = emptyWorkshop();
  const seals = new Set(["bronze", "silver", "gold"]);
  for (let level = 0; level < 2; level += 1) workshop = fileTrackLevel(workshop, stampWallet(workshop, state), parry.id, { seals, at: "x", visit: "v" }).workshop;
  const wallet = stampWallet(workshop, state);
  assert.equal(filingGoal(workshop, wallet, [parry, baron]).detail, "File Baron von Backflip's level 1", "Parry's level 3 needs her Bronze Seal");
  assert.equal(filingGoal(workshop, wallet, [{ ...parry, seals: new Set(["bronze"]) }, baron]).detail, "File Auntie Parry's level 3", "with the seal, the most played fighter comes first");
});

test("Story stars earmarked for the ready fighter count as theirs to spend, in the line and in What's ahead (#462 review)", () => {
  const price = nextTrackLevel(emptyWorkshop(), parry.id).price;
  const wallet = { ...stampWallet(emptyWorkshop(), careerAt(0)), balance: 0, earmarked: { [parry.id]: price } };
  assert.equal(filingGoal(emptyWorkshop(), wallet, [parry]).label, `${goldStarCount(price)} to spend`, "never \"0 Gold Stars to spend\" over a full bar");
  assert.equal(goldStarGoals(emptyWorkshop(), wallet, [parry]).spendable, price, "the stars row shows them too");
  assert.equal(goldStarGoals(emptyWorkshop(), wallet, [baron]).spendable, 0, "another fighter's earmarked stars are not this player's to spend");
});

test("no Gold Stars, or nobody ready, leaves the nearest goal in place", () => {
  assert.equal(filingGoal(emptyWorkshop(), stampWallet(emptyWorkshop(), careerAt(0)), [parry]), null);
  const state = careerAt(meritFor(30));
  assert.equal(filingGoal(emptyWorkshop(), stampWallet(emptyWorkshop(), state), []), null, "no fighter on file");
});

test("Home's first screen carries no workshop: the check loads after paint, and What's ahead lists the stars first", () => {
  const line = read("app/home/home-goal.tsx");
  assert.match(line, /const FilingGoalLine = lazy\(\(\) => import\("\.\/home-goal-filing"\)\);/);
  assert.match(line, /\{painted \? <Suspense fallback=\{<GoalLine goal=\{goal\} \/>\}><FilingGoalLine goal=\{goal\} opens=\{opens\} render=\{drawLine\} \/><\/Suspense> : <GoalLine goal=\{goal\} \/>\}/);
  assert.doesNotMatch(line, /forge\/workshop/);
  assert.match(read("app/home/home-goal-ahead.tsx"), /\(stars \? \[stars, \.\.\.goals\] : goals\)\.map/);
});
