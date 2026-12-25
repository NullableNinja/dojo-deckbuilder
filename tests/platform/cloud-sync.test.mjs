// Cloud sync (app/platform/cloud-sync.ts) against a fake backend that behaves like the database: one row, a revision that must
// move forward by one, and the shape checks. Also the build settings (app/platform/cloud-config.ts) and the Supabase client's
// sign-in and storage rules (app/platform/cloud-supabase.ts) with a fake network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crc32, economy, parseStoredRecord } from "../../app/career/career.ts";
import { CLOUD_SAVE_LIMIT, cloudSaveOf, isCloudSave, mergeSaves, syncOnce } from "../../app/platform/cloud-sync.ts";
import { readCloudConfig, withoutTokenFragment } from "../../app/platform/cloud-config.ts";
import { createSupabaseCloud, failureOf } from "../../app/platform/cloud-supabase.ts";
import { exportableRecords, saveKey } from "../../app/platform/save-store.ts";
import { databaseRefusal } from "../fixtures/cloud-database.mjs";

const careerState = ({ merit = 0, wins = 0, opened = [], profileId = "p1", tickets = 0 } = {}) => {
  const base = economy.newCareer({ profileId, createdAt: "2026-12-01T00:00:00Z", rngSeed: 5 });
  return { ...base, merit, opened: [...new Set([...base.opened, ...opened])], wallet: { ...base.wallet, "booster-ticket": tickets }, stats: { wins, losses: 0, byMode: {} } };
};
const careerRecord = (state) => JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });

/** A device: its records and change times, written the way app/platform/cloud-runtime.ts writes them. */
function device(records = {}, stamps = {}) {
  const state = { records: { ...records }, stamps: { ...stamps } };
  return { state, read: () => ({ records: { ...state.records }, stamps: { ...state.stamps } }), apply(changes, merged) { Object.assign(state.records, changes); for (const name of Object.keys(changes)) if (merged[name]) state.stamps[name] = merged[name]; } };
}

/** The database, as far as sync can tell: one row, revision checks, and the setup SQL's size and shape checks. */
function fakeBackend({ failNext = [] } = {}) {
  const db = { row: null, writes: 0 };
  return {
    db,
    async load() { return db.row && structuredClone(db.row); },
    async store(save, expected) {
      const failure = failNext.shift();
      if (failure) return { ok: false, reason: failure };
      const refusal = databaseRefusal(save); // the setup SQL's own checks (tests/fixtures/cloud-database.mjs)
      if (refusal) return { ok: false, reason: refusal === "paper_fu_save_too_large" ? "too-large" : "refused" };
      if ((db.row?.revision ?? 0) !== expected) return { ok: false, reason: "conflict" };
      db.writes += 1;
      db.row = { save: structuredClone(save), revision: expected + 1, updatedAt: new Date().toISOString() };
      return { ok: true, row: structuredClone(db.row) };
    },
  };
}
const careerOf = (records) => parseStoredRecord(records["paper-fu-career-v1"]);

test("the first sign-in uploads this device's progress and leaves device-only records and secrets at home", async () => {
  const backend = fakeBackend();
  const phone = device({ "paper-fu-career-v1": careerRecord(careerState({ merit: 900, wins: 3 })), "paper-fu-kata-v1": "{}", "ddb-engine-duel": "{\"match\":1}", "paper-fu-replays-v1": "[1]", "cloud-session-v1": "token", "paper-fu-mat-layout": "table" });
  const result = await syncOnce(backend, phone);
  assert.equal(result.status, "synced");
  assert.deepEqual(Object.keys(backend.db.row.save.keys).sort(), ["paper-fu-career-v1", "paper-fu-kata-v1"]);
});

