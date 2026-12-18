// The community client (app/platform/cloud-community.ts, docs/supabase-setup.md step 2c): additive and never required.
// Sign-in off or signed out sends nothing and reads empty lists; zero cloud rows leave the local game exactly as it is;
// downloaded ghosts are re-checked against the card pool and reported ones stay hidden on the device; no request ever
// asks for a user id. The database side is attacked in tests/platform/supabase-policies.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { draftPool, marketDraftFilter } from "../../engine/run/draft.mjs";
import { CLIENT_WRITE_SPACING_MS, communityFailureOf, createCommunityCloud, FALLBACK_HANDLE, lastCommunityProblem, ghostsFromCloud, hiddenGhosts, mixCloudGhosts, pullsFromCloud, standingsFromCloud } from "../../app/platform/cloud-community.ts";
import { isSynced, recordSpec } from "../../app/platform/save-manifest.ts";
import { resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";
import { memoryStorage } from "../fixtures/veteran-device.mjs";

const data = await loadSecondPrintingGameData();
const pool = { cards: data.cards, definition: data.definition };
const fighter = data.cards.find((card) => card.cardType === "Character").catalogId;
const deck = draftPool(data.cards, marketDraftFilter(data.definition)).slice(0, 6);
const ID = (n) => `${String(n).repeat(8)}-aaaa-4aaa-8aaa-${String(n).repeat(12)}`;
const row = (n, extra = {}) => ({ id: ID(n), handle: "Laminated Tiger", floor: 4, fighter, deck, run_seed: 9000 + n, ...extra });
const config = { url: "https://example-project.supabase.co", anonKey: "sb_publishable_example_key_0123456789", host: "example-project.supabase.co", redirectUrl: null, providers: [] };

function recordingFetch(answer = () => new Response("[]", { status: 200 })) {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url: String(url), init }); return answer(String(url), init); };
  return { calls, fetch };
}

test.beforeEach(() => { setSaveBackend("visit", () => memoryStorage()); hiddenGhosts.forget(); });
test.afterEach(() => { resetSaveBackends(); hiddenGhosts.forget(); });

test("sign-in off: every read is empty and every write answers off, without a single request", async () => {
  const { calls, fetch } = recordingFetch();
  const community = createCommunityCloud(null, { fetch, accessToken: async () => "token" });
  assert.deepEqual(await community.ghosts(4, pool), []);
  assert.deepEqual(await community.packPulls(new Set([fighter])), []);
  assert.deepEqual(await community.rivalryStandings(new Set(["day-shift"])), []);
  assert.deepEqual(await community.fileGhost({ handle: "x", fighter, deck, floor: 4, seed: 1 }), { ok: false, reason: "off" });
  assert.deepEqual(await community.fileRivalryKos("day-shift", 1), { ok: false, reason: "off" });
  assert.equal(calls.length, 0);
});

test("signed out: nothing is sent, reads are empty", async () => {
  const { calls, fetch } = recordingFetch();
  const community = createCommunityCloud(config, { fetch, accessToken: async () => null });
  assert.deepEqual(await community.ghosts(4, pool), []);
  assert.deepEqual(await community.filePackPulls([fighter]), { ok: false, reason: "signed-out" });
  assert.equal(calls.length, 0);
});

test("offline or a refused read is an empty list, never an error", async () => {
  const community = createCommunityCloud(config, { fetch: async () => { throw new TypeError("network down"); }, accessToken: async () => "token" });
  assert.deepEqual(await community.ghosts(4, pool), []);
  assert.equal(lastCommunityProblem(), "network down", "the reason is kept for the console, never shown");
  const tokenless = createCommunityCloud(config, { fetch: async () => new Response("[]"), accessToken: async () => { throw new Error("refresh failed"); } });
  assert.deepEqual(await tokenless.fileRivalryKos("day-shift", 1), { ok: false, reason: "offline" });
  const refused = createCommunityCloud(config, { fetch: async () => new Response('{"message":"permission denied for table ladder_ghosts"}', { status: 401 }), accessToken: async () => "token" });
  assert.deepEqual(await refused.ghosts(4, pool), []);
  assert.deepEqual(await refused.rivalryStandings(new Set(["day-shift"])), []);
});

