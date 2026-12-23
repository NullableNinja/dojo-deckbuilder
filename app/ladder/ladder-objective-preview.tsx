import { useMemo } from "react";
import objectives from "../../content/ladder-objectives.json" with { type: "json" };
import { currentDirectedFloor, directedFirstAwards, directedRepeatAwards, type DirectedRepeatProgress } from "../../engine/ladder/directed-progress.mjs";
import { useCareer } from "../career/use-career";
import { careerStore, economy } from "../career/career";
import { TimesheetGauge } from "../career/timesheet-meter";
import { localDay } from "../today/local-day";
import { boutSetup, type FieldRun } from "./ladder-run";
import { TABLE } from "./ladder-fighters";
import { ladderPayPreview, meritRange } from "./ladder-pay-preview";
import "./ladder-objective-preview.css";
import { formatAmount } from "../ui/amount";
import { readLadderReelSpeed } from "./ladder-reel-speed";

const range = (left: number, right: number) => left === right ? formatAmount(left) : `${formatAmount(Math.min(left, right))}–${formatAmount(Math.max(left, right))}`;
type Estimate = NonNullable<ReturnType<typeof ladderPayPreview>>["hand"];

/**
 * The Merit a way of playing the bout pays, as a chip under its button (design study W2-12). The range is the career's
 * own forecast from content/packs.json earn rules (ladderPayPreview), never a figure written here.
 */
export function PayChip({ id, estimate }: { id: string; estimate: Estimate }) {
  return <span className="field-pay-chip" id={id}>{meritRange(estimate)}</span>;
}

function PayLine({ label, estimate }: { label: string; estimate: Estimate }) {
  const { loss, win } = estimate;
  return <p><b>{label}</b> <span>{range(loss.clearance, win.clearance)} toward your level</span></p>;
}

export function useLadderPayPreview(run: FieldRun, watch: boolean) {
  const snapshot = useCareer();
  const state = snapshot.status === "career" ? snapshot.state : null;
  const day = localDay();
  const speed = readLadderReelSpeed();
  return useMemo(() => state ? ladderPayPreview(state, boutSetup(run), TABLE(run), day, { watch, speed }) : null, [state, run, day, watch, speed]);
}

/** Under the bout buttons (whose chips carry the Merit): what each way counts toward your level, the Timesheet and the terms. */
export function LadderObjectivePreview({ preview, showMeter }: { preview: NonNullable<ReturnType<typeof ladderPayPreview>>; showMeter: boolean }) {
  const sheet = careerStore.timesheet("ladder-auto");
  const minimum = economy.packs.earnRules.eligibility.minimumCompletedRounds;
  return <section className="ladder-objective-preview" aria-label="Estimated bout pay">
    <div className="ladder-objective-preview__entries">
      <PayLine label="By hand" estimate={preview.hand} />
      <PayLine label="Auto-battle" estimate={preview.auto} />
    </div>
    {showMeter && sheet && <TimesheetGauge status={sheet} />}
    {sheet?.full && <p>{preview.watch ? "The Timesheet is full. A watched reel is never charged to it and pays as shown; an unwatched Auto-battle pays 0 Merit." : "The Timesheet is full. Auto-battle unwatched pays 0 Merit; tick Watch auto-battles play out to be paid."} By-hand pay and eligible route awards are separate.</p>}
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
  const award = !progress.claimed ? `+${formatAmount(progress.merit)} Merit · +${formatAmount(progress.merit)} toward your level`
    : progress.repeat?.firstClearsReady ? `Repeat · ${Math.min(progress.repeat.decisionsMade, progress.repeat.choices)}/${progress.repeat.choices} choices`
    : "First clear paid";
  return <details className="ladder-objective-preview">
    <summary>Floor {progress.floor} objective · {award}</summary>
    {!progress.claimed && <>
      {remaining > 0 && <p>Make {remaining} more {remaining === 1 ? "choice" : "choices"} at different types of stops.</p>}
      {!progress.wonBout && <p>Win a bout on this floor.</p>}
      <p>Clear the floor to file the award. It is paid once per career and does not use the Timesheet.</p>
    </>}
    {!progress.passClaimed && <p>Your first pass with {progress.totalFloors} directed clears pays +{progress.passMerit} Merit and +{progress.passMerit} toward your level. This run has {progress.qualified} directed clears.</p>}
    {progress.repeat && <RepeatObjective repeat={progress.repeat} choicesPerFloor={progress.requiredChoices} />}
  </details>;
}

function RepeatObjective({ repeat, choicesPerFloor }: { repeat: DirectedRepeatProgress; choicesPerFloor: number }) {
  return <>
    <p><b>Repeat objective · Floors {repeat.firstFloor}–{repeat.lastFloor}</b> · Up to {repeat.merit} Merit, all toward your level.</p>
    {!repeat.firstClearsReady && <p>Earn the first directed clear on both floors to unlock this repeat award.</p>}
    <p>Clear both floors with a win and {choicesPerFloor} kinds of decisions on each. Make {repeat.choices} choices across {repeat.types} kinds of stops in total. Finish with the day’s Timesheet allowance used up and the bank empty.</p>
    <p><b>{repeat.decisionsMade}/{repeat.choices} choices · {repeat.typesUsed}/{repeat.types} kinds · {Math.floor(repeat.seconds)}/{repeat.minimumSeconds} seconds recorded</b></p>
    <p>Up to {repeat.maximumGap} seconds count from each choice to the next or to the checkpoint. Bout pay and same-day repeats can reduce the award.</p>
  </>;
}

function repeatMissWords(miss: NonNullable<FieldRun["directedRepeatMiss"]>) {
  const rule = objectives.repeat;
  switch (miss.reason) {
    case "directed-floors": return `Each floor needs a win and ${objectives.firstClear.distinctChoiceTypes} kinds of decisions.`;
    case "choices": return `Recorded ${miss.decisionsMade} of ${rule.minimumDecisions} choices across ${miss.typesUsed} of ${rule.distinctChoiceTypes} required kinds.`;
    case "time": return `Recorded ${Math.floor(miss.seconds)} of ${rule.minimumSeconds} qualifying seconds.`;
    case "receipts": return "Some bout receipts were unavailable.";
    case "bout-pay": return "Your bout pay and tickets covered the extra reward for this checkpoint.";
  }
}

export function LadderObjectiveAwards({ run }: { run: FieldRun }) {
  const { state } = useCareer();
  const eligible = [...directedFirstAwards(run), ...directedRepeatAwards(run).map((award) => ({ ...award, kind: "repeat" as const }))];
  const paid = eligible.filter(({ id }) => state?.receipts.some((receipt) =>
    receipt.matchId === id && receipt.at && receipt.at >= run.startedAt,
  ));
  const missed = run.directedRepeatMiss?.atStop === run.stop ? run.directedRepeatMiss : null;
  if (!paid.length && !missed) return null;
  const merits = paid.reduce((sum, award) => sum + award.merit, 0);
  return <section className="ladder-objective-preview" aria-label="Directed route receipts">
    {paid.length > 0 && <>
      <p role="status"><b>Route awards</b> +{merits} Merit · +{merits} toward your level</p>
      <p>{paid.map((award) => award.kind === "pass" ? "First full directed pass" : award.kind === "repeat" ? `Floors ${award.floor - 1}–${award.floor} repeat objective` : `Floor ${award.floor} first directed clear`).join(" · ")}</p>
    </>}
    {missed && <p role="status"><b>Floors {missed.endFloor - 1}–{missed.endFloor} repeat award missed.</b> {repeatMissWords(missed)}</p>}
  </section>;
}
