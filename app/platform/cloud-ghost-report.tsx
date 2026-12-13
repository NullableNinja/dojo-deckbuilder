// The Report button on a real player's ghost (Former Employees, app/platform/cloud-community.ts). One press hides that
// ghost on this device at once, for this visit, and says so; nothing is sent and nothing is asked. Only cloud ghosts carry it: your own
// former employees and the seeded Temp Agency staff are never reported. The pressed state stays (the ghost is gone
// from the next staffing; the button keeps focus), and it is announced politely for screen readers.
import { hiddenGhosts, useHiddenGhosts } from "./cloud-community.ts";
import "./cloud-ghost-report.css";

export function GhostReportButton({ cloudId, handle }: { cloudId: string; handle: string }) {
  const hidden = useHiddenGhosts().has(cloudId);
  return <span className="ghost-report">
    <button type="button" className="button ghost-report__button" aria-pressed={hidden} onClick={() => hiddenGhosts.hide(cloudId)}>
      {hidden ? "Reported" : "Report"}<span className="sr-only"> {handle}'s nameplate</span>
    </button>
    <span className="ghost-report__note" role="status">{hidden ? "Hidden on this device for this visit. It will not staff your floors." : ""}</span>
  </span>;
}