test("requests name only granted columns and the file_* functions; never a user id", async () => {
  const { calls, fetch } = recordingFetch((url) => new Response(url.includes("file_ladder_ghost") ? JSON.stringify(ID(7)) : "[]", { status: 200 }));
  const community = createCommunityCloud(config, { fetch, accessToken: async () => "player-token" });
  await community.ghosts(4, pool);
  await community.packPulls(new Set());
  await community.rivalryStandings(new Set());
  assert.deepEqual(await community.fileGhost({ handle: "ignored", fighter, deck, floor: 4, seed: 5 }), { ok: true, value: ID(7) });
  await community.filePackPulls([fighter, "<bad>"]);
  await community.fileRivalryKos("day-shift", 2);
  for (const { url, init } of calls) {
    assert.ok(url.startsWith(config.url), url);
    assert.doesNotMatch(url + (init.body ?? ""), /user_id|select=\*|email/, url);
    assert.equal(init.headers.Authorization, "Bearer player-token");
    assert.equal(init.credentials, "omit");
  }
  assert.deepEqual(calls.filter(({ init }) => init.method === "POST").map(({ url }) => url.replace(config.url, "")),
    ["/rest/v1/rpc/rivalry_standings", "/rest/v1/rpc/file_ladder_ghost", "/rest/v1/rpc/file_pack_pulls", "/rest/v1/rpc/file_rivalry_kos"]);
  assert.deepEqual(JSON.parse(calls.find(({ url }) => url.includes("file_pack_pulls")).init.body), { pulled: [fighter] }, "malformed ids never leave");
  assert.doesNotMatch(calls.find(({ url }) => url.includes("file_ladder_ghost")).init.body, /ignored/, "the nameplate is the database's, never sent");
});

test("downloaded ghosts are re-checked: illegal, malformed and reported ones are dropped; no nameplate falls back", () => {
  const rows = [row(1), row(2, { fighter: deck[0] }), row(3, { deck: ["NOT-A-CARD"] }), row(4, { id: "not-an-id" }), row(5, { handle: null, run_seed: "77" }), "junk", row(6)];
  const ghosts = ghostsFromCloud(rows, pool, new Set([ID(6)]));
  assert.deepEqual(ghosts.map((ghost) => ghost.cloudId), [ID(1), ID(5)]);
  assert.equal(ghosts[1].handle, FALLBACK_HANDLE);
  assert.equal(ghosts[1].seed, 77);
  assert.deepEqual(Object.keys(ghosts[0]).sort(), ["cloudId", "deck", "fighter", "floor", "handle", "seed"]);
});

test("zero cloud rows leave the local list itself; rows are mixed in after it", () => {
  const local = [{ handle: "Your old Floor 4 self" }];
  assert.equal(mixCloudGhosts(local, []), local);
  const cloud = ghostsFromCloud([row(1), row(2)], pool);
  assert.deepEqual(mixCloudGhosts(local, cloud).map((ghost) => ghost.handle), ["Your old Floor 4 self", "Laminated Tiger", "Laminated Tiger"]);
  assert.equal(mixCloudGhosts(local, cloud, 2).length, 2);
});

test("Report hides a ghost on this device at once, keeps it hidden for the visit, and sends nothing", async () => {
  const storage = memoryStorage();
  setSaveBackend("visit", () => storage);
  hiddenGhosts.forget();
  const { calls, fetch } = recordingFetch(() => new Response(JSON.stringify([row(1), row(2)]), { status: 200 }));
  const community = createCommunityCloud(config, { fetch, accessToken: async () => "token" });
  hiddenGhosts.hide(ID(1));
  hiddenGhosts.hide("not-an-id");
  assert.equal(calls.length, 0, "a report sends nothing");
  assert.deepEqual((await community.ghosts(4, pool)).map((ghost) => ghost.cloudId), [ID(2)]);
  hiddenGhosts.forget();
  assert.deepEqual([...hiddenGhosts.get()], [ID(1)], "kept in the record");
  assert.deepEqual(JSON.parse(storage.getItem(saveKey("cloud-hidden-ghosts-v1"))), [ID(1)]);
  assert.equal(recordSpec("cloud-hidden-ghosts-v1", "visit")?.policy, "device");
  assert.equal(isSynced("cloud-hidden-ghosts-v1"), false, "never leaves the device");
});

test("pulls and standings keep only cards and sides this build knows", () => {
  assert.deepEqual(pullsFromCloud([{ pulled_on: "2026-12-11", catalog_id: fighter, pulls: 3 }, { pulled_on: "2026-12-11", catalog_id: "DDB-ZZZ-999", pulls: 1 }, { pulled_on: "x", catalog_id: fighter, pulls: 1 }], new Set([fighter])),
    [{ pulledOn: "2026-12-11", catalogId: fighter, pulls: 3 }]);
  assert.deepEqual(standingsFromCloud([{ season: 24, side: "day-shift", players: 3, kos: "41" }, { season: 24, side: "spam-side", players: 1, kos: 5 }], new Set(["day-shift"])),
    [{ season: 24, side: "day-shift", players: 3, kos: 41 }]);
});

