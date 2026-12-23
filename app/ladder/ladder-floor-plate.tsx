// "Floor N cleared · +X Merit" (Ladder owner-path pass #7): a brass plate, for 1.5 s, when the run reaches a new floor,
// so a floor clear is a moment and not a silent step on the map. It says the floor cleared and the Merit the run filed
// on it (the career's receipts for this run, ladder-run-merit.ts) when this view saw that floor begin; opened mid-floor
// (after a reload, or back from a bout on the mat) it says only the floor, never a guessed figure. It sits in a polite
// live region, so it is read out too; under reduced motion it appears and goes without moving.
import { useEffect, useRef, useState } from "react";
import { useCareer } from "../career/use-career";
import { currentStop, stopsFor, type FieldRun } from "./ladder-run";
import { runMeritFiled } from "./ladder-run-merit";
import "./ladder-floor-plate.css";
import { formatAmount } from "../ui/amount";

/** How long the plate stays (lead, Dec 22). */
export const PLATE_MS = 1500;

export type Plate = { floor: number; merit: number | null };

/** The plate's line: the floor cleared (as the player counts them, from 1) and, when known, the Merit filed on it. */
export const plateWords = ({ floor, merit }: Plate) => `Floor ${floor} cleared${merit !== null ? ` · +${formatAmount(merit)} Merit` : ""}`;

/**
 * The plate to show for this run, or null: set when the run moves on to a higher floor while this view watches, cleared
 * after PLATE_MS. `filed`: the Merit the career's receipts show for the run so far (null without a career).
 */
/** Whether the run stands on its floor's first stop: the Merit filed so far is then where the floor began. */
const atFloorStart = (run: FieldRun) => {
  const stops = stopsFor(run);
  return stops.findIndex((stop) => stop.floor === stops[run.stop]?.floor) === run.stop;
};

export function useFloorPlate(run: FieldRun, filed: number | null): Plate | null {
  const floor = run.status === "active" ? currentStop(run)?.floor ?? null : null;
  const seen = useRef<{ runId: string; floor: number | null; meritAtStart: number | null } | null>(null);
  const [plate, setPlate] = useState<Plate | null>(null);
  useEffect(() => {
    const last = seen.current;
    if (!last || last.runId !== run.id) { seen.current = { runId: run.id, floor, meritAtStart: atFloorStart(run) ? filed : null }; return; }
    if (floor === null || last.floor === null || floor <= last.floor) return;
    const merit = last.meritAtStart !== null && filed !== null ? Math.max(0, filed - last.meritAtStart) : null;
    seen.current = { runId: run.id, floor, meritAtStart: filed };
    setPlate({ floor: last.floor + 1, merit });
  }, [run.id, floor, filed]);
  useEffect(() => {
    if (!plate) return;
    const timer = setTimeout(() => setPlate(null), PLATE_MS);
    return () => clearTimeout(timer);
  }, [plate]);
  return plate;
}

/** The plate's slot: a live region that stays mounted (so the line is announced), holding the plate while it shows. */
export function FloorPlate({ run }: { run: FieldRun }) {
  const career = useCareer();
  const filed = career.status === "career" ? runMeritFiled(run, career.state?.receipts) : null;
  const plate = useFloorPlate(run, filed);
  return <div className="ladder-floor-plate-slot" role="status" aria-live="polite">
    {plate && <p className="ladder-floor-plate"><b>{plateWords({ ...plate, merit: null })}</b>{plate.merit !== null && <span> · +{formatAmount(plate.merit)} Merit</span>}</p>}
  </div>;
}
