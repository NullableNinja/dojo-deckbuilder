// Crash reports (app/platform/crash-payload.ts, app/platform/crash-reporter.ts, docs/decisions/crash/crash-reports.md):
// at most five reports a session, each distinct crash once; the stack is trimmed to 2 KB; no e-mail, account id,
// token, save link or exact screen size ever leaves; and the reporter never throws. The SQL is checked as text here;
// the lead runs it against the live project.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { browserFamilyOf, crashPayloadOf, MESSAGE_MAX_CHARS, routeOf, scrubbed, STACK_MAX_BYTES, trimmedToBytes, viewportBucketOf } from "../../app/platform/crash-payload.ts";
import { createCrashReporter, fingerprintOf, MAX_REPORTS_PER_SESSION, sendToCloud } from "../../app/platform/crash-reporter.ts";
import { softFailureCounts } from "../../app/platform/soft-failure.ts";
import { memoryStorage } from "../fixtures/veteran-device.mjs";

const PHONE_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.39 Mobile Safari/537.36";
const INSTALL = "0f0f0f0f-1111-4222-8333-444455556666";
const context = (extra = {}) => ({ hash: "#ladder", build: "6d5aeeb8abcd", userAgent: PHONE_CHROME, width: 412, height: 915, theme: "dark", ...extra });

function reporter(overrides = {}) {
  const sent = [];
  const report = createCrashReporter({
    send: async (payload) => { sent.push(payload); },
    visit: memoryStorage(), local: memoryStorage(), context: () => context(), randomId: () => INSTALL, mayLeaveDevice: () => true,
    ...overrides,
  });
  return { report, sent };
}
const errorAt = (message, line = 1) => { const error = new TypeError(message); error.stack = `TypeError: ${message}\n    at play (https://nullableninja.github.io/dojo-deckbuilder/assets/index-ab12.js:${line}:99)`; return error; };

test("at most five reports leave one session, however many crashes", () => {
  const { report, sent } = reporter();
  for (let index = 0; index < 12; index += 1) report("error", errorAt(`crash ${index}`, index));
  assert.equal(sent.length, MAX_REPORTS_PER_SESSION);
  assert.equal(MAX_REPORTS_PER_SESSION, 5);
});

test("signed out, nothing is sent, counted or kept on the device (Nothing leaves this device until you sign in)", () => {
  const visit = memoryStorage();
  const local = memoryStorage();
  let signedIn = false;
  const { report, sent } = reporter({ visit, local, mayLeaveDevice: () => signedIn });
  for (let index = 0; index < 3; index += 1) assert.equal(report("error", errorAt(`signed out ${index}`)), false);
  assert.equal(sent.length, 0);
  assert.equal(visit.map.size + local.map.size, 0, "no install id, no count");
  signedIn = true;
  assert.equal(report("error", errorAt("signed in")), true);
  assert.equal(sent.length, 1);
  const broken = reporter({ mayLeaveDevice: () => { throw new Error("storage gone"); } });
  assert.doesNotThrow(() => assert.equal(broken.report("error", errorAt("x")), false));
  assert.equal(broken.sent.length, 0);
});

test("the same message and stack is sent once, from any source; a different stack is a different crash", () => {
  const { report, sent } = reporter();
  assert.equal(report("error", errorAt("boom")), true);
  assert.equal(report("rejection", errorAt("boom")), false);
  assert.equal(report("render", errorAt("boom")), false);
  assert.equal(report("error", errorAt("boom", 7)), true);
  assert.equal(sent.length, 2);
  assert.notEqual(fingerprintOf(sent[0]), fingerprintOf(sent[1]));
});

test("the session limit survives a reload of the tab (a crash loop stops at five)", () => {
  const visit = memoryStorage();
  for (let reload = 0; reload < 4; reload += 1) {
    const { report } = reporter({ visit });
    for (let index = 0; index < 3; index += 1) report("error", errorAt(`loop ${reload}-${index}`));
  }
  const { report, sent } = reporter({ visit });
  assert.equal(report("error", errorAt("after the loop")), false);
  assert.equal(sent.length, 0);
});

test("blocked storage still caps the page at five reports", () => {
  const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  const { report, sent } = reporter({ visit: blocked, local: blocked });
  for (let index = 0; index < 9; index += 1) report("error", errorAt(`blocked ${index}`));
  assert.equal(sent.length, 5);
  assert.equal(sent[0].install_id, INSTALL);
});

