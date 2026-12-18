// The Corporate Ladder's Timesheet panel, in the page hero (app/ladder/ladder-page.tsx): today's Timesheet for
// everything that plays without you, and the Ladder's own record (furthest floor, most bouts won, runs passed).
// On a phone during an active run the page leaves it out, so the stop's choice keeps the first screen
// (docs/cleanup/plan.md §2.1 #1). Before a run, a phone shows the same record as one line instead (RecordStrip).
import { TimesheetMeter } from "../career/timesheet-meter";
import { useCareer } from "../career/use-career";
import { careerStore } from "../career/career";
import { FLOORS, type FieldBest } from "./ladder-run";

export function TimesheetPanel({ best }: { best: FieldBest }) {
  return <>
    <TimesheetMeter className="field-timesheet" source="ladder-auto" />
    <dl className="page-hero-tally"><div><dt>Furthest floor</dt><dd>{best.floors}/{FLOORS.length}</dd></div><div><dt>Most bouts won</dt><dd>{best.wins}</dd></div><div><dt>Runs passed</dt><dd>{best.runsWon}</dd></div></dl>
  </>;
}

/**
 * The phone's record before a run, on one line (design study W2-12): best floor · runs passed · today's Timesheet. It
 * replaces the closed "Timesheet and run records" fold, so the record is read at a glance instead of opened.
 */
export function RecordStrip({ best }: { best: FieldBest }) {
  useCareer();
  const timesheet = careerStore.timesheet();
  return <ul className="field-record-strip" aria-label="Your Ladder record">
    <li><b>{best.floors}/{FLOORS.length}</b> best floor</li>
    <li><b>{best.runsWon}</b> {best.runsWon === 1 ? "run" : "runs"} passed</li>
    {timesheet && <li className={timesheet.full ? "is-full" : undefined}>Timesheet <b>{Math.min(timesheet.used, timesheet.allowance)}/{timesheet.allowance}</b>{timesheet.full && <span className="sr-only">, full until tomorrow</span>}</li>}
  </ul>;
}
