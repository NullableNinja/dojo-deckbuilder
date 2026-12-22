// Search finds the game's own progression words (P2-09): each word leads to a published screen that explains or shows
// it, never to a draft Manual entry. The shortcuts are data (app/shell/search-shortcuts.ts) that search's places include.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SEARCH_SHORTCUTS, shortcutsFor } from "../../app/shell/search-shortcuts.ts";

const WORDS = {
  "clearance level": { page: "collection", tab: "record" },
  timesheet: { page: "manual", tab: "rewards" },
  "ticket stub": { page: "collection", tab: "packs" },
  "booster ticket": { page: "collection", tab: "packs" },
  breakthrough: { page: "settings", tab: "play" },
  sound: { page: "settings", tab: "play", setting: "audio" },
  "dark mode": { page: "settings", tab: "look" },
  "petty cash": { page: "collection", tab: "packs" },
  "spare merit": { page: "manual", tab: "rewards" },
};

test("each progression word finds a place that leads where it is explained", () => {
  for (const [word, route] of Object.entries(WORDS)) {
    const found = shortcutsFor(word).map((place) => place.route);
    assert.ok(found.some((each) => JSON.stringify(each) === JSON.stringify(route)), `${word} → ${JSON.stringify(found)}`);
  }
});

test("no shortcut opens a Manual entry (the drafts are not published)", () => {
  for (const place of SEARCH_SHORTCUTS) assert.equal("entry" in place.route, false, place.title);
});

test("search's places include the shortcuts", () => {
  assert.match(readFileSync(new URL("../../app/shell/search.ts", import.meta.url), "utf8"), /\.\.\.SEARCH_SHORTCUTS/);
});
