// Which idle phone hands must meet the 44px-square tap bar, and the ratchet for those that cannot yet
// (docs/decisions/landscape-idle-hand.md, LIH-B3). Sideways at 844 and 915 wide, every card of a 5–7 card hand keeps
// 1936px² to tap. On a short sideways phone (740x360) and upright (360, 390, 412) the spotlight cannot, until the rail
// or wider column replaces it; there each case's smallest measured tap area is its floor, read from
// idle-hand-floors.json: a case that falls below its floor fails, and a floor is only ever raised.
import { readFileSync, writeFileSync } from "node:fs";

const FLOORS_FILE = new URL("./idle-hand-floors.json", import.meta.url);
export const MIN_TAP_AREA = 44 * 44;
export const HAND_SIZES = [7, 6, 5];
/** [width, height] of the phones whose hands must meet MIN_TAP_AREA. */
export const BAR_SIZES = [[844, 390], [915, 412]];
/** [width, height] of the phones held to their floors. */
export const RATCHET_SIZES = [[740, 360], [360, 800], [390, 844], [412, 915]];

/** A case's name in the floors file: the screen and the hand size. */
export const caseName = (width, height, cards) => `${width}x${height}, ${cards} cards`;

export function readFloors(file = FLOORS_FILE) {
  return JSON.parse(readFileSync(file, "utf8")).floors;
}

/** One sentence per case measured below its floor, or with no floor recorded. `minimums` maps a case to its smallest
 *  tap area in px². */
export function floorProblems(minimums, floors) {
  const problems = [];
  for (const [name, smallest] of Object.entries(minimums)) {
    if (!(name in floors)) problems.push(`${name}: no floor recorded in scripts/check/idle-hand-floors.json`);
    else if (smallest < floors[name]) problems.push(`${name}: a card keeps only ${smallest}px² to tap, below its floor of ${floors[name]}px²`);
  }
  return problems;
}

/** The floors after a run: each one raised to the run's minimum where that is higher, never lowered, and a new case
 *  recorded at its minimum. */
export function raisedFloors(floors, minimums) {
  const raised = { ...floors };
  for (const [name, smallest] of Object.entries(minimums)) raised[name] = Math.max(floors[name] ?? 0, smallest);
  return raised;
}

export function writeFloors(floors, file = FLOORS_FILE) {
  const sorted = Object.fromEntries(Object.entries(floors).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(file, `${JSON.stringify({ $comment: "Smallest tap area (px²) of any card per idle hand case; only ever raised. scripts/check/idle-hand-floors.mjs", floors: sorted }, null, 2)}\n`);
}
