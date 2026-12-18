// What does Lost & Found pay? (app/collection/lost-and-found-pack.ts; docs/cleanup/plan.md 2.7, idea 6)
//
// A seeded simulation over the real economy (engine/economy/collection.mjs reading content/packs.json): each simulated
// install opens `ticketsPerDay` boosters a day with the real pack opener, and on the "with" run also takes its daily
// Lost & Found pick (a random face-down slot) through claimCard, exactly as the page does. Lost & Found pays no
// currency; any Merit it moves is a series' completion rewards arriving sooner. Reported per day and per minute of
// Lost & Found time (`PICK_MINUTES` a day), to set against the Ladder's and Story's Merit per minute
// (scripts/measure/progression-measure.mjs).
//
//   node scripts/measure/lost-and-found-measure.mjs
import { Rng } from "../../engine/rng.mjs";
import { loadEconomy } from "../lib/economy-inputs.mjs";
import { foundPack, claimSlot } from "../../app/collection/lost-and-found-pack.ts";

export const PICK_MINUTES = 0.5;
const TICKET = "booster-ticket";
const dayLabel = (index) => new Date(Date.UTC(2027, 0, 1 + index)).toISOString().slice(0, 10);
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) }; };

/** One install for `days` days. Returns cards filed, Merit counted and paid, and the day its first series completed. */
function runInstall(economy, { seed, days, ticketsPerDay, lostAndFound }) {
  let state = economy.newCareer({ profileId: `sim-${seed}`, createdAt: "2027-01-01T09:00:00Z", rngSeed: seed });
  const rng = new Rng(seed * 31 + 7);
  let record = { version: 1, salt: (seed * 2654435761) >>> 0, claimed: null };
  const storage = memory();
  let found = 0;
  let firstComplete = null;
  for (let day = 0; day < days; day += 1) {
    for (let ticket = 0; ticket < ticketsPerDay; ticket += 1) {
      const open = economy.seriesStatus(state).find((series) => series.unlocked && !series.complete);
      if (!open) break;
      const opened = economy.openBooster({ ...state, wallet: { ...state.wallet, [TICKET]: (state.wallet[TICKET] ?? 0) + 1 } }, open.id);
      if (!opened.error) state = opened.state;
    }
    if (lostAndFound) {
      const pack = foundPack(economy, state, dayLabel(day), record.salt);
      const slot = pack ? Math.floor(rng.next() * pack.cards.length) : 0;
      // The simulated player files a match every day, so the pick is open (the gate is tested in lost-and-found.test).
      const claim = claimSlot(record, pack, slot, { storage, picks: 1, matchFiledToday: true, file: (card) => { const filed = economy.claimCard(state, card); if (filed.error) return false; state = filed.state; return true; } });
      if (!claim.error) { record = claim.record; found += 1; }
    }
    if (firstComplete === null && economy.seriesStatus(state).some((series) => series.complete)) firstComplete = day + 1;
  }
  return { cards: economy.ownedCards(state).size, found, merit: state.merit, paid: economy.lifetimeMerit(state), tickets: state.wallet[TICKET] ?? 0, sheets: state.wallet["foil-sheet"] ?? 0, firstComplete };
}

/** Average over `installs` seeded installs, without and with Lost & Found. */
export function measureLostAndFound({ installs = 40, days = 30, ticketsPerDay = 1, economy = loadEconomy() } = {}) {
  const average = (runs, key) => runs.reduce((sum, run) => sum + (run[key] ?? days + 1), 0) / runs.length;
  const sides = [false, true].map((lostAndFound) => Array.from({ length: installs }, (_, index) => runInstall(economy, { seed: index + 1, days, ticketsPerDay, lostAndFound })));
  const [without, withIt] = sides.map((runs) => ({ cards: average(runs, "cards"), found: average(runs, "found"), merit: average(runs, "merit"), paid: average(runs, "paid"), tickets: average(runs, "tickets"), sheets: average(runs, "sheets"), firstComplete: average(runs, "firstComplete") }));
  const extraMeritPerDay = (withIt.merit - without.merit) / days;
  return { installs, days, ticketsPerDay, without, with: withIt, extraCardsPerDay: (withIt.cards - without.cards) / days, extraMeritPerDay, meritPerMinute: extraMeritPerDay / PICK_MINUTES };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const ticketsPerDay of [1, 2]) {
    const result = measureLostAndFound({ ticketsPerDay });
    const line = (label, side) => `  ${label.padEnd(8)} cards ${side.cards.toFixed(1).padStart(6)}  found ${side.found.toFixed(1).padStart(5)}  Merit ${side.merit.toFixed(0).padStart(6)}  paid ${side.paid.toFixed(0).padStart(6)}  reward tickets ${side.tickets.toFixed(1)}  Foil Sheets ${side.sheets.toFixed(1)}  first series done day ${side.firstComplete.toFixed(1)}`;
    console.log(`${result.installs} installs x ${result.days} days, ${ticketsPerDay} booster(s) a day`);
    console.log(line("without", result.without));
    console.log(line("with", result.with));
    console.log(`  Lost & Found: +${result.extraCardsPerDay.toFixed(2)} cards/day, +${result.extraMeritPerDay.toFixed(1)} Merit/day (series rewards sooner), ${result.meritPerMinute.toFixed(1)} Merit per minute of Lost & Found time`);
  }
}