test("a second device signing in keeps both devices' wins, cards and Merit", async () => {
  const backend = fakeBackend();
  const phone = device({ "paper-fu-career-v1": careerRecord(careerState({ merit: 900, wins: 3, opened: ["DDB-ATK-CORE-001"] })) });
  const laptop = device({ "paper-fu-career-v1": careerRecord(careerState({ merit: 400, wins: 5, opened: ["DDB-ATK-CORE-002"], profileId: "p2" })) });
  await syncOnce(backend, phone);
  await syncOnce(backend, laptop);
  await syncOnce(backend, phone);
  for (const records of [phone.state.records, laptop.state.records, backend.db.row.save.keys]) {
    const career = careerOf(records);
    assert.equal(career.merit, 900);
    assert.equal(career.stats.wins, 5);
    assert.ok(career.opened.includes("DDB-ATK-CORE-001") && career.opened.includes("DDB-ATK-CORE-002"));
    assert.equal(career.profileId, "p1", "every device ends up with the cloud's career id");
  }
});

test("syncing again changes nothing and uploads nothing (no wallet counted twice)", async () => {
  const backend = fakeBackend();
  const phone = device({ "paper-fu-career-v1": careerRecord(careerState({ tickets: 2 })) });
  const laptop = device({ "paper-fu-career-v1": careerRecord(careerState({ tickets: 1, profileId: "p2" })) });
  await syncOnce(backend, phone);
  await syncOnce(backend, laptop);
  const tickets = careerOf(laptop.state.records).wallet["booster-ticket"];
  assert.equal(tickets, 2, "two different careers joining add their wallets once; the laptop's ticket is the starter grant the phone holds too");
  const writes = backend.db.writes;
  for (let round = 0; round < 3; round += 1) { await syncOnce(backend, laptop); await syncOnce(backend, phone); }
  assert.equal(careerOf(laptop.state.records).wallet["booster-ticket"], tickets);
  assert.equal(careerOf(phone.state.records).wallet["booster-ticket"], tickets);
  assert.equal(backend.db.writes, writes, "catching up downloads; nothing new is uploaded");
  assert.equal((await syncOnce(backend, phone)).status, "up-to-date");
});

test("settings and mode progress: the copy changed most recently wins, record by record", async () => {
  const backend = fakeBackend();
  const phone = device({ "paper-fu-theme": "dark", "paper-fu-kata-v1": "phone kata" }, { "paper-fu-theme": "2026-12-10T10:00:00Z", "paper-fu-kata-v1": "2026-12-01T00:00:00Z" });
  const laptop = device({ "paper-fu-theme": "light", "paper-fu-kata-v1": "laptop kata" }, { "paper-fu-theme": "2026-12-09T10:00:00Z", "paper-fu-kata-v1": "2026-12-05T00:00:00Z" });
  await syncOnce(backend, phone);
  await syncOnce(backend, laptop);
  assert.equal(laptop.state.records["paper-fu-theme"], "dark", "the phone's newer theme wins");
  assert.equal(laptop.state.records["paper-fu-kata-v1"], "laptop kata", "the laptop's newer Kata progress wins");
  assert.equal(backend.db.row.save.keys["paper-fu-kata-v1"], "laptop kata");
  assert.equal(backend.db.row.save.stamps["paper-fu-theme"], "2026-12-10T10:00:00Z");
});

test("a record only one side has is kept: a sync never removes anything", () => {
  const local = cloudSaveOf({ "paper-fu-cases-v1": "cases" }, {});
  const remote = cloudSaveOf({ "paper-fu-daily-v1": "daily" }, {});
  assert.deepEqual(Object.keys(mergeSaves(local, remote).keys).sort(), ["paper-fu-cases-v1", "paper-fu-daily-v1"]);
});

test("another device writing in between is a conflict: download, merge and try again", async () => {
  const backend = fakeBackend();
  const laptop = device({ "paper-fu-career-v1": careerRecord(careerState({ merit: 300, wins: 2 })) });
  await syncOnce(backend, laptop);
  const phone = device({ "paper-fu-career-v1": careerRecord(careerState({ merit: 800, wins: 1 })) });
  const realLoad = backend.load;
  let raced = false;
  backend.load = async () => {
    const row = await realLoad();
    if (!raced) { raced = true; await syncOnce({ ...backend, load: realLoad }, device({ "paper-fu-career-v1": careerRecord(careerState({ merit: 300, wins: 9 })) })); }
    return row;
  };
  const result = await syncOnce(backend, phone);
  assert.equal(result.status, "synced");
  const career = careerOf(backend.db.row.save.keys);
  assert.equal(career.merit, 800);
  assert.equal(career.stats.wins, 9, "the racing device's wins survive");
});

