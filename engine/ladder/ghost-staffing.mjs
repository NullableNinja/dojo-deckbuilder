// Former Employees (ideas 7 + 8, docs/cleanup/pages-combo-ideas.md): ghosts on Corporate Ladder floors. A ghost
// (engine/run/ghosts.mjs, F4) is a fighter and the cards a run added on the way up. Two rosters staff floors:
//   - your own former employees: every finished or lost run files one locally (app/ladder/former-employees.ts);
//   - the Temp Agency: an authored roster of seeded staff (content/temp-agency.json), so floors are staffed before
//     any other player exists.
// When a run starts, `staffRun` picks which plain bouts a ghost takes (a run keeps that list, so it replays exactly);
// the floor-staffing hook `formerEmployeeStaffing` then seats the ghost at that stop. The engine never trusts a ghost:
// every one is checked again against the cards a run may add before it is seated, and an invalid one is skipped.
// Framework-free, pure and seeded. Nothing here names a card, fighter or event ID.
import tempAgency from "../../content/temp-agency.json" with { type: "json" };
import { FIGHTERS, RUN_MARKET } from "./kit.mjs";
import { ghostProblems, sortGhosts } from "../run/ghosts.mjs";
import { stepRng } from "../run/seeds.mjs";

/** Who staffed a stop, as the bout setup and the run report name it. */
export const STAFF_SOURCES = Object.freeze({ own: "former-employee", temp: "temp-agency" });

/** The Temp Agency's rules (how many floors a run staffs, from which floor) and its seeded staff roster. */
export const TEMP_AGENCY = tempAgency;

// The run's own salt for the staffing draw: no other ladder stream keys on this step.
const STAFF_STEP = 7700;
const MARKET_DECK = "Run Market";

/**
 * The pool a Ladder ghost is checked against: any fighter, and only cards a run may add (the Second Printing's
 * Techniques and Items outside the starter deck). The shape engine/run/ghosts.mjs reads.
 */
export const LADDER_GHOST_POOL = Object.freeze({
  cards: [
    ...FIGHTERS.map((catalogId) => ({ catalogId, cardType: "Character" })),
    ...RUN_MARKET.map((card) => ({ catalogId: card.catalogId, cardType: card.cardType, deck: MARKET_DECK })),
  ],
  definition: { economy: { market: { decks: [MARKET_DECK] } } },
});

/** A ghost's file key: the run it came from (seed), its fighter and the floor it reached. */
export const ghostKey = (ghost) => `${ghost.seed}:${ghost.fighter}:${ghost.floor}`;

/** The legal ghosts of a list (clean copies); the rest are dropped. */
export const legalGhosts = (ghosts) => sortGhosts(ghosts, LADDER_GHOST_POOL).kept;

/** The first plain bout of each floor a run may staff, by stop index: `[{ floor, stop }]` in climbing order. */
function staffableStops(stops, rules) {
  const seen = new Set();
  const found = [];
  stops.forEach((stop, index) => {
    if (stop.segment !== "floor" || stop.kind !== "bout" || stop.floor + 1 < rules.firstFloor || seen.has(stop.floor)) return;
    seen.add(stop.floor);
    found.push({ floor: stop.floor, stop: index });
  });
  return found;
}

const pickFrom = (rng, list) => (list.length ? list[Math.floor(rng.next() * list.length)] : null);

/**
 * Which plain bouts a ghost takes this run: `[{ stop, floor, source, ghost }]`, at most `rules.floorsPerRun`, never on a
 * floor below `rules.firstFloor` and never your own fighter. Your own former employees come first, each on the floor it
 * reached ("your old Floor 4 self is back"); the Temp Agency fills the rest. Seeded from the run's seed, so the same
 * run with the same files is always staffed the same way. With no ghosts at all the list is empty.
 */
export function staffRun({ seed, fighterId, stops, own = [], temps = TEMP_AGENCY.staff, rules = TEMP_AGENCY.rules }) {
  const rng = stepRng(seed, STAFF_STEP);
  const notYou = (ghost) => ghost.fighter !== fighterId;
  const ownFiles = legalGhosts(own).filter(notYou);
  const agency = legalGhosts(temps).filter(notYou);
  const open = staffableStops(stops, rules);
  const staff = [];
  const take = (slot, source, ghost) => { staff.push({ stop: slot.stop, floor: slot.floor, source, ghost }); open.splice(open.indexOf(slot), 1); };
  for (const slot of [...open]) {
    if (staff.length >= rules.floorsPerRun) break;
    const ghost = pickFrom(rng, ownFiles.filter((file) => file.floor === slot.floor + 1));
    if (ghost) take(slot, STAFF_SOURCES.own, ghost);
  }
  while (staff.length < rules.floorsPerRun && open.length) {
    const slot = pickFrom(rng, open);
    const ghost = pickFrom(rng, agency.filter((temp) => temp.floor === slot.floor + 1));
    if (ghost) take(slot, STAFF_SOURCES.temp, ghost);
    else open.splice(open.indexOf(slot), 1);
  }
  return staff.sort((a, b) => a.stop - b.stop);
}

/**
 * The floor-staffing hook (engine/ladder/floor-staffing.mjs): the ghost the run filed for this stop, seated with its
 * deck, or null. A ghost that is no longer legal (an edited save, a card the run market dropped) is skipped.
 */
export function formerEmployeeStaffing({ run, stop }) {
  if (stop?.kind !== "bout") return null;
  const entry = (Array.isArray(run.staff) ? run.staff : []).find((staffed) => staffed?.stop === run.stop);
  const ghost = entry?.ghost;
  if (!ghost || ghost.fighter === run.fighterId || ghostProblems(ghost, LADDER_GHOST_POOL).length) return null;
  return { opponentId: ghost.fighter, seat: { deck: [...ghost.deck] }, source: entry.source === STAFF_SOURCES.own ? STAFF_SOURCES.own : STAFF_SOURCES.temp, handle: ghost.handle.trim(), floor: ghost.floor };
}

/** The staff entry at this run's current stop (for the stop panel), or null. */
export const staffAt = (run, stopIndex = run.stop) => (Array.isArray(run.staff) ? run.staff : []).find((entry) => entry?.stop === stopIndex) ?? null;

/**
 * The files a save closes: your own former employees whose stop the new save records a won bout at, and the previous
 * save did not. Returns their keys.
 */
export function beatenFiles(previous, next) {
  if (!next || previous?.id !== next.id) return [];
  const wonAt = (run) => new Set((run?.bouts ?? []).filter((bout) => bout.won).map((bout) => bout.stop));
  const before = wonAt(previous);
  const after = wonAt(next);
  return (Array.isArray(next.staff) ? next.staff : [])
    .filter((entry) => entry?.source === STAFF_SOURCES.own && entry.ghost && after.has(entry.stop) && !before.has(entry.stop))
    .map((entry) => ghostKey(entry.ghost));
}
