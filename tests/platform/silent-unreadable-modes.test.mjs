// The silent-unreadable sweep, part c (Story, Kata, save files): a save file whose career can't be read is refused
// whole, and a store about to restart text that parses but no longer plays (a Story chapter log) keeps it aside first.
import assert from "node:assert/strict";
import test from "node:test";
import { loadBundle } from "../../app/platform/profile-bundle.ts";
import { keepStoredAside, keptThisVisit, resetKeptNotices, stashKeyFor } from "../../app/platform/unreadable-saves.ts";

function area(entries = {}) {
  const data = new Map(Object.entries(entries));
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}

test("a save file whose career can't be read is refused whole, with nothing written (17)", async () => {
  const local = { "paper-fu:paper-fu-kata-v1": "mine", "paper-fu:paper-fu-career-v1": "this device's career", "paper-fu:paper-fu-career-v1-backup": "its backup" };
  const target = area(local);
  const bundle = { format: "paper-fu-profile", version: 1, savedAt: "2026-12-18T00:00:00Z", keys: { "paper-fu-career-v1": "{\"checksum\": 1, \"data\": {}}", "paper-fu-kata-v1": "theirs" } };
  await assert.rejects(loadBundle(bundle, target), { message: "The career in that save can't be read on this version, so nothing was loaded. Your progress here is unchanged." }, "the player is told why, in plain words");
  assert.deepEqual(Object.fromEntries(target.data), local, "every local record is untouched: nothing loaded, nothing kept aside");
});

test("a Story log that parses but no longer plays is kept aside before it restarts, and told once (14)", () => {
  resetKeptNotices();
  const store = area({ "paper-fu:paper-fu-story-mode-v2": "{\"version\": 2, \"run\": {\"actions\": [\"gone\"]}}" });
  keepStoredAside("paper-fu:paper-fu-story-mode-v2", "Story Mode run", store);
  keepStoredAside("paper-fu:paper-fu-story-mode-v2", "Story Mode run", store);
  assert.equal(store.getItem(stashKeyFor("paper-fu:paper-fu-story-mode-v2")), "{\"version\": 2, \"run\": {\"actions\": [\"gone\"]}}");
  assert.deepEqual(keptThisVisit().map((entry) => entry.label), ["Story Mode run"]);
  keepStoredAside("paper-fu:nothing-here", "Story Mode run", store);
  assert.equal(keptThisVisit().length, 1, "nothing stored, nothing kept");
});