test("service refusals are reported, not retried in a loop; offline keeps the device as it is", async () => {
  const records = { "paper-fu-theme": "dark" };
  assert.equal((await syncOnce(fakeBackend({ failNext: ["rate-limited"] }), device(records))).status, "rate-limited");
  assert.equal((await syncOnce(fakeBackend({ failNext: ["conflict", "conflict", "conflict"] }), device(records))).status, "conflict");
  const offline = { load: async () => { throw new Error("network"); }, store: async () => assert.fail("no upload while offline") };
  const phone = device(records);
  assert.equal((await syncOnce(offline, phone)).status, "offline");
  assert.deepEqual(phone.state.records, records);
});

test("a save over the cloud limit is not sent", async () => {
  const backend = fakeBackend();
  const result = await syncOnce(backend, device({ "paper-fu-living-dojo-v1": "x".repeat(CLOUD_SAVE_LIMIT) }));
  assert.equal(result.status, "too-large");
  assert.equal(backend.db.row, null);
});

test("a cloud row that is not a Paper-Fu save is ignored, never written to the device", async () => {
  const backend = fakeBackend();
  backend.db.row = { save: { format: "other", keys: { "paper-fu-theme": "evil" } }, revision: 1, updatedAt: "" };
  const phone = device({ "paper-fu-theme": "dark" });
  await syncOnce(backend, phone);
  assert.equal(phone.state.records["paper-fu-theme"], "dark");
  for (const junk of [null, [], { format: "paper-fu-profile", version: 1, savedAt: "x", keys: { a: 1 } }, { format: "paper-fu-profile", version: 2, savedAt: "x", keys: {} }, { format: "paper-fu-profile", version: 1, savedAt: "x", keys: {}, stamps: [] }]) assert.ok(!isCloudSave(junk));
});

// ---------- Build settings ----------

test("sign-in stays off without settings, and refuses anything unsafe", () => {
  const anon = "sb_publishable_abcdefghijklmnopqrstuvwxyz";
  assert.equal(readCloudConfig({}), null);
  assert.equal(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co" }), null, "no key");
  assert.equal(readCloudConfig({ VITE_SUPABASE_URL: "http://abc.supabase.co", VITE_SUPABASE_ANON_KEY: anon }), null, "not https");
  assert.equal(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: "sb_secret_abcdefghijklmnopqrstuvwxyz" }), null, "a secret key");
  const serviceRole = `x.${btoa(JSON.stringify({ role: "service_role" })).replace(/=+$/, "")}.signature-part`;
  assert.equal(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: serviceRole }), null, "a service_role JWT");
  const jwt = (payload) => `x.${btoa(JSON.stringify(payload)).replace(/=+$/, "")}.signature-part`;
  assert.equal(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: jwt({ role: "supabase_admin" }) }), null, "a JWT for any role but anon");
  assert.equal(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: "x.not-base64-json!.signature-part" }), null, "a JWT that cannot be read");
  assert.notEqual(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: jwt({ role: "anon", iss: "supabase" }) }), null, "a legacy anon key");
  assert.deepEqual(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co/", VITE_SUPABASE_ANON_KEY: anon }), { url: "https://abc.supabase.co", anonKey: anon, host: "abc.supabase.co", redirectUrl: null, providers: [] });
  assert.deepEqual(readCloudConfig({ VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: anon, VITE_AUTH_PROVIDERS: " Discord, google ,myspace" }).providers, ["google", "discord"], "only known social providers, e-mail always on");
});

test("the offline package never signs in (file pages have no return address and no browser policy)", () => {
  const settings = { VITE_SUPABASE_URL: "https://abc.supabase.co", VITE_SUPABASE_ANON_KEY: "sb_publishable_abcdefghijklmnopqrstuvwxyz" };
  assert.equal(readCloudConfig({ ...settings, MODE: "offline" }), null);
  assert.notEqual(readCloudConfig({ ...settings, MODE: "production" }), null);
});

