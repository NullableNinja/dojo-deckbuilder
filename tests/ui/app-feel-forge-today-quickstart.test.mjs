// More phone screens (APP-FEEL): Today's Jobs and Schedule tabs, the Forge's Improve a card, My cards and Recipes, and
// the Quick Start. Each scrolls in its screen body on an upright phone; wider screens and landscape are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Today: the Jobs and Schedule tabs are screens, the day's extras inside them; the Daily tab keeps its own", () => {
  const today = read("app/today/today-page.tsx");
  assert.match(today, /const tabScreen = phoneScreen && \(tab === "contracts" \|\| tab === "weekly"\);\n\s*const screen = contractScreen \|\| tabScreen;/);
  assert.match(today, /tabScreen \? <PfScreen className="today-tab-screen"><Contracts day=\{day\} \/>\{memo\}\{alsoToday\}<\/PfScreen>/);
  assert.match(today, /<ContractOfTheDay now=\{now\} nightShift=\{open\("campaigns"\)\} screen=\{contractScreen\}/);
});

test("the Forge: Improve a card (pick and compare), My cards and Recipes are screens", () => {
  const gold = read("app/forge/forge-gold-stars.tsx");
  assert.match(gold, /<PfScreen head=\{screen \? balanceChip\(wallet\.balance\) : undefined\}>/, "the pick list keeps the balance in its head");
  assert.match(gold, /<PfScreen head=\{screen \? balanceChip\(balance\) : undefined\} action=\{screen \? actions : undefined\}>/, "the compare's Back and Improve are its action row");
  const screens = read("app/forge/forge-screens.tsx");
  assert.match(screens, /const pinned = screen && panel\.binder\.designs\.length > 0;/, "+ New card is the action row once there are cards");
  assert.match(screens, /<section className="forge-screen" aria-labelledby="forge-recipes-page-title"><PfScreen>/);
  assert.match(read("app/forge/card-forge.css"), /\.forge-screen > h1, \.forge-screen > \.pf-screen > \.pf-screen-body > h1, \.forge-screen-head h1 \{/, "the title keeps its size inside the screen");
});

test("the Quick Start is one screen", () => {
  assert.match(read("app/learn/reference-pages.tsx"), /<main className="page-shell shell quickstart-v2"><PfScreen className="quickstart-screen">/);
});

test("shell:check measures them all", () => {
  const check = read("scripts/check/phone-screens.mjs");
  for (const hash of ["#forge\\/improve", "#forge\\/binder", "#forge\\/recipes", "#quickstart"]) assert.match(check, new RegExp(`\\{ hash: "${hash}" \\},`));
  assert.match(check, /\{ hash: "#today\/schedule", clock: "2026-12-22T10:00:00" \},/);
  assert.match(check, /checked \+= await checkTodayJobsTab\(browser, base, failures\);/);
});
