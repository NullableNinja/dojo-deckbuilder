// The one place list (app/shell/site-navigation.ts, docs/design/nav-shell/plan.md M2): every destination once, one name
// each, exactly one owner tab per page, one Desk drawer per Desk place, and lock data read from the mode table.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { DESK_DRAWERS, PLACES, SHELL_TABS, backLabel, backRoute, drawerPlaces, ownerOfPage, placeKeys, pageLabel, placeOfPage, tabCurrent } from "../../app/shell/site-navigation.ts";
import { parseRoute, readPastedCode, serializeRoute } from "../../app/shell/routing.ts";

const routingSource = readFileSync(new URL("../../app/shell/routing.ts", import.meta.url), "utf8");
const SITE_PAGES = [...routingSource.match(/export type SitePage =([\s\S]*?);/)[1].matchAll(/"(\w+)"/g)].map((match) => match[1]);
const TABS = new Set(SHELL_TABS.map((tab) => tab.id));
const modes = () => JSON.parse(readFileSync(new URL("../../content/modes.json", import.meta.url), "utf8")).modes;

test("every route has exactly one owner: a bar tab or the ID card (the internal Design Lab is not listed)", () => {
  assert.ok(SITE_PAGES.length > 20);
  for (const page of SITE_PAGES) {
    if (page === "lab") { assert.equal(placeOfPage(page), null, "the Design Lab stays out of player-facing navigation"); continue; }
    // #cases is a retired address: it lands on Boss Blitz's Cases tab, so it has no place of its own.
    if (page === "cases") { assert.equal(parseRoute("#cases").page, "playtest"); continue; }
    const place = placeOfPage(page);
    assert.ok(place, `${page} has a place`);
    assert.ok(TABS.has(place.owner) || place.owner === "agent", `${page}: ${place.owner}`);
  }
});

test("no place is listed twice, and no two places share a name", () => {
  const ids = PLACES.map((place) => place.id);
  assert.equal(new Set(ids).size, ids.length);
  const labels = PLACES.map((place) => place.label.toLowerCase());
  assert.equal(new Set(labels).size, labels.length, "one name per place");
});

test("one name each: the names the audit found doubled are settled", () => {
  assert.equal(pageLabel("home"), "Home");
  assert.equal(pageLabel("playtest"), "Quick Duel");
  assert.equal(pageLabel("fieldtest"), "Corporate Ladder");
  assert.equal(pageLabel("cards"), "Card Library");
  assert.equal(pageLabel("duel"), "Fight a Friend");
  assert.equal(pageLabel("replay"), "Instant Replay");
  assert.equal(pageLabel("settings"), "Settings");
  assert.ok(PLACES.some((place) => place.label === "Boss Blitz" && place.page === "playtest"));
  for (const place of PLACES) assert.doesNotMatch(`${place.label} ${place.note}`, /campaigns/i, place.id);
});

test("every Desk place has one drawer; Home, Settings and saves are not in the Desk", () => {
  const drawers = new Set(DESK_DRAWERS.map((drawer) => drawer.id));
  assert.deepEqual([...drawers], ["play", "office", "collect", "learn"]);
  for (const place of PLACES) if (place.drawer) assert.ok(drawers.has(place.drawer), place.id);
  const inDesk = DESK_DRAWERS.flatMap((drawer) => drawerPlaces(drawer.id).map((place) => place.page));
  for (const page of ["home", "settings", "save", "search"]) assert.ok(!inDesk.includes(page), page);
});

test("the menu (plan §3): Play holds four with Today, the Office the Bulletin, Collect six, Learn the exams and the reading", () => {
  const ids = (drawer) => drawerPlaces(drawer).map((place) => place.id);
  assert.deepEqual(ids("play"), ["playtest", "campaigns", "fieldtest", "today"], "Play: 6 -> 4 -> 3 (Fight a Friend is Quick Duel's opponent choice), then Today moved under Play (Dec 18)");
  assert.deepEqual(ids("office"), ["bulletin"], "the Desk keeps the Bulletin (W2-03)");
  assert.deepEqual(ids("collect"), ["cards", "collection", "wardrobe", "forge", "personnel", "replay"]);
  assert.deepEqual(ids("learn").slice(0, 4), ["learn", "fundamentals", "rules", "manual"], "Kata Problems is The Fundamentals' practice shelf; Quick Start is Learn's first step (Dec 18), no Desk entry");
  assert.equal(placeOfPage("quickstart").drawer, undefined);
  assert.equal(placeOfPage("quickstart").parent, "learn", "its back arrow goes to Learn");
  assert.equal(pageLabel("today"), "Today", "Today's header names it, not Home");
});