test("sign-in tokens after the # are dropped from the address, never kept or used", () => {
  assert.equal(withoutTokenFragment("https://example.test/game/#access_token=abc&refresh_token=def&type=magiclink"), "https://example.test/game/");
  assert.equal(withoutTokenFragment("https://example.test/game/#type=x&refresh_token=def"), "https://example.test/game/");
  assert.equal(withoutTokenFragment("https://example.test/game/#home"), null);
  assert.equal(withoutTokenFragment("https://example.test/game/#save/PFP1.z.abc.123"), null);
});

// ---------- The Supabase client, with a fake network ----------

const CONFIG = { url: "https://abc.supabase.co", anonKey: "sb_publishable_abcdefghijklmnopqrstuvwxyz", host: "abc.supabase.co", redirectUrl: "https://example.test/game/" };
const USER = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";
function client(routes = {}) {
  const storage = new Map();
  const calls = [];
  const warnings = [];
  let now = 1_000_000;
  const deps = {
    warn: (message) => warnings.push(message),
    storage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) },
    crypto: globalThis.crypto,
    navigate: (url) => calls.push({ navigate: url }),
    now: () => now,
    fetch: async (url, init) => {
      calls.push({ url, init });
      const route = Object.keys(routes).find((path) => url.includes(path));
      const answer = route ? routes[route](url, init) : { status: 404, body: {} };
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    },
  };
  return { cloud: createSupabaseCloud(CONFIG, deps), storage, calls, warnings, advance: (ms) => { now += ms; } };
}
const tokenAnswer = { status: 200, body: { access_token: "access", refresh_token: "refresh", expires_in: 3600, user: { id: USER, email: "player@example.test", app_metadata: { provider: "google" } } } };

test("sign-in uses PKCE: only the SHA-256 of a random verifier leaves the device, and the return address is pinned", async () => {
  const { cloud, storage, calls } = client();
  await cloud.signInWith("google", "#save");
  const target = new URL(calls[0].navigate);
  assert.equal(target.origin + target.pathname, "https://abc.supabase.co/auth/v1/authorize");
  assert.equal(target.searchParams.get("provider"), "google");
  assert.equal(target.searchParams.get("redirect_to"), "https://example.test/game/");
  assert.equal(target.searchParams.get("code_challenge_method"), "s256");
  const { verifier } = JSON.parse(storage.get(saveKey("cloud-pkce-v1")));
  assert.ok(verifier.length >= 43, "a long random verifier");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  assert.equal(target.searchParams.get("code_challenge"), Buffer.from(digest).toString("base64url"));
  assert.ok(!calls[0].navigate.includes(verifier));
});

test("a returned code is exchanged only with this device's fresh verifier; the address is cleaned up", async () => {
  const exchanges = [];
  const { cloud, storage, advance } = client({ "/auth/v1/token?grant_type=pkce": (_url, init) => { exchanges.push(JSON.parse(init.body)); return tokenAnswer; } });
  const stray = await cloud.completeSignIn("https://example.test/game/?code=abc#home");
  assert.equal(stray.session, null, "a code this device never asked for is refused");
  assert.equal(exchanges.length, 0);

  await cloud.signInWith("discord", "#save");
  advance(16 * 60_000);
  assert.equal((await cloud.completeSignIn("https://example.test/game/?code=abc")).session, null, "an expired request is refused");

  await cloud.signInWith("discord", "#save");
  const { verifier } = JSON.parse(storage.get(saveKey("cloud-pkce-v1")));
  const done = await cloud.completeSignIn("https://example.test/game/?code=abc");
  assert.deepEqual(exchanges, [{ auth_code: "abc", code_verifier: verifier }]);
  assert.equal(done.next, "https://example.test/game/#save", "the code leaves the address; the page the player started from returns");
  assert.equal(done.session.userId, USER);
  assert.equal(storage.has(saveKey("cloud-pkce-v1")), false, "the verifier is used once");
  const kept = JSON.parse(storage.get(saveKey("cloud-session-v1")));
  // The sign-in photo (https on a known host) and the account's entitlements (app_metadata) ride with it
  // (app/platform/account-identity.ts); nothing else of the user object is kept.
  assert.deepEqual(Object.keys(kept).sort(), ["accessToken", "email", "entitlements", "expiresAt", "photo", "provider", "refreshToken", "userId"]);
  assert.deepEqual([kept.photo, kept.entitlements], [null, []]);
});

