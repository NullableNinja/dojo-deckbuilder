// The Corporate Ladder's run starts: every way to begin a run, in the order the run-start panel shows them
// (app/ladder/ladder-run-start.tsx). Append-only: a new kind of run start (Pay Grades, the Temp contract) adds ONE
// line to RUN_STARTS and keeps its panel in its own file. Each entry on its own line.
import type { ComponentType } from "react";
import type { FieldBest, FieldRun } from "./ladder-run";
import { FighterPick } from "./ladder-fighter-pick";
import { PayGradePick } from "./run-start-grade";
import { TempContractPanel } from "./hiring/temp-contract-panel";

/**
 * What every run-start panel is given: the Ladder's record, whether the page is on a phone, and `onStart`, which
 * clocks a fighter in. `patch` is laid over the new run before it is saved (a run start's own fields, such as a Pay
 * Grade); without it the run is exactly what newRun deals.
 */
export type RunStartProps = { best: FieldBest; compact: boolean; onStart: (fighterId: string, patch?: Partial<FieldRun>) => void };

/** One kind of run start: a stable id (for keys and tests) and the panel that starts it. */
export type RunStartKind = { id: string; Panel: ComponentType<RunStartProps> };

export const RUN_STARTS: readonly RunStartKind[] = [
  { id: "fighter", Panel: FighterPick },
  { id: "pay-grade", Panel: PayGradePick },
  { id: "temp-contract", Panel: TempContractPanel },
];
