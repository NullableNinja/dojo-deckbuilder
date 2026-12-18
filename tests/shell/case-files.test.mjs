// Case Files: every case deals the Bosses it names, in ladder order, every Boss appears, and cases open in order.
import test from "node:test";
import assert from "node:assert/strict";
import { CASE_FILES, caseOpen } from "../../app/play/case-files.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import secondPrinting from "../../content/editions/second-printing/runtime.json" with { type: "json" };

test("each case deals its chosen Bosses as Rival, Mini-Boss and Final Boss", () => {
  for (const file of CASE_FILES) {
    const session = new EngineSession({ mode: "dojo-drama", seed: 4, fighters: [file.team[0]], rosters: [file.team], humanSeats: [0], rulesVersion: "t", table: file.table, difficulty: "certified", bossProfiles: file.bosses, event: { kind: "case", id: file.id } });
    assert.deepEqual(session.game.setup.bossProfiles, file.bosses, file.id);
    const again = EngineSession.restore(session.save());
    assert.deepEqual(again.game.setup.bossProfiles, file.bosses, "replays keep the ladder");
  }
});

test("all ten Bosses have a case", () => {
  // A Profile written for Boss rules revision 2 is not dealt by Case Files (the original rules): the preview plays it.
  const bosses = secondPrinting.cards.filter((card) => card.subtype === "Boss Profile" && !card.bossRevision).map((card) => card.catalogId);
  assert.equal(bosses.length, 10);
  const used = new Set(CASE_FILES.flatMap((file) => file.bosses));
  for (const boss of bosses) assert.ok(used.has(boss), boss);
});

test("cases open in order and the finale waits for the rest", () => {
  assert.equal(caseOpen(0, {}), true);
  assert.equal(caseOpen(1, {}), false);
  assert.equal(caseOpen(1, { [CASE_FILES[0].id]: { closed: true } }), true);
  const allButLast = Object.fromEntries(CASE_FILES.slice(0, -1).map((file) => [file.id, { closed: true }]));
  assert.equal(caseOpen(CASE_FILES.length - 1, allButLast), true);
  assert.equal(caseOpen(CASE_FILES.length - 1, { [CASE_FILES[0].id]: { closed: true } }), false);
});

// M5: Case Files is Boss Blitz's Cases tab. #cases (and every navigate({ page: "cases" })) lands there; the address bar
// is rewritten with replace, so Back does not bounce.
test("#cases redirects to Boss Blitz's Cases tab", async () => {
  const { parseRoute, readRoute, serializeRoute, topLevelRoute } = await import("../../app/shell/routing.ts");
  const cases = { page: "playtest", format: "boss-blitz", tab: "cases" };
  for (const hash of ["#cases", "#/cases", "#CASES", "#cases/"]) assert.deepEqual(parseRoute(hash), cases, hash);
  assert.equal(serializeRoute(cases), "#play/boss-blitz/cases");
  assert.deepEqual(parseRoute("#play/boss-blitz/cases"), cases);
  assert.equal(serializeRoute({ page: "cases" }), "#play/boss-blitz/cases", "old callers link to the tab");
  assert.deepEqual(topLevelRoute("cases"), cases);

  const calls = [];
  const location = { hash: "#cases" };
  globalThis.window = { location, history: { state: { kept: 1 }, replaceState: (state, _title, hash) => { calls.push({ state, hash }); location.hash = hash; }, pushState: () => assert.fail("a redirect never pushes") } };
  try {
    assert.deepEqual(readRoute(), cases);
    assert.deepEqual(calls, [{ state: { kept: 1 }, hash: "#play/boss-blitz/cases" }]);
  } finally { delete globalThis.window; }
});

// Owner, Dec 17: "Old Case Files links quietly open the right page." #case-files was the mode's own name before M5.
test("#case-files links quietly land on Boss Blitz's Cases tab", async () => {
  const { parseRoute, readRoute } = await import("../../app/shell/routing.ts");
  const cases = { page: "playtest", format: "boss-blitz", tab: "cases" };
  for (const hash of ["#case-files", "#/case-files", "#CASE-FILES", "#case-files/", "#case-files/11-a"]) {
    assert.deepEqual(parseRoute(hash), cases, hash);
  }
  const calls = [];
  const location = { hash: "#case-files" };
  globalThis.window = { location, history: { state: null, replaceState: (state, _title, hash) => { calls.push(hash); location.hash = hash; }, pushState: () => assert.fail("a redirect never pushes") } };
  try {
    assert.deepEqual(readRoute(), cases);
    assert.deepEqual(calls, ["#play/boss-blitz/cases"], "the address bar is rewritten in place");
  } finally { delete globalThis.window; }
});

// The mode is Boss Blitz everywhere (docs/bosses-v3.md §11): its short and old names land on it, Cases kept.
test("#boss-blitz, #bosses and #boss-rush quietly land on Boss Blitz", async () => {
  const { parseRoute, readRoute } = await import("../../app/shell/routing.ts");
  const blitz = { page: "playtest", format: "boss-blitz" };
  for (const hash of ["#boss-blitz", "#bosses", "#boss-rush", "#/Boss-Rush/", "#bosses/ladder"]) assert.deepEqual(parseRoute(hash), blitz, hash);
  for (const hash of ["#boss-blitz/cases", "#bosses/cases"]) assert.deepEqual(parseRoute(hash), { ...blitz, tab: "cases" }, hash);
  const calls = [];
  const location = { hash: "#boss-rush" };
  globalThis.window = { location, history: { state: null, replaceState: (state, _title, hash) => { calls.push(hash); location.hash = hash; }, pushState: () => assert.fail("a redirect never pushes") } };
  try {
    assert.deepEqual(readRoute(), blitz);
    assert.deepEqual(calls, ["#play/boss-blitz"], "the address bar is rewritten in place");
    // A query after the name is no address this router reads: it is left alone, never rewritten to Home.
    calls.length = 0;
    location.hash = "#bosses?x=1";
    readRoute();
    assert.deepEqual(calls, []);
  } finally { delete globalThis.window; }
});

test("#play names its format, and only Boss Blitz has a Cases tab", async () => {
  const { parseRoute, serializeRoute } = await import("../../app/shell/routing.ts");
  for (const format of ["quick-duel", "tag-team", "standard-clash", "boss-blitz"]) {
    assert.deepEqual(parseRoute(`#play/${format}`), { page: "playtest", format });
    assert.equal(serializeRoute({ page: "playtest", format }), `#play/${format}`);
  }
  assert.deepEqual(parseRoute("#play/tag-team/cases"), { page: "playtest", format: "tag-team" });
  assert.deepEqual(parseRoute("#play/not-a-format"), { page: "playtest" });
  assert.equal(serializeRoute({ page: "playtest", format: "tag-team", tab: "cases" }), "#play/tag-team");
});

test("the Boss Preview tab has its own link", async () => {
  const { parseRoute, serializeRoute } = await import("../../app/shell/routing.ts");
  const preview = { page: "playtest", format: "boss-blitz", tab: "preview" };
  assert.equal(serializeRoute(preview), "#play/boss-blitz/preview");
  assert.deepEqual(parseRoute("#play/boss-blitz/preview"), preview);
  assert.deepEqual(parseRoute("#play/tag-team/preview"), { page: "playtest", format: "tag-team" });
});
