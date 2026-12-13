// launch(request) (app/play/launch.ts): the one way a page starts a special match. It queues the exact request for the
// #play mat, then goes to #play, in that order, so the mat finds the request when it arrives.
import assert from "node:assert/strict";
import test from "node:test";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
const steps = [];
const history = { state: null, pushState: (_state, _title, hash) => { steps.push(`go ${hash}`); location.hash = hash; }, replaceState: (_state, _title, hash) => { location.hash = hash; } };
const location = { hash: "#home", pathname: "/", search: "" };
globalThis.window = { localStorage: memory, sessionStorage: memory, location, history, addEventListener() {}, removeEventListener() {}, dispatchEvent: (event) => { steps.push(`queued (${event.type})`); return true; } };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => memory);
const { launch, MAT_ROUTE } = await import("../../app/play/launch.ts");
const { takeLaunch } = await import("../../app/play/launch-queue.ts");
const { serializeRoute } = await import("../../app/shell/routing.ts");

const request = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-002", seed: 7, table: {}, difficulty: "certified", event: { kind: "orientation", id: "k-1" }, auto: { offer: false } };

test("launch queues the exact request, then opens the #play mat", () => {
  launch(request);
  assert.deepEqual(steps, ["queued (paper-fu-launch)", `go ${serializeRoute(MAT_ROUTE)}`]);
  assert.deepEqual(takeLaunch(), request);
});