test("the reporter never throws: a failing send, context or id is named and the game carries on", async () => {
  const before = softFailureCounts().get("crash-report-send") ?? 0;
  const { report } = reporter({ send: () => Promise.reject(new Error("offline")) });
  assert.doesNotThrow(() => report("error", errorAt("send fails")));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(softFailureCounts().get("crash-report-send"), before + 1);
  const broken = reporter({ context: () => { throw new Error("no window"); } });
  assert.doesNotThrow(() => assert.equal(broken.report("error", errorAt("context fails")), false));
  const noId = reporter({ randomId: () => { throw new Error("no crypto"); } });
  assert.doesNotThrow(() => noId.report("error", errorAt("id fails")));
  for (const odd of [undefined, null, 42, { toString() { throw new Error("nope"); } }, Object.create(null)]) {
    assert.doesNotThrow(() => reporter().report("rejection", odd));
  }
});

test("the stack is trimmed to 2 KB of UTF-8 and the message to 500 characters, never mid-character", () => {
  const error = new Error("é".repeat(900));
  error.stack = `Error\n${"    at deep (app.js:1:1) ✦\n".repeat(400)}`;
  const payload = crashPayloadOf("error", error, { ...context(), installId: INSTALL });
  assert.ok(new TextEncoder().encode(payload.stack).length <= STACK_MAX_BYTES);
  assert.ok(new TextEncoder().encode(payload.stack).length > STACK_MAX_BYTES - 4);
  assert.equal(Array.from(payload.message).length, MESSAGE_MAX_CHARS);
  assert.equal(trimmedToBytes("a✦b", 3), "a");
  assert.equal(trimmedToBytes("short", 2048), "short");
});

test("no PII: e-mails, account ids, tokens, save links, queries and exact sizes never leave", () => {
  const email = "player.one+paper@example.com";
  const userId = "9b2d4c1e-7f3a-4b5c-8d6e-0a1b2c3d4e5f";
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJlLXZhbHVl";
  const error = new Error(`Save for ${email} (${userId}) failed with ${jwt} at https://example-project.supabase.co/rest/v1/player_saves?user_id=eq.${userId}`);
  error.stack = `Error: x\n    at load (https://nullableninja.github.io/dojo-deckbuilder/#save/QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo:1:2)\n    at sync (https://nullableninja.github.io/dojo-deckbuilder/assets/cloud-9f.js?token=sekret:40:7)\n    phone 5551234567`;
  const payload = crashPayloadOf("error", error, { ...context({ hash: `#save/QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo?friend=${email}`, width: 1013, height: 777 }), installId: INSTALL });
  const sentText = JSON.stringify(payload);
  for (const secret of [email, userId, jwt, "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo", "sekret", "player_saves?user_id", "nullableninja", "5551234567", "1013", "777", "Pixel", "131.0"]) {
    assert.ok(!sentText.includes(secret), `"${secret}" leaked: ${sentText}`);
  }
  assert.equal(payload.route, "#save");
  assert.equal(payload.viewport, "w1280-landscape");
  assert.equal(payload.browser, "chrome-android");
  assert.match(payload.stack, /cloud-9f\.js:40:7/, "the file, line and column stay: they are what makes a stack useful");
  assert.deepEqual(Object.keys(payload).sort(), ["browser", "build", "install_id", "message", "route", "source", "stack", "theme", "viewport"]);
});