test("the database's refusals read as plain reasons", () => {
  assert.equal(communityFailureOf(400, '{"message":"paper_fu_community_not_signed_in"}'), "signed-out");
  assert.equal(communityFailureOf(400, '{"message":"paper_fu_ghost_rate_limited"}'), "rate-limited");
  assert.equal(communityFailureOf(400, '{"message":"paper_fu_pulls_daily_cap"}'), "capped");
  assert.equal(communityFailureOf(400, '{"message":"paper_fu_rivalry_side_locked"}'), "capped");
  assert.equal(communityFailureOf(503, ""), "offline");
  assert.equal(communityFailureOf(400, "new row violates check constraint"), "refused");
});

test("before the owner runs Migration 3: missing tables and functions read as empty, writes fail quietly, no console", async (t) => {
  const quiet = ["log", "info", "warn", "error", "debug"].map((level) => t.mock.method(console, level));
  // What the Data API answers for a table or function that does not exist yet (PGRST205 / PGRST202, HTTP 404).
  const missing = (url) => new Response(JSON.stringify(url.includes("/rpc/")
    ? { code: "PGRST202", message: "Could not find the function in the schema cache" }
    : { code: "PGRST205", message: "Could not find the table in the schema cache" }), { status: 404 });
  const community = createCommunityCloud(config, { fetch: async (url) => missing(String(url)), accessToken: async () => "token" });
  assert.deepEqual(await community.ghosts(4, pool), []);
  assert.deepEqual(await community.packPulls(new Set([fighter])), []);
  assert.deepEqual(await community.rivalryStandings(new Set(["day-shift"])), []);
  assert.deepEqual(await community.fileGhost({ handle: "x", fighter, deck, floor: 4, seed: 1 }), { ok: false, reason: "refused" });
  assert.deepEqual(await community.filePackPulls([fighter]), { ok: false, reason: "refused" });
  assert.deepEqual(await community.fileRivalryKos("day-shift", 1), { ok: false, reason: "refused" });
  assert.deepEqual(mixCloudGhosts(["local"], await community.ghosts(4, pool)), ["local"], "the local game, unchanged");
  assert.equal(quiet.reduce((sum, spy) => sum + spy.mock.callCount(), 0), 0, "nothing in the console");
});

test("writes of one kind are spaced on this device: a second write too soon sends nothing", async () => {
  let clock = 1_000_000;
  const { calls, fetch } = recordingFetch((url) => new Response(url.includes("file_ladder_ghost") ? JSON.stringify(ID(3)) : "1", { status: 200 }));
  const community = createCommunityCloud(config, { fetch, accessToken: async () => "token", now: () => clock });
  const ghost = { handle: "x", fighter, deck, floor: 4, seed: 1 };
  assert.equal((await community.fileGhost(ghost)).ok, true);
  assert.deepEqual(await community.fileGhost(ghost), { ok: false, reason: "rate-limited" });
  assert.equal((await community.filePackPulls([fighter])).ok, true, "another kind is not held up");
  assert.equal(calls.length, 2);
  clock += CLIENT_WRITE_SPACING_MS.ghost;
  assert.equal((await community.fileGhost(ghost)).ok, true, "after the spacing a ghost files again");
  assert.equal(calls.length, 3);
});

test("a write that went nowhere (signed out) does not hold up the next one", async () => {
  let token = null;
  const { calls, fetch } = recordingFetch(() => new Response("1", { status: 200 }));
  const community = createCommunityCloud(config, { fetch, accessToken: async () => token, now: () => 5 });
  assert.deepEqual(await community.filePackPulls([fighter]), { ok: false, reason: "signed-out" });
  token = "token";
  assert.deepEqual(await community.filePackPulls([fighter]), { ok: true, value: 1 });
  assert.equal(calls.length, 1);
});

test("two writes of one kind at once send one request: the slot is taken before the first is sent", async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { calls, fetch } = recordingFetch(async () => { await gate; return new Response("1", { status: 200 }); });
  const community = createCommunityCloud(config, { fetch, accessToken: async () => "token", now: () => 7 });
  const first = community.filePackPulls([fighter]);
  const second = community.filePackPulls([fighter]);
  release();
  assert.deepEqual(await second, { ok: false, reason: "rate-limited" });
  assert.deepEqual(await first, { ok: true, value: 1 });
  assert.equal(calls.length, 1);
});
