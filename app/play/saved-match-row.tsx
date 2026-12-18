// "Your match is waiting · Resume": the first row of the Play setup (the desktop steps and the phone ticket) while the
// mat keeps a match. Play opens the game choice now (app/play/play-opening.ts), so this is the setup's way back to the
// kept match: after Cancel on the replace prompt, and for the saves nothing else offers (an unattended Auto bout, a
// retired, other-rules or unreadable save). It links to #play/resume, where the mat handles each of those itself.
import { readSavedMatch, storedDuelToResume } from "../mat/saved-match";
import { RESUME_MATCH_ROUTE, serializeRoute } from "../shell/routing";

/** The row, or nothing when the mat keeps no match. */
export function SavedMatchRow() {
  if (!storedDuelToResume()) return null;
  const label = readSavedMatch()?.label ?? "the match saved on the mat";
  return <p className="play-resume-row">
    <span className="play-resume-row__text"><b>Your match is waiting</b> <span>{label}</span></span>
    <a className="play-resume-row__go" href={serializeRoute(RESUME_MATCH_ROUTE)} aria-label={`Resume ${label}`}>Resume <span aria-hidden="true">→</span></a>
  </p>;
}