test("each field is bucketed to the shapes the database accepts", () => {
  assert.equal(routeOf(""), "#home");
  assert.equal(routeOf("#Card/ABC-001"), "#card");
  assert.equal(viewportBucketOf(360, 800), "w360-portrait");
  assert.equal(viewportBucketOf(844, 390), "w900-landscape");
  assert.equal(viewportBucketOf(1440, 900), "wide-landscape");
  assert.equal(browserFamilyOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"), "safari-ios");
  assert.equal(browserFamilyOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"), "edge-windows");
  const odd = crashPayloadOf("render", "plain string", { ...context({ theme: "sepia", build: "bad build!" }), installId: "not-a-uuid" });
  assert.equal(odd.theme, "unknown");
  assert.equal(odd.build, "unbuilt");
  assert.match(odd.install_id, /^[0-9a-f-]{36}$/);
  assert.equal(scrubbed("at x (file:///C:/Users/someone/game/index.html:3:4)"), "at x (index.html:3:4)");
});

test("cross-origin 'Script error.' and empty errors are not sent", () => {
  const { report, sent } = reporter();
  assert.equal(report("error", "Script error."), false);
  assert.equal(report("error", "   "), false);
  assert.equal(sent.length, 0);
});

test("the report goes to the Data API with the public key only, return=minimal, no cookies", async () => {
  const calls = [];
  const config = { url: "https://example-project.supabase.co", anonKey: "sb_publishable_example_key_0123456789", host: "example-project.supabase.co", redirectUrl: null, providers: [] };
  const send = sendToCloud(config, async (url, init) => { calls.push({ url, init }); return { ok: true, status: 201 }; });
  await send({ message: "x" });
  assert.equal(calls[0].url, "https://example-project.supabase.co/rest/v1/client_errors");
  assert.equal(calls[0].init.headers.Prefer, "return=minimal");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${config.anonKey}`);
  assert.equal(calls[0].init.credentials, "omit");
  await assert.rejects(sendToCloud(config, async () => ({ ok: false, status: 429 }))({}), /429/);
});

const sql = readFileSync(new URL("../../supabase/migrations/20261222010000_client_errors.sql", import.meta.url), "utf8");
test("the migration: RLS on and forced, INSERT of whitelisted columns only, no client read or change, size checks", () => {
  assert.match(sql, /alter table public\.client_errors enable row level security/);
  assert.match(sql, /alter table public\.client_errors force row level security/);
  assert.match(sql, /revoke all on table public\.client_errors from public, anon, authenticated/);
  const grants = [...sql.matchAll(/^grant ([^;]+);/gm)].map((match) => match[1].replace(/\s+/g, " "));
  assert.deepEqual(grants, ["insert (source, message, stack, route, build, browser, viewport, theme, install_id) on table public.client_errors to anon, authenticated"]);
  assert.doesNotMatch(sql, /grant (select|update|delete|all)/i);
  assert.doesNotMatch(sql, /service_role/);
  const clientPolicies = [...sql.matchAll(/create policy "[^"]+" on public\.client_errors\s+for (\w+) to ([^\n]+)/g)].map((match) => `${match[1]} ${match[2].trim()}`);
  assert.deepEqual(clientPolicies, ["insert anon, authenticated", "select current_user using (true);"]);
  assert.match(sql, /octet_length\(stack\) <= 2048/);
  assert.match(sql, /char_length\(message\) between 1 and 500/);
  assert.match(sql, /new\.created_at := now\(\)/, "the server stamps the time");
  assert.match(sql, /security definer set search_path = ''/);
  assert.match(sql, /revoke all on function public\.check_client_error\(\) from public, anon, authenticated/);
});

test("the shell listener ignores resource-load errors and never throws, even with no browser around it", async () => {
  const { crashReportsLeaveDevice, installCrashCapture } = await import("../../app/platform/crash-capture.ts");
  assert.equal(crashReportsLeaveDevice(), false, "not a sending build here, and nobody is signed in");
  const listeners = {};
  installCrashCapture({ addEventListener: (type, listener) => { listeners[type] = listener; } });
  assert.deepEqual(Object.keys(listeners).sort(), ["error", "unhandledrejection"]);
  const loadsBefore = softFailureCounts().get("crash-report-load") ?? 0;
  assert.doesNotThrow(() => listeners.error({ type: "error", target: { tagName: "IMG" } }));
  assert.doesNotThrow(() => listeners.unhandledrejection({ reason: new Error("no window in Node") }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(softFailureCounts().get("crash-report-load") ?? 0, loadsBefore, "nothing is loaded or sent");
});

const retention = readFileSync(new URL("../../supabase/migrations/20261222020000_client_errors_retention.sql", import.meta.url), "utf8");
test("retention: a separate migration schedules a daily delete of reports older than 30 days, and nothing else", () => {
  assert.match(retention, /cron\.schedule\(\s*'paper-fu-client-errors-retention'/);
  assert.match(retention, /delete from public\.client_errors where created_at < now\(\) - interval '30 days'/);
  assert.doesNotMatch(retention, /^\s*(grant|revoke|alter|create)\b/im, "no statement but the schedule");
  assert.doesNotMatch(retention, /service_role/);
});