test("Today's desks: found by search, filed under Today, back arrow to Today; old addresses land there", () => {
  for (const page of ["daily", "jobs", "review"]) {
    const place = placeOfPage(page);
    assert.equal(place.drawer, undefined, `${page} is not a Desk tile of its own`);
    assert.equal(place.mode === "today" || modes().find((mode) => mode.id === place.mode)?.within === "today", true, `${page} is Today's`);
    assert.deepEqual(backRoute({ page }), { page: "today" });
    assert.ok(place.aliases?.length, `${page} is still found by search`);
  }
  assert.deepEqual(backRoute({ page: "today" }), { page: "playtest" }, "Today is Play's (Dec 18)");
  const blitz = PLACES.find((place) => place.id === "boss-blitz");
  assert.equal(blitz.drawer, undefined, "Boss Blitz is a Play format, not a Desk tile");
  assert.ok(blitz.aliases.includes("case files"), "search finds the Case Files on Boss Blitz");
  assert.equal(PLACES.some((place) => place.page === "cases"), false, "no place for the retired #cases page");
});

test("aria-current on Today and its desks: the Play tab is 'inside' (Dec 18), the Desk and Home are not lit", () => {
  for (const page of ["today", "daily", "jobs", "review"]) {
    assert.deepEqual(SHELL_TABS.map((tab) => [tab.id, tabCurrent(tab.id, parseRoute(`#${page}`))]).filter(([, value]) => value), [["play", "true"]], page);
  }
  assert.deepEqual(SHELL_TABS.map((tab) => [tab.id, tabCurrent(tab.id, parseRoute("#bulletin"))]).filter(([, value]) => value), [["desk", "true"]], "the Bulletin stays the Desk's");
});

test("every old address of Today's desks and of Quick Start still lands (Dec 18 moves)", () => {
  const lands = { "#today": "today", "#today/daily": "daily", "#today/jobs": "jobs", "#today/review": "review", "#daily": "daily", "#jobs": "jobs", "#review": "review", "#today/schedule": "today", "#today/schedule/weekly-incident": "today", "#quickstart": "quickstart", "#quickstart/combat": "quickstart", "#home/weekly-incident": "bulletin" };
  for (const [hash, page] of Object.entries(lands)) {
    const route = parseRoute(hash);
    assert.equal(route.page, page, hash);
    assert.ok(placeOfPage(route.page), `${hash} has a place, so it gets a name, a lit tab and a back arrow`);
    assert.deepEqual(parseRoute(serializeRoute(route)), route, `${hash} round-trips through its canonical address ${serializeRoute(route)}`);
  }
});

test("Desk notes come from content/modes.json (M0): a mode's own place never drifts from its Desk line", () => {
  const modes = JSON.parse(readFileSync(new URL("../../content/modes.json", import.meta.url), "utf8")).modes;
  for (const mode of modes) {
    const own = PLACES.find((place) => place.mode === mode.id && !place.route?.tab);
    assert.ok(own, `${mode.id} has its own place`);
    assert.equal(own.note, mode.desk, `${own.id} reads its line from modes.json`);
  }
  for (const place of PLACES) assert.ok(place.note, `${place.id} has a line`);
});

test("Instant Replay is in the Desk, and Story Mode follows Quick Duel in the Play drawer", () => {
  assert.equal(placeOfPage("replay").drawer, "collect");
  assert.deepEqual(drawerPlaces("play").slice(0, 2).map((place) => place.id), ["playtest", "campaigns"]);
});

test("the bar: Home · Story · PLAY · Cards · Desk, each tab with its own page except the Desk", () => {
  assert.deepEqual(SHELL_TABS.map((tab) => tab.label), ["Home", "Story", "Play", "Cards", "Desk"]);
  assert.equal(SHELL_TABS.at(-1).page, undefined);
  for (const tab of SHELL_TABS) if (tab.page) assert.equal(ownerOfPage(tab.page), tab.id, `${tab.id} owns its own page`);
});

test("aria-current: 'page' on the tab's own page, 'true' on a deeper page it owns, never two tabs at once", () => {
  const currents = (route) => SHELL_TABS.map((tab) => [tab.id, tabCurrent(tab.id, route)]).filter(([, value]) => value);
  assert.deepEqual(currents({ page: "playtest" }), [["play", "page"]], "Play lights Play, not the Ladder");
  assert.deepEqual(currents({ page: "fieldtest" }), [["play", "true"]]);
  assert.deepEqual(currents({ page: "collection" }), [["cards", "true"]]);
  assert.deepEqual(currents({ page: "rules" }), [["desk", "true"]]);
  assert.deepEqual(currents({ page: "settings" }), [], "Settings belongs to the ID card");
  for (const page of SITE_PAGES) assert.ok(currents({ page }).length <= 1, page);
});

test("Settings stays behind the Field Agent ID card: no tab or drawer reaches it", () => {
  assert.equal(ownerOfPage("settings"), "agent");
  assert.equal(placeOfPage("settings").drawer, undefined);
});

