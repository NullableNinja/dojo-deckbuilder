// A browser world for the unreadable-save tests: an in-memory device store and tab store behind `window`, wired into
// the save adapter before any record module loads. Import it first; `reset()` clears both stores and this visit's
// kept-aside notices.
import "./tsx-hooks.mjs";

function area() {
  const data = new Map();
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
export const memory = area();
export const visit = area();
globalThis.window ??= { localStorage: memory, sessionStorage: visit, location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => visit);
const { resetKeptNotices } = await import("../../app/platform/unreadable-saves.ts");

export function reset() { memory.data.clear(); visit.data.clear(); resetKeptNotices(); }

/** A store whose `setItem` throws for keys `refuses(key, value)` names (a full or blocked browser store). */
export function refusingStore(refuses) {
  const store = area();
  const setItem = store.setItem;
  store.setItem = (key, value) => { if (refuses(key, String(value))) throw new Error("QuotaExceededError"); setItem(key, value); };
  return store;
}