test("a failed sign-in shows the site's own words, never text from the address", async () => {
  const { cloud } = client();
  await cloud.signInWith("google", "#save");
  const lure = "Your account is locked. Call 555-0100 or visit evil.example to unlock it";
  const result = await cloud.completeSignIn(`https://example.test/game/?error=access_denied&error_description=${encodeURIComponent(lure)}`);
  assert.equal(result.session, null);
  assert.ok(!result.error.includes("evil.example"));
  assert.equal(result.next, "https://example.test/game/#save", "the error leaves the address");
});

test("signing out revokes the session and removes every token from the device", async () => {
  const { cloud, storage, calls } = client({ "/auth/v1/token": () => tokenAnswer, "/auth/v1/logout": () => ({ status: 204, body: {} }) });
  await cloud.signInWith("google", "#save");
  await cloud.completeSignIn("https://example.test/game/?code=abc");
  await cloud.signOut();
  assert.equal(storage.has(saveKey("cloud-session-v1")), false);
  assert.ok(calls.some((call) => call.url?.endsWith("/auth/v1/logout?scope=local") && call.init.headers.Authorization === "Bearer access"));
});

test("the sign-in tokens are never part of a save file", () => {
  const records = { [saveKey("cloud-session-v1")]: "{\"accessToken\":\"x\"}", [saveKey("cloud-pkce-v1")]: "{}", [saveKey("paper-fu-theme")]: "dark" };
  const storage = { get length() { return Object.keys(records).length; }, key: (index) => Object.keys(records)[index], getItem: (key) => records[key] ?? null };
  assert.deepEqual(Object.keys(exportableRecords(storage)), ["paper-fu-theme"]);
});

test("the client reads and writes only the signed-in player's row and maps the database's refusals", async () => {
  const writes = [];
  let answer = { status: 200, body: [{ save: cloudSaveOf({}, {}), revision: 4, updated_at: "now" }] };
  const { cloud } = client({ "/auth/v1/token": () => tokenAnswer, "/rest/v1/player_saves": (url, init) => { writes.push({ url, method: init.method, body: init.body && JSON.parse(init.body) }); return answer; } });
  await cloud.signInWith("google", "#save");
  await cloud.completeSignIn("https://example.test/game/?code=abc");
  const row = await cloud.backend.load();
  assert.equal(row.revision, 4);
  assert.ok(writes[0].url.includes(`user_id=eq.${USER}`));
  const save = cloudSaveOf({ "paper-fu-theme": "dark" }, {});
  assert.equal((await cloud.backend.store(save, 4)).ok, true);
  assert.equal(writes[1].method, "PATCH");
  assert.ok(writes[1].url.includes("revision=eq.4"));
  assert.deepEqual(writes[1].body, { save, revision: 5 });
  answer = { status: 200, body: [] };
  assert.deepEqual(await cloud.backend.store(save, 4), { ok: false, reason: "conflict" });
  answer = { status: 400, body: { code: "P0001", message: "paper_fu_save_rate_limited" } };
  assert.deepEqual(await cloud.backend.store(save, 4), { ok: false, reason: "rate-limited" });
  answer = { status: 409, body: { message: "duplicate key value" } };
  assert.deepEqual(await cloud.backend.store(save, 0), { ok: false, reason: "conflict" });
  assert.equal(writes.at(-1).method, "POST");
  assert.equal(writes.at(-1).body.user_id, USER);
});

