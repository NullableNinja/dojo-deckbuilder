// The "veteran" profile the phone budget (scripts/measure/phone-budget.mjs) measures beside a brand-new one: the records a
// long-time player's browser holds, built through the real career economy (app/career/career.ts), never typed in by hand.
// Clearance Level 14, a few dozen packs opened across the open series, three Booster Tickets
// waiting, Orientation Day done. Every number is read from content/packs.json through the economy, so a retune
// moves the veteran with it.
import { CAREER_KEY, createCareerStore, economy } from "../../app/career/career.ts";

const LEVEL = 14;
const PACKS_TO_OPEN = 32;
const TICKETS_LEFT = 3;

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** The localStorage records (name → text) of a veteran player. */
export function veteranRecords() {
  const storage = memoryStorage();
  const store = createCareerStore({ storage: () => storage, now: () => new Date("2026-12-10T12:00:00Z"), random: () => 0.42 });
  const start = store.get().state;
  const meritTotal = economy.levels.find((entry) => entry.level === LEVEL)?.meritTotal ?? 0;
  let state = economy.settle({ ...start, merit: meritTotal }).state;
  const ticket = "booster-ticket";
  for (let opened = 0; opened < PACKS_TO_OPEN; opened += 1) {
    const open = economy.seriesStatus(state).filter((series) => series.unlocked && series.edition === "second-printing");
    if (!open.length) break;
    const series = open[opened % open.length];
    const next = economy.openBooster({ ...state, wallet: { ...state.wallet, [ticket]: 1 } }, series.id);
    if (next.error) continue;
    state = next.state;
  }
  state = { ...state, wallet: { ...state.wallet, [ticket]: TICKETS_LEFT } };
  store.importState(state);
  const records = Object.fromEntries(storage.map);
  records["paper-fu:paper-fu-orientation-v1"] = JSON.stringify({ completed: true, won: true });
  if (!records[CAREER_KEY]) throw new Error("the veteran career was not written");
  return records;
}
