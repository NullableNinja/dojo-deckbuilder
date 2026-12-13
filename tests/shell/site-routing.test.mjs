// The public hash routes: the game lives at #play, and old #playtest links still resolve to it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseRoute, serializeRoute, topLevelRoute } from "../../app/shell/routing.ts";

test("the game page is published as #play", () => {
  assert.equal(serializeRoute({ page: "playtest" }), "#play");
  assert.deepEqual(parseRoute("#play"), { page: "playtest" });
  assert.deepEqual(parseRoute("https://example.test/dojo/#play"), { page: "playtest" });
});

test("legacy #playtest links and deep links land on the game page", () => {
  for (const hash of ["#playtest", "#playtest/", "#/playtest", "#PLAYTEST", "#playtest/quick-duel", "#playtest/anything/else"]) {
    assert.deepEqual(parseRoute(hash), { page: "playtest" }, hash);
  }
});

test("other routes are unchanged", () => {
  assert.equal(serializeRoute({ page: "cards", cardId: "DDB-ATK-CORE-001" }), "#cards/DDB-ATK-CORE-001");
  assert.deepEqual(parseRoute("#rules/8-combat/reversal"), { page: "rules", chapterId: "8-combat", sectionId: "reversal" });
  assert.deepEqual(parseRoute("#players"), { page: "home" });
});

test("the retired Test Arena route falls back to home", () => {
  assert.deepEqual(parseRoute("#arena"), { page: "home" });
});

test("the Corporate Ladder lives at #ladder, and old #fieldtest links still open it", () => {
  assert.deepEqual(parseRoute("#ladder"), { page: "fieldtest" });
  assert.deepEqual(parseRoute("#kata"), { page: "kata" });
  assert.deepEqual(parseRoute("#kata/second-printing"), { page: "kata", edition: "second-printing" });
  assert.equal(serializeRoute({ page: "kata", edition: "first-printing" }), "#kata/first-printing");
  assert.equal(serializeRoute({ page: "kata" }), "#kata");
  assert.deepEqual(parseRoute("#fieldtest"), { page: "fieldtest" });
  assert.equal(serializeRoute({ page: "fieldtest" }), "#ladder");
});

test("the retired Campaigns home's links land in Story Mode: #campaigns and #campaigns/<fighter>", () => {
  // Old bookmarks never land on a dead page: the bare home is Story Mode's home and a fighter's sheet its board (the
  // picker when no run is on; tests/story/story-classic-retired.test.mjs).
  assert.deepEqual(parseRoute("#campaigns"), { page: "campaigns", story: {} });
  assert.deepEqual(parseRoute("#campaigns/"), { page: "campaigns", story: {} });
  assert.deepEqual(parseRoute("#campaigns/DDB-CHR-CORE-001"), { page: "campaigns", story: { view: "board" } });
  assert.equal(serializeRoute(parseRoute("#campaigns")), "#campaigns/story");
  assert.equal(serializeRoute(parseRoute("#campaigns/DDB-CHR-CORE-001")), "#campaigns/story/board");
  assert.deepEqual(topLevelRoute("campaigns"), { page: "campaigns", story: {} });
  assert.equal(serializeRoute(topLevelRoute("campaigns")), "#campaigns/story");
});

test("Story Mode's addresses: the picker, the board and the Arc Ledger; the retired Classic boards' land on the board", () => {
  assert.equal(serializeRoute({ page: "campaigns", story: {} }), "#campaigns/story");
  assert.deepEqual(parseRoute("#campaigns/story"), { page: "campaigns", story: {} });
  assert.deepEqual(parseRoute("#campaigns/story/"), { page: "campaigns", story: {} });
  assert.equal(serializeRoute({ page: "campaigns", story: { view: "board" } }), "#campaigns/story/board");
  assert.deepEqual(parseRoute("#campaigns/story/board"), { page: "campaigns", story: { view: "board" } });
  assert.equal(serializeRoute({ page: "campaigns", story: { view: "ledger" } }), "#campaigns/story/ledger");
  assert.deepEqual(parseRoute("#campaigns/Story/Ledger"), { page: "campaigns", story: { view: "ledger" } });
  // The Classic boards (v1, retired Dec 12): their home, acts, hearing and Night Book, and anything else under story/.
  for (const old of ["classic", "ii", "VI", "vii", "hearing", "Night-Book"]) assert.deepEqual(parseRoute(`#campaigns/story/${old}`), { page: "campaigns", story: { view: "board" } }, old);
});