test("a revoked session signs the player out instead of retrying", async () => {
  const { cloud, storage, advance } = client({ "/auth/v1/token?grant_type=pkce": () => tokenAnswer, "/auth/v1/token?grant_type=refresh_token": () => ({ status: 400, body: { error: "invalid_grant" } }) });
  await cloud.signInWith("google", "#save");
  await cloud.completeSignIn("https://example.test/game/?code=abc");
  advance(2 * 3600_000);
  assert.equal(await cloud.session(), null);
  assert.equal(storage.has(saveKey("cloud-session-v1")), false);
});

test("once a visit the account is read fresh: an entitlement set in SQL shows without waiting for the token to refresh", async () => {
  const fresh = { status: 200, body: { id: USER, app_metadata: { provider: "google", paper_fu_entitlements: ["founder"] }, user_metadata: { picture: "https://lh3.googleusercontent.com/a/me", is_founder: true, paper_fu_entitlements: ["root"] } } };
  const { cloud, storage, calls } = client({ "/auth/v1/user": () => fresh });
  storage.set(saveKey("cloud-session-v1"), JSON.stringify({ accessToken: "access", refreshToken: "refresh", expiresAt: 1_000_000 + 3_600_000, userId: USER, email: null, provider: "google" }));
  const session = await cloud.identity();
  assert.deepEqual([session.entitlements, session.photo], [["founder"], "https://lh3.googleusercontent.com/a/me"], "app_metadata only; user_metadata grants nothing");
  assert.equal(calls.at(-1).init.headers.Authorization, "Bearer access");
  assert.deepEqual(JSON.parse(storage.get(saveKey("cloud-session-v1"))).entitlements, ["founder"], "kept for the next load");
  const runtime = readFileSync(new URL("../../app/platform/cloud-runtime.ts", import.meta.url), "utf8");
  assert.match(runtime, /const session = freshRead \? await api\.identity\(\) : await api\.session\(\);/);
  assert.equal(session.verified, true, "a fresh answer is the only one that grants");
});

test("a failed or mismatched account read keeps the session as it was, and says why in a quiet console note", async () => {
  const cases = [
    [{ status: 403, body: { msg: "forbidden" } }, /answer 403/],
    [{ status: 500, body: {} }, /answer 500/],
    [{ status: 200, body: { id: "00000000-0000-0000-0000-00000000beef", app_metadata: { paper_fu_entitlements: ["founder"] } } }, /another account/],
  ];
  for (const [answer, why] of cases) {
    const { cloud, storage, warnings } = client({ "/auth/v1/user": () => answer });
    storage.set(saveKey("cloud-session-v1"), JSON.stringify({ accessToken: "access", refreshToken: "refresh", expiresAt: 1_000_000 + 3_600_000, userId: USER, email: null, provider: "google", entitlements: [] }));
    const session = await cloud.identity();
    assert.deepEqual(session.entitlements, [], `answer ${answer.status}`);
    assert.equal(session.verified, false, "the kept record grants nothing");
    assert.equal(warnings.length, 1, `answer ${answer.status}: one note, not silence`);
    assert.match(warnings[0], why);
    assert.doesNotMatch(warnings[0], /beef|access|refresh|@/, "no id, token or e-mail in the note");
  }
  const { cloud, storage, warnings } = client({ "/auth/v1/user": () => ({ status: 200, body: { id: USER, app_metadata: { paper_fu_entitlements: ["founder"] } } }) });
  storage.set(saveKey("cloud-session-v1"), JSON.stringify({ accessToken: "access", refreshToken: "refresh", expiresAt: 1_000_000 + 3_600_000, userId: USER, email: null, provider: "google" }));
  await cloud.identity();
  assert.deepEqual(warnings, [], "a good read says nothing");
});

// ---------- Bug hunt 7: what a sync says when the account, not the network, is the problem ----------

const keptSession = (storage) => storage.set(saveKey("cloud-session-v1"), JSON.stringify({ accessToken: "access", refreshToken: "refresh", expiresAt: 1_000_000 + 3_600_000, userId: USER, email: null, provider: "google" }));

