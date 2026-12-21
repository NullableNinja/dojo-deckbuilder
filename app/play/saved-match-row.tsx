// "Your match is waiting · Resume": the first row of the Play setup (the desktop steps and the phone ticket) while the
// mat keeps a match. Play opens the game choice now (app/play/play-opening.ts), so this is the setup's way back to the
// kept match: after Cancel on the replace prompt, and for the saves nothing else offers (an unattended Auto bout, a
// retired, other-rules or unreadable save). It links to #play/resume, where the mat handles each of those itself.
import { useSyncExternalStore } from "react";
import { AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT, LIVE_RETURN_EVENT } from "../mat/auto-finished";
import { readSavedMatch, storedDuelToResume } from "../mat/saved-match";
import { onSaveChange } from "../platform/save-store";
import { RESUME_MATCH_ROUTE, serializeRoute } from "../shell/routing";

const NOTHING_KEPT = "";
/** What the row shows, as one comparable string: the kept match's label, or nothing. */
const keptLabel = () => storedDuelToResume() ? readSavedMatch()?.label ?? "the match saved on the mat" : NOTHING_KEPT;

/** The slot can change while the setup is open: an Auto bout finishing or handed back, another tab, any save write. */
function subscribe(listener: () => void) {
  const events = [AUTO_FINISHED_EVENT, LIVE_BOUT_EVENT, LIVE_RETURN_EVENT, "storage"];
  for (const name of events) window.addEventListener(name, listener);
  const stopSaves = onSaveChange(listener);
  return () => { for (const name of events) window.removeEventListener(name, listener); stopSaves(); };
}

/** The row, or nothing when the mat keeps no match. */
export function SavedMatchRow() {
  const label = useSyncExternalStore(subscribe, keptLabel, keptLabel);
  if (label === NOTHING_KEPT) return null;
  return <p className="play-resume-row">
    <span className="play-resume-row__text"><b>Your match is waiting</b> <span>{label}</span></span>
    <a className="play-resume-row__go" href={serializeRoute(RESUME_MATCH_ROUTE)} aria-label={`Resume ${label}`}>Resume <span aria-hidden="true">→</span></a>
  </p>;
}
