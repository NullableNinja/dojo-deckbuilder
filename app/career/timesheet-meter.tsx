// The Timesheet's brass meter (docs/proposals/progression-plan.md §3.4): "Timesheet 310 / 750 today (+2 days banked)".
// Shown wherever unattended play is offered: the Corporate Ladder now; the Standing Orders sheet and the "While you
// were out" slip reuse it. Brass, never green. Renders nothing without a career.
import { useCareer } from "./use-career";
import { careerStore, type TimesheetSource, type TimesheetStatus } from "./career";
import { meterWords } from "./timesheet-words";
import "./timesheet-meter.css";

/** The meter for a given status (the slip and the orders sheet hand in their own). */
export function TimesheetGauge({ status, className }: { status: TimesheetStatus; className?: string }) {
  const words = meterWords(status);
  const filled = status.allowance > 0 ? Math.min(100, Math.round((status.used / status.allowance) * 100)) : 100;
  return <div className={["timesheet-meter", status.full ? "is-full" : "", className ?? ""].filter(Boolean).join(" ")}
    role="meter" aria-label="Timesheet" aria-valuemin={0} aria-valuemax={status.allowance} aria-valuenow={Math.min(status.used, status.allowance)} aria-valuetext={words.sentence}>
    <span className="timesheet-meter__label" aria-hidden="true">Timesheet</span>
    <span className="timesheet-meter__track" aria-hidden="true"><span className="timesheet-meter__fill" style={{ inlineSize: `${filled}%` }} /></span>
    <span className="timesheet-meter__figures" aria-hidden="true">{words.today}{words.bank && <small> ({words.bank})</small>}{words.full && <small className="timesheet-meter__full"> · {words.full}</small>}</span>
  </div>;
}

/** Today's meter for this career, kept current as it changes: one source's room (the Ladder shows its own), or the whole day. */
export function TimesheetMeter({ className, source = null }: { className?: string; source?: TimesheetSource | null }) {
  useCareer();
  const status = careerStore.timesheet(source);
  return status ? <TimesheetGauge status={status} className={className} /> : null;
}
