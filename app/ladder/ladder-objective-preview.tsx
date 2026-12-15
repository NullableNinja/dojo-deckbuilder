import { useMemo } from "react";
import { currentDirectedFloor, directedFirstAwards, directedRepeatAwards } from "../../engine/ladder/directed-progress.mjs";
import { useCareer } from "../career/use-career";
import { careerStore, economy } from "../career/career";
import { TimesheetGauge } from "../career/timesheet-meter";
import { localDay } from "../today/local-day";
import { boutSetup, type FieldRun } from "./ladder-run";
import { TABLE } from "./ladder-fighters";
import { ladderPayPreview } from "./ladder-pay-preview";
import "./ladder-objective-preview.css";

const range = (left: number, right: number) => left === right ? String(left) : `${Math.min(left, right)}–${Math.max(left, right)}`;
type Estimate = NonNullable<ReturnType<typeof ladderPayPreview>>["hand"];

function PayLine({ id, label, estimate }: { id: string; label: string; estimate: Estimate }) {
  const { loss, win } = estimate;
  return <p id={id}><b>{label}</b> <span>{range(loss.merit, win.merit)} Merit</span><span>{range(loss.clearance, win.clearance)} toward Clearance</span></p>;
}

export function useLadderPayPreview(run: FieldRun) {
  const snapshot = useCareer();
  const state = snapshot.status === "career" ? snapshot.state : null;
  const day = localDay();
  return useMemo(() => state ? ladderPayPreview(state, boutSetup(run), TABLE(run), day) : null, [state, run, day]);
}

export function LadderObjectivePreview({ preview, activeId, autoId, showMeter }: { preview: NonNullable<ReturnType<typeof ladderPayPreview>>; activeId: string; autoId: string; showMeter: boolean }) {
  const sheet = careerStore.timesheet();
  const minimum = economy.packs.earnRules.eligibility.minimumCompletedRounds;
  return <section className="ladder-objective-preview" aria-label="Estimated bout pay">
    <div className="ladder-objective-preview__entries">
      <PayLine id={activeId} label="By hand" estimate={preview.hand} />
      <PayLine id={autoId} label="Auto-battle" estimate={preview.auto} />
    </div>
    {showMeter && sheet && <TimesheetGauge status={sheet} />}
    {sheet?.full && <p>The Timesheet is full. Auto-battle pays 0 Merit. Your route choices still count toward an eligible objective.</p>}
    <p>Estimates assume {minimum} completed rounds and exclude extra bonuses for the moves you play.</p>
  </section>;
}

export function LadderObjectiveProgress({ run }: { run: FieldRun }) {
  const career = useCareer();
  if (career.status !== "career") return null;
  const progress = currentDirectedFloor(run, career.state?.claimedGrants);
  if (!progress) return null;
  const remaining = Math.max(0, progress.requiredChoices - progress.choices);
  if (progress.claimed && progress.passClaimed && !progress.repeat) return null;
  return <details className="ladder-objective-preview">
    <summary>Floor {progress.floor} objective · {progress.claimed ? "First clear paid" : `+${progress.merit} Merit · +${progress.merit} toward Clearance`}</summary>
    {!progress.claimed && <>
      {remaining > 0 && <p>Make {remaining} more {remaining === 1 ? "choice" : "choices"} at different types of stops.</p>}
      {!progress.wonBout && <p>Win a bout on this floor.</p>}
      <p>Clear the floor to file the award. It is paid once per career and does not use the Timesheet.</p>
    </>}
    {!progress.passClaimed && <p>Your first pass with {progress.totalFloors} directed clears pays +{progress.passMerit} Merit and +{progress.passMerit} toward Clearance. This run has {progress.qualified} directed clears.</p>}
    {progress.repeat && <p>Repeat objective · Floors {progress.repeat.firstFloor}–{progress.repeat.lastFloor}. After earning both first clears, clear both floors again with {progress.repeat.choices} choices across {progress.repeat.types} kinds of stops and a win on each floor. Earn up to {progress.repeat.merit} Merit and Clearance when the Timesheet and bank are empty.</p>}
  </details>;
}

export function LadderObjectiveAwards({ run }: { run: FieldRun }) {
  const { state } = useCareer();
  const eligible = [...directedFirstAwards(run), ...directedRepeatAwards(run).map((award) => ({ ...award, kind: "repeat" as const }))];
  const paid = eligible.filter(({ id }) => state?.receipts.some((receipt) =>
    receipt.matchId === id && receipt.at && receipt.at >= run.startedAt,
  ));
  if (!paid.length) return null;
  const merits = paid.reduce((sum, award) => sum + award.merit, 0);
  return <section className="ladder-objective-preview" aria-label="Directed route receipts">
    <p role="status"><b>Route awards</b> +{merits} Merit · +{merits} toward Clearance</p>
    <p>{paid.map((award) => award.kind === "pass" ? "First full directed pass" : award.kind === "repeat" ? `Floors ${award.floor - 1}–${award.floor} repeat objective` : `Floor ${award.floor} first directed clear`).join(" · ")}</p>
  </section>;
}
