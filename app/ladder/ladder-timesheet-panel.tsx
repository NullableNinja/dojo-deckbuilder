// The Corporate Ladder's Timesheet panel, in the page hero (app/ladder/ladder-page.tsx): today's Timesheet for
// everything that plays without you, and the Ladder's own record (furthest floor, most bouts won, runs passed).
// On a phone during an active run the page leaves it out, so the stop's choice keeps the first screen
// (docs/cleanup/plan.md §2.1 #1).
import { TimesheetMeter } from "../career/timesheet-meter";
import { FLOORS, type FieldBest } from "./ladder-run";

export function TimesheetPanel({ best }: { best: FieldBest }) {
  return <>
    <TimesheetMeter className="field-timesheet" source="ladder-auto" />
    <dl className="page-hero-tally"><div><dt>Furthest floor</dt><dd>{best.floors}/{FLOORS.length}</dd></div><div><dt>Most bouts won</dt><dd>{best.wins}</dd></div><div><dt>Runs passed</dt><dd>{best.runsWon}</dd></div></dl>
  </>;
}