// The level that opens each mode lives on the level track; the list only names the mode (content/modes.json, which
// arrives with the platform branch). Until then this checks the names against the platform table's ids.
const PLATFORM_MODE_IDS = ["quick-duel", "story-mode", "corporate-ladder", "fundamentals", "card-library", "collection", "personnel", "daily-bout", "replays", "kata", "forge", "job-board", "case-files", "boss-blitz", "friend-duels", "quarterly-review"];
test("every sealable place names a real mode, and reference never seals", () => {
  const modesFile = new URL("../../content/modes.json", import.meta.url);
  const ids = existsSync(modesFile) ? JSON.parse(readFileSync(modesFile, "utf8")).modes.map((mode) => mode.id) : PLATFORM_MODE_IDS;
  for (const place of PLACES) {
    if (place.reference) assert.equal(place.mode, undefined, place.id);
    if (place.mode) assert.ok(ids.includes(place.mode), `${place.id}: ${place.mode}`);
  }
  // One place per mode, besides a page's folder tab that is a place of its own (the Wardrobe, #collection/wardrobe):
  // it opens with its page's mode, so it shares it.
  const tabs = PLACES.filter((place) => place.mode && place.route && "tab" in place.route);
  for (const tab of tabs) assert.ok(PLACES.some((place) => place !== tab && place.page === tab.page && place.mode === tab.mode && !place.route), `${tab.id} shares its page's mode`);
  // A desk inside another page (the Job Board inside Today) shares its parent's mode.
  // A desk inside another page (the Job Board inside Today) shares its parent's mode, or has a mode `within` it.
  const within = (id) => JSON.parse(readFileSync(modesFile, "utf8")).modes.find((mode) => mode.id === id)?.within;
  const parentMode = (desk) => placeOfPage(desk.parent).mode;
  for (const desk of PLACES.filter((place) => place.parent)) assert.ok(desk.mode === parentMode(desk) || within(desk.mode) === parentMode(desk), `${desk.id} belongs to ${desk.parent}`);
  const named = PLACES.filter((place) => place.mode && !tabs.includes(place) && !(place.parent && place.mode === parentMode(place))).map((place) => place.mode);
  assert.equal(new Set(named).size, named.length, "one place per mode");
  for (const id of ids) assert.ok(named.includes(id), `mode ${id} has a place`);
});

test("modes 13 -> 11: Fight a Friend lives in Quick Duel and Kata Problems in The Fundamentals; old links land there", () => {
  const inside = { duel: ["playtest", "quick-duel", "#play/friend"], kata: ["fundamentals", "fundamentals", "#fundamentals/practice"] };
  for (const [page, [parent, parentMode, address]] of Object.entries(inside)) {
    const place = placeOfPage(page);
    assert.equal(place.drawer, undefined, `${page} is not a Desk tile of its own`);
    assert.equal(place.parent, parent);
    assert.equal(modes().find((mode) => mode.id === place.mode)?.within, parentMode, `${page} keeps its own Clearance Level inside ${parentMode}`);
    assert.deepEqual(backRoute({ page }), { page: parent });
    assert.ok(place.aliases?.length, `${page} is still found by search`);
    assert.equal(serializeRoute({ page }), address);
    assert.deepEqual(parseRoute(address), { page });
    assert.deepEqual(parseRoute(`#${page}`), { page }, `the old #${page} still opens it`);
  }
  // A friend's postcard link, old and new, opens the same duel; a pasted link of either form gives the code.
  assert.deepEqual(parseRoute("#duel/abc%2Fdef"), { page: "duel", code: "abc/def" });
  assert.deepEqual(parseRoute("#play/friend/abc%2Fdef"), { page: "duel", code: "abc/def" });
  assert.equal(serializeRoute({ page: "duel", code: "abc/def" }), "#play/friend/abc%2Fdef");
  assert.equal(readPastedCode("https://x.test/#duel/abc%2Fdef", "duel"), "abc/def");
  assert.equal(readPastedCode("https://x.test/#play/friend/abc%2Fdef", "duel"), "abc/def");
  assert.equal(readPastedCode("  abc  ", "duel"), "abc");
  assert.equal(readPastedCode("https://x.test/#replay/r1", "replay"), "r1");
  assert.deepEqual(parseRoute("#play/quick-duel"), { page: "playtest", format: "quick-duel" }, "a format is still a format");
  assert.deepEqual(parseRoute("#kata/second-printing/form-2/p9"), { page: "kata", edition: "second-printing", tab: "form-2", problem: "p9" });
});

test("Today's work counts under Today, the PLAY tab and the Desk's Play drawer, never the Desk or the Office (review NAV-2)", () => {
  for (const id of ["daily", "jobs", "review"]) assert.deepEqual(placeKeys(id), ["today", "tab:play", "drawer:play"], id);
  const all = ["daily", "jobs", "review", "today"].flatMap(placeKeys);
  assert.ok(!all.includes("tab:desk") && !all.includes("drawer:office"));
  assert.deepEqual(placeKeys("nowhere"), []);
});

test("a back arrow to a tab's root names the tab: Today goes Back to Play, not Back to Quick Duel (review NAV-6)", () => {
  assert.equal(backLabel(backRoute(parseRoute("#today")).page), "Play");
  assert.equal(backLabel(backRoute(parseRoute("#daily")).page), "Today", "a desk's arrow still names Today");
  assert.equal(backLabel("home"), "Home");
  assert.match(readFileSync("app/shell/shell-top.tsx", "utf8"), /aria-label=\{`Back to \$\{backLabel\(back\.page\)\}`\}/);
});
