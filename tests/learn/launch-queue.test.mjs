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
const { peekLaunch, queueLaunch, takeLaunch } = await import("../../app/play/launch-queue.ts");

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
