// Design study W2-10: one route-to-section map. For every place, as the bar is drawn for a new player (the Learn stand-in
// in the Cards slot) and for a veteran, the top bar's breadcrumb names exactly the tab the bar lights; the learning
// routes (Learn, The Fundamentals, the Kata shelf, Quick Start) are one section; and The Fundamentals has one name.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ancestorsOf, barCurrent, barTabs, pageLabel, pageShortLabel, PLACES, routeSection } from "../../app/shell/site-navigation.ts";
import { topLevelRoute } from "../../app/shell/routing.ts";

const levelOne = (page) => page === "cards";
const veteran = () => false;

test("the breadcrumb is always the label of the tab the bar lights, for every place, new player and veteran", () => {
  for (const sealed of [levelOne, veteran]) {
    const tabs = barTabs(sealed);
    for (const place of PLACES) {
      const route = topLevelRoute(place.page);
      const lit = tabs.filter((tab) => barCurrent(tabs, tab.id, route));
      assert.ok(lit.length <= 1, `${place.id}: one lit tab at most`);
      const section = routeSection(tabs, route);
      assert.equal(section.tab, lit[0]?.id ?? null, place.id);
      if (lit[0]) assert.equal(section.label, lit[0].label, `${place.id}: crumb "${section.label}", tab "${lit[0].label}"`);
    }
  }
});

test("the learning routes are one section: Learn for a new player, inside Play for a veteran", () => {
  for (const page of ["learn", "fundamentals", "kata", "quickstart"]) {
    assert.equal(routeSection(barTabs(levelOne), { page }).label, "Learn", `${page}, new player`);
    assert.equal(routeSection(barTabs(veteran), { page }).label, "Play", `${page}, veteran`);
  }
  assert.deepEqual(ancestorsOf("kata"), ["fundamentals", "learn"]);
});

test("one name for the exams: The Fundamentals, shortened to Fundamentals on the narrow top bar, never Exams", () => {
  assert.equal(pageLabel("fundamentals"), "The Fundamentals");
  assert.equal(pageShortLabel("fundamentals"), "Fundamentals");
  const top = readFileSync(new URL("../../app/shell/shell-top.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(top, /"Exams"/);
  assert.match(top, /<small>\{section\.label\}<\/small>/);
});
