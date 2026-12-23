// The Desk's drawers (app/shell/desk-drawers.ts, docs/design/nav-shell/plan.md M4; the owner, Dec 12): open modes as tiles
// and reference rows, and nothing else. A closed mode is never shown ("discouraging"); it arrives with the unlock
// reveal. Levels come from the level track (content/packs.json), the same table app/play/mode-unlocks.ts reads.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { drawerContent, drawerHint, sealedResult, visibleDrawers } from "../../app/shell/desk-drawers.ts";
import { DESK_DRAWERS, PLACES } from "../../app/shell/site-navigation.ts";
import { modeById, modeOpensAt } from "../../app/play/mode-unlocks.ts";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const UNLOCK = {};
for (const level of packs.levelTrack.levels) for (const reward of level.rewards ?? []) if (reward.kind === "unlock-mode") UNLOCK[reward.mode] = level.level;
/** The seals a player at `level` sees (no mode played early). */
const sealsAt = (level) => (place) => { const opens = place.mode ? modeOpensAt(modeById(place.mode), (id) => UNLOCK[id] ?? null) : 1; return opens > level ? { level: opens } : null; };

test("a Level 1 Desk shows no closed mode at all: no sealed tiles, no chips, no levels", () => {
  const sealOf = sealsAt(1);
  let open = 0;
  for (const { id } of DESK_DRAWERS) {
    const content = drawerContent(id, sealOf);
    assert.deepEqual(Object.keys(content).sort(), ["open", "reference"], id);
    for (const place of content.open) { open += 1; assert.equal(sealOf(place), null, `${id}: ${place.label} is open`); }
    assert.doesNotMatch(drawerHint(id, content), /Lv|Level|sealed|opens/i, `${id}'s hint promises nothing`);
  }
  assert.ok(open > 0, "a Level 1 Desk opens some places, so the check read them");
});

test("every open place is a tile and every closed one is left out, at every level", () => {
  for (const level of [1, 2, 4, 7, 9, 14, 15]) {
    const sealOf = sealsAt(level);
    for (const { id } of DESK_DRAWERS) {
      const content = drawerContent(id, sealOf);
      const expected = PLACES.filter((place) => place.drawer === id && !place.reference && !sealOf(place)).map((place) => place.id);
      assert.deepEqual(content.open.map((place) => place.id), expected, `${id} at Level ${level}`);
    }
  }
});

test("a drawer with nothing open is left out; Learn (reference) is always there; Level 15 shows every drawer", () => {
  const atOne = visibleDrawers(sealsAt(1)).map((drawer) => drawer.id);
  // The Department Bulletin (W2-03) is open from day one, as it was on Home: it is the Office drawer's place.
  assert.deepEqual(drawerContent("office", sealsAt(1)).open.map((place) => place.id), ["bulletin"]);
  // Today moved under Play (Dec 18): it joins the Play drawer when it opens, at 4 (the Daily Bout's level).
  assert.ok(!drawerContent("play", sealsAt(1)).open.some((place) => place.id === "today"), "Today is not shown before it opens");
  assert.ok(drawerContent("play", sealsAt(15)).open.some((place) => place.id === "today"));
  assert.ok(!atOne.includes("collect"), "Collect has nothing open at Level 1 (the Card Library opens at 2)");
  assert.deepEqual(atOne, ["play", "office", "learn"]);
  assert.deepEqual(visibleDrawers(sealsAt(15)).map((drawer) => drawer.id), DESK_DRAWERS.map((drawer) => drawer.id));
  const learn = drawerContent("learn", () => ({ level: 99 }));
  assert.deepEqual(learn.reference.map((place) => place.id), ["rules", "manual", "story"], "reference never seals; Quick Start is Learn's first step now (Dec 18), not a Desk row");
});

