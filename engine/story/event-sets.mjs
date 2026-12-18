// Event sets (owner, Dec 11: "configurable and easily swappable ... seasonal as well"): a package can ship extra event
// pools as data in events/sets/<id>.json, each with an on/off switch and an optional date window (a season), its share
// of the draws, and whether it adds to the general pool or replaces it while it runs. A set may carry its own perks.
// Which sets are on is decided once, when a chapter run starts (the date is the app's, never the engine's), and kept on
// the run, so a replay deals the same events. No set, event or season is named in code. Pure.

const SET_MODES = /* @__PURE__ */ Object.freeze(["add", "replace-global"]);
const DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** "MM-DD" as a number that orders days within a year (Jan 1 = 101 ... Dec 31 = 1231). */
const dayOf = (text) => Number(String(text).replace("-", ""));

/** Whether a set's window holds on a date ("YYYY-MM-DD"); a window may run across New Year (from 12-15 to 01-06). */
export function inWindow(window, date) {
  if (!window) return true;
  const today = dayOf(String(date).slice(5, 10));
  const from = dayOf(window.from), to = dayOf(window.to);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}

/** The ids of the sets on at a date: switched on (`enabled`, default true) and inside their window. `switches` overrides. */
export function activeEventSets(pkg, { date, switches = {} } = {}) {
  return [...(pkg.eventSets?.values() ?? [])]
    .filter((set) => (switches[set.id] ?? set.enabled ?? true) && inWindow(set.window, date ?? "2000-01-01"))
    .map((set) => set.id);
}

/** The pool name a set's events are dealt from. */
const setPool = (id) => `set:${id}`;

/** The run's pools with its active sets layered on: each set at its weight; a replace-global set mutes the general pool. */
export function layerSets(pkg, pools, active = []) {
  const sets = active.map((id) => pkg.eventSets?.get(id)).filter(Boolean);
  if (!sets.length) return pools;
  const mutes = sets.some((set) => set.mode === "replace-global");
  return [...pools.map((entry) => (mutes && entry.pool === "global" ? { ...entry, weight: 0 } : entry)), ...sets.map((set) => ({ pool: setPool(set.id), weight: set.weight ?? 0.3 }))];
}

/** Whether a perk can be offered in this run: a perk that belongs to a set only while that set is on. */
export const perkInSeason = (perk, active = []) => !perk.set || active.includes(perk.set);

/** A set file's problems, as [path, message] pairs (the package validator prints them). */
export function setProblems(set) {
  const problems = [];
  if (!set.id) problems.push(["id", "an event set needs an id."]);
  if (set.window && (!DAY.test(set.window.from ?? "") || !DAY.test(set.window.to ?? ""))) problems.push(["window", "a window is { \"from\": \"MM-DD\", \"to\": \"MM-DD\" } (it may run across New Year)."]);
  if (set.mode !== undefined && !SET_MODES.includes(set.mode)) problems.push(["mode", `mode is ${SET_MODES.join(" or ")}.`]);
  if (set.weight !== undefined && !(set.weight > 0 && set.weight <= 1)) problems.push(["weight", "weight is the set's share of the draws, more than 0 and at most 1."]);
  if (set.enabled !== undefined && typeof set.enabled !== "boolean") problems.push(["enabled", "enabled is true or false."]);
  if (!(set.events ?? []).length) problems.push(["events", "an event set needs events."]);
  return problems;
}
