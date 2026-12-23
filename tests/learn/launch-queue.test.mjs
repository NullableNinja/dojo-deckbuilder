// The launch queue hands a match from any page to #play through session storage. A request this build cannot read (a
// damaged or hand-edited record, an older build's shape) is dropped and cleared on the way in, so #play opens as
// usual and "Reload this page" works instead of failing on the same request again.
import assert from "node:assert/strict";
import test from "node:test";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
globalThis.window = { localStorage: memory, sessionStorage: memory, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => memory);
const { ENGINE_DUEL_STORAGE_KEY, peekLaunch, queueLaunch, takeLaunch } = await import("../../app/play/launch-queue.ts");
const { openActivityBout } = await import("../../app/today/event-handoff.ts");

const KEY = "paper-fu:paper-fu-launch-v1";
const good = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-002", seed: 7, table: {}, difficulty: "certified", event: { kind: "daily", day: 3 } };

test("a well-formed request is handed over once", () => {
  queueLaunch(good);
  assert.deepEqual(peekLaunch(), good);
  assert.deepEqual(takeLaunch(), good);
  assert.equal(peekLaunch(), null);
});

test("a finished ordinary bout can reopen its result without a special event", () => {
  const { event, ...request } = good;
  const restore = { format: 1, setup: { fighters: [request.fighterId, request.opponentId] }, decisions: [] };
  queueLaunch({ ...request, restore });
  assert.deepEqual(takeLaunch(), { ...request, restore });
  data.set(KEY, JSON.stringify(request));
  assert.equal(peekLaunch(), null, "an ordinary fresh launch still requires context or a match to restore");
});

test("an unreadable request is dropped and cleared, so #play and a reload start clean", () => {
  for (const raw of ["[1]", "42", "\"x\"", "{\"fighterId\":\"nope\",\"mode\":\"nope\"}", JSON.stringify({ ...good, seed: "7" }), JSON.stringify({ ...good, event: null }), "{not json"]) {
    data.set(KEY, raw);
    assert.equal(peekLaunch(), null, raw);
    assert.equal(data.has(KEY), false, `${raw} is cleared`);
  }
});

test("a well-shaped request naming a fighter or difficulty this build does not know is dropped and cleared too", () => {
  for (const request of [{ ...good, fighterId: "DDB-CHR-GONE-999" }, { ...good, opponentId: "nope" }, { ...good, difficulty: "nightmare" }, { ...good, team: [good.fighterId, "nope"] }]) {
    data.set(KEY, JSON.stringify(request));
    assert.equal(peekLaunch(), null, JSON.stringify(request));
    assert.equal(data.has(KEY), false);
  }
});

test("a fighter carried in the request itself (The Fundamentals' examiners) is known", () => {
  const examiner = { ...good, opponentId: "EXAMINER-1", characterCards: [{ catalogId: "EXAMINER-1", cardType: "Character" }] };
  queueLaunch(examiner);
  assert.deepEqual(takeLaunch(), examiner);
});

test("a campaign saves its handoff only after approval, and the exact bout resumes without a new launch", (t) => {
  const request = { ...good, event: { kind: "saga", id: "chapter:run:1" } };
  const saved = { format: 1, setup: { event: { kind: "field-test", id: "run:1" } }, decisions: ["kept"] };
  const parked = JSON.stringify(saved);
  data.set(ENGINE_DUEL_STORAGE_KEY, parked);
  t.after(() => data.delete(ENGINE_DUEL_STORAGE_KEY));
  window.location = { hash: "#campaigns/story/board" };
  window.history = { pushState: (_state, _title, hash) => { window.location.hash = hash; } };
  const calls = [];
  let approved = false;
  window.confirm = () => { calls.push("confirm"); return approved; };
  const beforeOpen = () => { assert.equal(peekLaunch(), null); calls.push("save campaign"); };

  assert.equal(openActivityBout(request, { beforeOpen }), false);
  assert.deepEqual(calls, ["confirm"]);
  assert.equal(peekLaunch(), null);
  assert.equal(window.location.hash, "#campaigns/story/board");
  assert.equal(data.get(ENGINE_DUEL_STORAGE_KEY), parked);

  approved = true;
  assert.equal(openActivityBout(request, { beforeOpen }), true);
  assert.deepEqual(calls, ["confirm", "confirm", "save campaign"]);
  assert.deepEqual(takeLaunch(), request);

  data.set(ENGINE_DUEL_STORAGE_KEY, JSON.stringify({ ...saved, setup: { event: request.event } }));
  calls.length = 0;
  assert.equal(openActivityBout(request, { beforeOpen }), true);
  assert.deepEqual(calls, ["save campaign"]);
  assert.equal(peekLaunch(), null);
  assert.equal(openActivityBout(request, { resumeSaved: false }), true);
  assert.deepEqual(takeLaunch(), request);
});

// The deal-order flake in Mat-2's screenshots (PR #610, Dec 23): #play's first render was set aside and run again
// before it showed, each run read the queued request afresh, and a launch the mat deals its own seed for (one refused
// here, so its chosen seed is dropped) was dealt twice, so a seeded run showed one of two hands.
test("the same queued request reads back as the same object, so a render run again deals the same bout", async () => {
  const { newMatSession } = await import("../../app/mat/mat-session.ts");
  const defaults = { rulesVersion: "test", table: {}, difficulty: "certified", player: "" };
  const refused = { ...good, event: { kind: "no-such-kind" } };
  data.set(KEY, JSON.stringify(refused)); // queued by the page before, as a reload or another page leaves it
  const real = Math.random;
  let draws = 0;
  Math.random = () => { draws += 1; return (draws * 0.137) % 1; };
  try {
    const first = peekLaunch(), again = peekLaunch();
    assert.equal(again, first, "both runs of the render get the same request");
    assert.equal(newMatSession(again, defaults).setup.seed, newMatSession(first, defaults).setup.seed);
    assert.equal(draws, 1, "the seed is drawn once");
    takeLaunch();
    queueLaunch({ ...refused });
    assert.notEqual(peekLaunch(), first, "a request queued again is a new match");
  } finally { Math.random = real; takeLaunch(); }
});