test("Story Mode leads the Story tab and follows Quick Duel in the Play drawer; nothing offers the retired Campaigns", async () => {
  const { PLACES, SHELL_TABS, drawerPlaces, placeOfPage } = await import("../../app/shell/site-navigation.ts");
  assert.equal(SHELL_TABS.find((tab) => tab.id === "story").page, "campaigns");
  assert.deepEqual(drawerPlaces("play").slice(0, 2).map((place) => place.page), ["playtest", "campaigns"]);
  const item = placeOfPage("campaigns");
  assert.ok(item && item.label === "Story Mode" && item.note);
  for (const place of PLACES) assert.doesNotMatch(`${place.label} ${place.note}`, /campaigns/i, place.id);
  // Personal Settings stay behind the Field Agent menu: no drawer lists them.
  assert.ok(PLACES.every((place) => place.page !== "settings" || !place.drawer));
});

test("a fighter's Personnel File has its own address", () => {
  assert.deepEqual(parseRoute("#personnel/DDB-CHR-CORE-001"), { page: "personnel", fighterId: "DDB-CHR-CORE-001" });
  assert.deepEqual(parseRoute("#personnel"), { page: "personnel" });
  assert.equal(serializeRoute({ page: "personnel", fighterId: "DDB-CHR-CORE-001" }), "#personnel/DDB-CHR-CORE-001");
  assert.equal(serializeRoute({ page: "personnel" }), "#personnel");
});

test("the shell mounts Story Mode's home for every #campaigns address: no Classic page is left to choose", () => {
  const shell = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  const routes = readFileSync(new URL("../../app/shell/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /row\(\{ hash: "campaigns", id: "campaigns", loading: "mat", page: lazyWithRetry\(\(\) => import\("\.\.\/story\/story-home"\)\), props: \(route\) => \(\{ board: route\.story\.view === "board", ledger: route\.story\.view === "ledger" \}\) \}\),/);
  for (const source of [shell, routes]) assert.doesNotMatch(source, /StoryModePage|isClassicStory|classicPage/);
});

test("every Settings tab has its own address; #save stays the Your saves tab", () => {
  for (const tab of ["you", "look", "play"]) {
    assert.deepEqual(parseRoute(`#settings/${tab}`), { page: "settings", tab });
    assert.equal(serializeRoute({ page: "settings", tab }), `#settings/${tab}`);
  }
  assert.deepEqual(parseRoute("#settings/LOOK"), { page: "settings", tab: "look" });
  assert.deepEqual(parseRoute("#settings"), { page: "settings" });
  assert.equal(serializeRoute({ page: "settings" }), "#settings");
  assert.deepEqual(parseRoute("#save"), { page: "save" });
});

test("the menu (lane 38): every old hash lands on its new home, rewritten with replace", async () => {
  const { readRoute } = await import("../../app/shell/routing.ts");
  const homes = [
    ["#daily", { page: "daily" }, "#today/daily"],
    ["#jobs", { page: "jobs" }, "#today/jobs"],
    ["#review", { page: "review" }, "#today/review"],
    ["#cases", { page: "playtest", format: "boss-blitz", tab: "cases" }, "#play/boss-blitz/cases"],
    ["#campaigns/story/classic", { page: "campaigns", story: { view: "board" } }, null],
    ["#campaigns/story/hearing", { page: "campaigns", story: { view: "board" } }, null],
    ["#campaigns/story/night-book", { page: "campaigns", story: { view: "board" } }, null],
  ];
  for (const [hash, route, written] of homes) {
    const calls = [];
    const location = { hash };
    globalThis.window = { location, history: { state: null, replaceState: (_state, _title, next) => { calls.push(next); location.hash = next; }, pushState: () => assert.fail("a redirect never pushes") } };
    try {
      const landed = readRoute();
      if (route.page === "campaigns") assert.equal(landed.page, "campaigns", hash);
      else assert.deepEqual(landed, route, hash);
      assert.equal(calls.length, 1, `${hash} is rewritten once`);
      assert.equal(calls[0], written ?? serializeRoute(landed), hash);
      assert.notEqual(calls[0], hash);
    } finally { delete globalThis.window; }
  }
  for (const page of ["daily", "jobs", "review"]) assert.deepEqual(parseRoute(serializeRoute({ page })), { page }, `#today/${page} round-trips`);
  assert.deepEqual(parseRoute("#today"), { page: "today" });
  assert.deepEqual(parseRoute("#today/nonsense"), { page: "today" });
});
