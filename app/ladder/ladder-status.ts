// What the rest of the site shows about the Field Test (the Home band, the Play card) without loading the run
// bookkeeping: the active run's floor and HP, and the records. Reads the same saved record as app/ladder/ladder-run.ts.
// The floor plan alone (a generated slice of content/field-test.json, scripts/lib/shell-slices.mjs): Home's first paint
// reads this module, and the full Field Test config belongs to the lazy Ladder pages.
import config from "../data/field-test-floor-plan.json" with { type: "json" };
import { saveStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";
export const FIELD_TEST_KEY = saveKey("paper-fu-field-test-v1");
type FieldTestStatus = { active: { fighterId: string; floor: number; floorName: string; hp: number; maxHp: number } | null; bestFloor: number; runsPassed: number; floors: number };

const SHAPE = config.halfFloorShape;
const laneStops = (layoutId: unknown) => (SHAPE.layouts.find((layout) => layout.id === layoutId) ?? SHAPE.layouts[0]).lanes.reduce((sum, lane) => sum + lane.stops.length, 0);
/**
 * The floor (0-based) of every stop on a run's walk, in the order engine/run/ladder-path.mjs buildStops lays it out:
 * each floor's stops, then the half floor after it (its head, the fork, both routes and its tail), which counts as the
 * floor above. Counted here from the floor plan so Home's first paint loads none of the run engine.
 */
function stopFloors(layouts: readonly unknown[] = []) {
  return config.floors.flatMap((floor, index) => [
    ...floor.stops.map(() => index),
    ...config.halfFloors.flatMap((half, number) => half.after !== index ? [] : Array<number>(SHAPE.head.length + 1 + laneStops(layouts[number]) + SHAPE.tail.length).fill(index + 1)),
  ]);
}

export function fieldTestStatus(): FieldTestStatus {
  const floors = config.floors.length;
  try {
    const saved = JSON.parse(saveStorage.getItem(FIELD_TEST_KEY) ?? "null");
    const run = saved?.run?.version === 1 && saved.run.status === "active" && saved.run.plan === config.plan ? saved.run : null;
    const floor = run ? stopFloors(Array.isArray(run.layouts) ? run.layouts : [])[run.stop] ?? floors - 1 : 0;
    return {
      active: run ? { fighterId: String(run.fighterId), floor: floor + 1, floorName: config.floors[floor].name, hp: Number(run.hp) || 0, maxHp: Number(run.maxHp) || 0 } : null,
      bestFloor: Number(saved?.best?.floors) || 0,
      runsPassed: Number(saved?.best?.runsWon) || 0,
      floors,
    };
  } catch (error) {
    softFailure("ladder status unreadable", error);
    return { active: null, bestFloor: 0, runsPassed: 0, floors };
  }
}