test("a rejected token or a session gone during sync reads as signed out, never as 'No connection'", async () => {
  const { cloud, storage } = client({ "/rest/v1/player_saves": () => ({ status: 401, body: { message: "JWT expired" } }) });
  keptSession(storage);
  const phone = device({ "paper-fu-theme": "dark" });
  assert.equal((await syncOnce(cloud.backend, phone)).status, "signed-out", "a 401 on the download");
  storage.delete(saveKey("cloud-session-v1"));
  assert.equal((await syncOnce(cloud.backend, phone)).status, "signed-out", "no session left to sync with");
  const noNetwork = client({});
  keptSession(noNetwork.storage);
  const unreachable = { load: async () => { throw new TypeError("Failed to fetch"); }, store: async () => assert.fail("no upload") };
  assert.equal((await syncOnce(unreachable, phone)).status, "offline", "a plain network failure is still offline");
});

test("a cloud row this build cannot read is overwritten at its revision, not inserted again and again", async () => {
  const methods = [];
  const unreadable = { format: "paper-fu-profile", version: 1, keys: {} }; // no savedAt: the database allows it
  const { cloud, storage } = client({ "/rest/v1/player_saves": (url, init) => {
    methods.push(init.method);
    if (init.method === "GET") return { status: 200, body: [{ save: unreadable, revision: 7, updated_at: "then" }] };
    if (init.method === "POST") return { status: 409, body: { code: "23505", message: "duplicate key value violates unique constraint" } };
    assert.match(url, /revision=eq\.7/);
    return { status: 200, body: [{ save: JSON.parse(init.body).save, revision: 8, updated_at: "now" }] };
  } });
  keptSession(storage);
  const result = await syncOnce(cloud.backend, device({ "paper-fu-theme": "dark" }));
  assert.equal(result.status, "synced");
  assert.equal(result.revision, 8);
  assert.deepEqual(methods, ["GET", "PATCH"]);
});

test("a cloud row from a newer save format is never overwritten: this build stops and asks for a reload", async () => {
  for (const newer of [{ format: "paper-fu-profile", version: 2, savedAt: "later", keys: {}, stamps: {}, extra: true }, { format: "paper-fu-profile", version: 3 }]) {
    const methods = [];
    const { cloud, storage } = client({ "/rest/v1/player_saves": (url, init) => {
      methods.push(init.method);
      if (init.method === "GET") return { status: 200, body: [{ save: newer, revision: 7, updated_at: "then" }] };
      return { status: 200, body: [{ save: JSON.parse(init.body).save, revision: 8, updated_at: "now" }] };
    } });
    keptSession(storage);
    const result = await syncOnce(cloud.backend, device({ "paper-fu-theme": "dark" }));
    assert.equal(result.status, "outdated", `version ${newer.version}`);
    assert.deepEqual(methods, ["GET"], "nothing is written over it");
  }
});

test("an insert refused because the account is gone reads as signed out; only a duplicate row is a conflict", () => {
  const deleted = JSON.stringify({ code: "23503", message: "insert or update on table \"player_saves\" violates foreign key constraint \"player_saves_user_id_fkey\"" });
  assert.deepEqual(failureOf(409, deleted), { ok: false, reason: "signed-out" });
  assert.deepEqual(failureOf(409, JSON.stringify({ code: "23505", message: "duplicate key value violates unique constraint" })), { ok: false, reason: "conflict" });
});

test("a kept session record edited to claim an entitlement grants nothing when the account cannot be read fresh", async () => {
  const { cloud, storage } = client({ "/auth/v1/user": () => ({ status: 500, body: {} }) });
  storage.set(saveKey("cloud-session-v1"), JSON.stringify({ accessToken: "access", refreshToken: "refresh", expiresAt: 1_000_000 + 3_600_000, userId: USER, email: null, provider: "google", entitlements: ["founder"] }));
  const session = await cloud.identity();
  assert.deepEqual([session.entitlements, session.verified], [[], false]);
});

