// How the phone budget (scripts/measure/phone-budget.mjs) opens each tab of a paged route: the way a player can, by
// the visible tab or else the visible folder select (the Field Manual on phones), never by pressing a hidden control,
// and it fails when the tab it asked for is not the one open (so it never measures one tab six times over).
import test from "node:test";
import assert from "node:assert/strict";
import { controlFor, confirmOpened } from "../../scripts/lib/open-tab.mjs";

test("a visible tab is pressed", () => {
  assert.equal(controlFor({ tabVisible: true, selectOptions: [] }, "Terms"), "tab");
});

test("a hidden tab bar with a folder select uses the select", () => {
  assert.equal(controlFor({ tabVisible: false, selectOptions: ["Terms", "House rules", "Modes"] }, "House rules"), "select");
});

test("no visible way to the tab is an error, not a hidden click", () => {
  assert.throws(() => controlFor({ tabVisible: false, selectOptions: [] }, "Rulings"), /no visible tab or select opens "Rulings"/);
  assert.throws(() => controlFor({ tabVisible: false, selectOptions: ["Terms"] }, "Rulings"), /no visible tab or select opens "Rulings"/);
});

test("the open tab must be the one asked for", () => {
  assert.doesNotThrow(() => confirmOpened("Modes", "Modes"));
  assert.throws(() => confirmOpened("Terms", "Modes"), /asked for "Modes" but "Terms" is open/);
  assert.throws(() => confirmOpened(null, "Modes"), /asked for "Modes" but no tab is open/);
});
