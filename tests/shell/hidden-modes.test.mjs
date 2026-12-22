// Closed modes are never shown while a player browses (the owner, Dec 12: "I don't know that we should show locked
// modes ... i'd rather see an effect ... when it unlocks and it can be a happy surprise"). The bar keeps five tabs
// with a stand-in, the ID card, Home, Play, search and the reward lines name nothing that is not open yet, and a
// direct link to a closed mode still lands on a kind page. The reveal itself: tests/shell/mode-reveal.test.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { STAND_IN, barCurrent, barTabs } from "../../app/shell/site-navigation.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
/** Level 1: the Card Library (the Cards tab's page) is closed; everything else on the bar is open. */
const levelOne = (page) => page === "cards";

test("at Level 1 the bar keeps five tabs: the closed Cards slot opens the Learn curriculum", () => {
  const tabs = barTabs(levelOne);
  assert.deepEqual(tabs.map((tab) => tab.label), ["Home", "Story", "Play", "Learn", "Desk"]);
  const slot = tabs[3];
  assert.equal(slot.id, "cards", "it holds the Cards slot, so the reveal flies Cards into the same place");
  assert.equal(slot.page, "learn");
  assert.equal(slot.icon, "learn");
  assert.deepEqual(barTabs(() => false).map((tab) => tab.label), ["Home", "Story", "Play", "Cards", "Desk"], "Level 2 and up: Cards");
  assert.equal(STAND_IN.page, "learn");
});

test("exactly one bar tab is current: the stand-in on its own page, never Play beside it", () => {
  const tabs = barTabs(levelOne);
  const on = (route) => tabs.map((tab) => [tab.id, barCurrent(tabs, tab.id, route)]).filter(([, current]) => current);
  assert.deepEqual(on({ page: "learn" }), [["cards", "page"]], "the Learn stand-in owns its curriculum");
  assert.deepEqual(on({ page: "fundamentals" }), [["cards", "true"]], "the case file is inside Learn");
  assert.deepEqual(on({ page: "quickstart", topic: "combat" }), [["cards", "true"]], "the briefing is inside Learn");
  assert.deepEqual(on({ page: "playtest" }), [["play", "page"]]);
  assert.deepEqual(on({ page: "kata" }), [["cards", "true"]], "the Kata shelf is inside The Fundamentals, so inside Learn (W2-10, decision SN-48)");
  assert.deepEqual(on({ page: "rules" }), [["desk", "true"]]);
  assert.deepEqual(on({ page: "cards" }), [], "a direct link to the closed Card Library lights no tab, not the stand-in");
  assert.deepEqual(on({ page: "collection" }), []);
  const open = barTabs(() => false);
  for (const page of ["learn", "fundamentals", "kata", "quickstart"]) {
    assert.deepEqual(open.map((tab) => [tab.id, barCurrent(open, tab.id, { page })]).filter(([, current]) => current), [["play", "true"]], `with Cards open, ${page} sits inside Play with the rest of Learn`);
  }
});

test("the bar draws no seal, no level and no 'sealed' label", () => {
  const bar = read("app/shell/shell-bar.tsx");
  for (const gone of ["shell-tab-seal", "sealed until", "sealedAt", "LV {"]) assert.ok(!bar.includes(gone), gone);
  assert.match(read("app/shell/companion-app.tsx"), /sealed=\{\(page\) => hidden\(modeAccessNow\.forPage\(page\)\)\}/);
});

test("the ID card names no next unlock and has no sealed Packs button", () => {
  const card = read("app/platform/agent-card.tsx");
  for (const gone of ["nextUnlock", "onSealedPacks", "is-sealed", "Opens Lv"]) assert.ok(!card.includes(gone), gone);
  assert.match(card, /<LevelMeter state=\{props\.career\} simple \/>/, "it says how far to the next level instead");
});

test("Home, Play, the checklist and the tours leave closed modes out instead of teasing them", () => {
  for (const file of ["app/home/home-work.tsx", "app/today/today-checklist.tsx", "app/home/home-card-of-the-day.tsx", "app/play/play-stepper.tsx", "app/learn/tour/guided-tours.tsx", "app/shell/companion-app.tsx"]) {
    const source = read(file);
    assert.ok(!source.includes("LockSeal"), `${file}: no seal`);
    assert.doesNotMatch(source, /Unlocks at (Clearance )?Level|Opens at Clearance Level/, `${file}: no "unlocks at" teaser`);
  }
  assert.ok(!read("app/play/mode-gate.tsx").includes("export function LockSeal"), "the seal itself is gone");
  assert.match(read("app/home/home-work.tsx"), /\{shown\("daily"\) && <Medallion/);
  assert.match(read("app/home/home-work.css"), /grid-auto-columns: minmax\(0, 1fr\);\s*grid-auto-flow: column;/, "the rail shares its width among the medallions there are: no gap where a closed mode would be");
  assert.match(read("app/forge/forge-showcase.tsx"), /return !forgeClosed && \(oriented || played || binder\.designs\.length > 0\);/, "Home's Forge Five (and its phone folder tab) waits for the Forge");
});

test("reward lines to come fold modes into one unnamed 'Something new opens'", () => {
  const labels = read("app/career/career-labels.ts");
  assert.match(labels, /export const SURPRISE_LABEL = "Something new opens";/);
  assert.match(read("app/career/level-meter.tsx"), /surpriseLabels\(milestone\.rewards/, "the level meter and Home's Coming up");
  assert.match(read("app/career/career-payroll.tsx"), /surpriseLabels\(entry\.rewards\)/, "the payroll slip's level-up");
  assert.match(read("app/collection/collection-record.tsx"), /rewardChips\(entry\.rewards, state === "locked"\)/, "the level track, for levels ahead only");
  const ceremony = read("app/career/level-up-ceremony.tsx");
  assert.ok(!ceremony.includes("modeName"), "the level-up names no mode: the reveal does");
  assert.match(ceremony, /It's waiting for you on Home\./);
  assert.doesNotMatch(read("app/career/career-stamp.tsx"), /Packs open at Clearance Level/);
});

test("a direct link to a closed mode still opens a kind page, and a friend's invite link always works", () => {
  const gate = read("app/play/mode-gate.tsx");
  assert.match(gate, /You found this one early/);
  assert.match(gate, /The mode appears on Home when it opens/);
  // Three lines (design study W1-17): when it opens, one meter toward that level, and what to play; no second goal.
  assert.match(gate, /<b>Opens at Level \{access\.level\}\.<\/b>/);
  assert.match(gate, /Merit to Level \{access\.level\}<\/Term>/, "the Merit ⓘ ends the line (A11Y-D24)");
  assert.doesNotMatch(gate, /<LevelMeter|eligible match pay|level credit/, "no second goal and no jargon on the gate");
  assert.ok(!gate.includes("also brings"), "it names nothing else the level brings");
  assert.match(read("app/play/mode-unlocks.ts"), /if \(mode\?\.invite && "code" in route && route\.code\) return null;/, "invite links skip the gate");
});