// ---- A record merged by its entries' own ids (save-manifest.ts KeyedMerge; the Workshop, SP-3) ----------------------
const KEYED = "paper-fu-forge-workshop-v1";
const keyedSave = (record, at) => ({ format: "paper-fu-profile", version: 1, savedAt: at, keys: { [KEYED]: JSON.stringify(record) }, stamps: { [KEYED]: at } });
const keyedMerge = (local, remote) => JSON.parse(mergeSaves(local, remote).keys[KEYED]);
const EARLY = "2026-12-11T10:00:00.000Z";
const LATE = "2026-12-11T11:00:00.000Z";

test("a keyed record keeps each copy's entries once, by their own id, and the newer copy's other fields", () => {
  const phone = { v: 2, upgradesOn: false, grants: [{ source: "story:a", count: 2, at: EARLY }], spends: [{ kind: "track", target: "F1", option: "L1", at: EARLY }], refinements: [], specialties: { F1: "speed" } };
  const laptop = { v: 2, upgradesOn: true, grants: [{ source: "story:a", count: 2, at: LATE }, { source: "story:b", count: 1, at: LATE }], spends: [{ kind: "track", target: "F1", option: "L1", at: LATE }, { kind: "refinement", target: "C1", option: "ap", at: LATE }], refinements: [{ catalogId: "C1", option: "ap", at: LATE }], specialties: { F2: "guard" } };
  for (const merged of [keyedMerge(keyedSave(phone, EARLY), keyedSave(laptop, LATE)), keyedMerge(keyedSave(laptop, LATE), keyedSave(phone, EARLY))]) {
    assert.deepEqual(merged.grants.map((grant) => grant.source), ["story:a", "story:b"], "a grant filed on both copies counts once");
    assert.deepEqual(merged.spends.map((spend) => `${spend.kind}:${spend.target}:${spend.option}`), ["track:F1:L1", "refinement:C1:ap"], "the same spend on both copies is charged once; each copy's own spend stands");
    assert.equal(merged.spends[0].at, LATE, "an entry on both copies is the newer copy's");
    assert.deepEqual(merged.refinements.map((entry) => entry.catalogId), ["C1"]);
    assert.deepEqual(merged.specialties, { F1: "speed", F2: "guard" }, "a map takes both copies' keys");
    assert.equal(merged.upgradesOn, true, "a plain field is the newer copy's");
  }
});

test("a keyed record merged again adds nothing, and a copy that is not an object leaves the newer copy whole", () => {
  const phone = keyedSave({ grants: [{ source: "story:a", count: 1, at: EARLY }], spends: [] }, EARLY);
  const laptop = keyedSave({ grants: [{ source: "story:b", count: 1, at: LATE }], spends: [] }, LATE);
  const once = mergeSaves(phone, laptop);
  assert.deepEqual(mergeSaves(once, laptop).keys[KEYED], once.keys[KEYED]);
  assert.deepEqual(mergeSaves(once, phone).keys[KEYED], once.keys[KEYED]);
  const broken = keyedSave([1, 2], EARLY);
  assert.equal(mergeSaves(broken, laptop).keys[KEYED], laptop.keys[KEYED]);
});

test("a keyed record's tombstones remove what either copy took back, and nothing bought again later", () => {
  const spend = { kind: "track", target: "F1", option: "L1", at: EARLY };
  const holder = keyedSave({ spends: [spend], returned: [] }, EARLY);
  const returner = keyedSave({ spends: [], returned: [spend] }, LATE);
  for (const merged of [keyedMerge(holder, returner), keyedMerge(returner, holder)]) {
    assert.deepEqual(merged.spends, [], "the returned spend stays returned");
    assert.deepEqual(merged.returned, [spend], "the tombstone travels on");
  }
  const again = { ...spend, at: LATE };
  const rebought = keyedSave({ spends: [again], returned: [spend] }, LATE);
  const older = keyedSave({ spends: [spend], returned: [] }, "2026-12-11T12:00:00.000Z");
  for (const merged of [keyedMerge(rebought, older), keyedMerge(older, rebought)]) assert.deepEqual(merged.spends, [again], "a spend made after the return stands");
});
