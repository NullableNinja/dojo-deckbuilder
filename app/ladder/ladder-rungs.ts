// The Corporate Ladder's rungs (app/ladder/ladder-map.tsx), as states: each floor and each half floor done, here or ahead.
// Pure, so a finished run's ladder can be checked in Node.
import { FLOORS, floorsCleared, stopsFor, type FieldRun } from "./ladder-run.ts";

export type RungState = "done" | "here" | "ahead";

/** Every floor's state, ground up, and each half floor's state by its number. */
export function rungStates(run: FieldRun): { floors: RungState[]; halves: Map<number, RungState> } {
  const stops = stopsFor(run).map((stop, at) => ({ ...stop, at }));
  const won = run.status === "won";
  const here = run.status === "active" ? stops[run.stop] ?? null : null;
  // The floors below the run's own are cleared: below the one it stands on, or fell on, or all of them once passed.
  const atFloor = floorsCleared(run);
  const lastOf = (half: number) => Math.max(...stops.filter((stop) => stop.half === half).map((stop) => stop.at));
  const floors = FLOORS.map((_, index): RungState => won || index < atFloor ? "done" : index === atFloor && here?.segment === "floor" ? "here" : "ahead");
  const halves = new Map([...new Set(stops.filter((stop) => stop.segment === "half").map((stop) => stop.half!))].map((half): [number, RungState] =>
    [half, won || run.stop > lastOf(half) ? "done" : here?.half === half && here.segment === "half" ? "here" : "ahead"]));
  return { floors, halves };
}