test("drawer hints count what is open, and never name a level", () => {
  assert.equal(drawerHint("play", drawerContent("play", sealsAt(1))), "3 open");
  assert.equal(drawerHint("collect", drawerContent("collect", sealsAt(2))), "3 open", "the Card Library, the Collection and the Wardrobe");
  assert.equal(drawerHint("learn", drawerContent("learn", sealsAt(15))), "Rules & exams");
  assert.equal(drawerHint("office", drawerContent("office", sealsAt(15))), "Notices", "the Bulletin is a notice board, not a mode");
});

test("Desk search and the search page never list a closed place", () => {
  const sealOf = sealsAt(1);
  assert.equal(sealedResult({ type: "place", title: "Boss Blitz", route: { page: "playtest" } }, sealOf), true, "Boss Blitz by its own name, not Quick Duel's page");
  assert.equal(sealedResult({ type: "place", title: "Quick Duel", route: { page: "playtest" } }, sealOf), false);
  assert.equal(sealedResult({ type: "place", title: "Card Library", route: { page: "cards" } }, sealOf), true);
  assert.equal(sealedResult({ type: "place", title: "Full Rules", route: { page: "rules" } }, sealOf), false, "reference is never closed");
  assert.equal(sealedResult({ type: "card", title: "Card Library", route: { page: "cards" } }, sealOf), false, "only places are filtered");
  assert.equal(sealedResult({ type: "place", title: "Card Library", route: { page: "cards" } }, sealsAt(2)), false);
  const desk = readFileSync(new URL("../../app/shell/desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /searchDojo\(query\)\.filter\(\(result\) => !sealedResult\(result, sealOf\)\)/);
  const page = readFileSync(new URL("../../app/shell/search-page.tsx", import.meta.url), "utf8");
  assert.match(page, /searchDojo\(draftQuery\)\.filter\(\(result\) => !sealedResult\(result, sealOf\)\)/, "the full search page too");
});

test("Quick Duel leads the Play drawer and is never sealed", () => {
  assert.equal(drawerContent("play", sealsAt(1)).open[0].id, "playtest");
});

test("the Desk adopts the shell's rules: a non-modal dialog with the page inert, Escape clears then closes, the search is a combobox", () => {
  const desk = readFileSync(new URL("../../app/shell/desk.tsx", import.meta.url), "utf8");
  assert.match(desk, /role="dialog" aria-modal="false"/);
  assert.match(desk, /element\.inert = true/);
  assert.match(desk, /if \(query\) \{ setQuery\(""\)/, "Escape clears the search first");
  assert.match(desk, /role="combobox" aria-autocomplete="list"/);
  assert.match(desk, /aria-activedescendant=/);
  const app = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.match(app, /useShellHold\("desk", deskOpen\)/, "the open Desk holds the shell");
  for (const gone of ["dojo-index", "search-palette", "mobile-menu", "menuState"]) assert.ok(!app.includes(gone), gone);
});

test("the Desk has no sealed tile, chip or envelope left", () => {
  const desk = readFileSync(new URL("../../app/shell/desk.tsx", import.meta.url), "utf8");
  for (const gone of ["SealedEnvelope", "sealedPlace", "Also sealed", "desk-chip", "desk-seal", "nextUnlock"]) assert.ok(!desk.includes(gone), gone);
  const shell = readFileSync(new URL("../../app/shell/shell.css", import.meta.url), "utf8");
  for (const gone of [".desk-envelope", ".desk-chip", ".desk-tile--sealed", ".desk-mini-seal", ".shell-tab-seal"]) assert.ok(!shell.includes(gone), gone);
});

test("the search page puts the box and the first results on a phone's first screen (mobile audit shell-2)", () => {
  const page = readFileSync(new URL("../../app/shell/search-page.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../app/shell/search-page.css", import.meta.url), "utf8");
  assert.match(page, /const PHONE_GROUP_CAP = 5;/);
  assert.match(page, /useMediaQuery\("\(max-width: 600px\)"\)/);
  assert.match(page, /Show all \{group\.results\.length\}/);
  assert.match(css, /\.search-page-hero\.is-searching \.search-page-heading \{ display: none; \}/);
  assert.match(css, /\.search-group-more \{[^}]*min-height: 44px/);
});
