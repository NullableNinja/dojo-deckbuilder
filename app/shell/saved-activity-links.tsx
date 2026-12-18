// Links back to anything the player left in progress: a match on the mat, Story Mode or the Night Shift, a Ladder run.
import { fieldTestStatus } from "../ladder/ladder-status";
import { readHiringRecovery } from "../ladder/hiring/temp-contract-record";
import { readSavedMatch } from "../mat/saved-match";
import { readStoryRecovery } from "../story/story-status";
import { readReview } from "../today/quarterly-review";
import { readRoute, replaceRoute, serializeRoute, type SiteRoute } from "./routing";

export function SavedActivityLinks() {
  const links: { route: SiteRoute; label: string }[] = [];
  const match = readSavedMatch();
  if (match) links.push({ route: { page: "playtest", resume: true }, label: `Resume ${match.label}` });
  const story = readStoryRecovery();
  if (story.board) links.push({ route: { page: "campaigns", story: { view: "board" } }, label: story.board === "night" ? "Resume Night Shift" : "Resume Story Mode" });
  if (story.parkedChapter || story.parkedShift) links.push({
    route: { page: "campaigns", story: { view: "night-shift" } },
    label: story.parkedChapter && story.parkedShift ? "Open saved Story runs" : story.parkedChapter ? "Find your saved Story chapter" : "Open saved Night Shifts",
  });
  if (fieldTestStatus().active) links.push({ route: { page: "fieldtest" }, label: "Resume the Corporate Ladder" });
  const hiring = readHiringRecovery();
  if (hiring) links.push({ route: { page: "fieldtest", view: "hiring" }, label: hiring === "drafting" ? "Resume the Hiring Round draft" : "Resume Hiring Round interviews" });
  if (readReview().active) links.push({ route: { page: "review" }, label: "Resume Quarterly Review" });
  return links.map(({ route, label }) => <a key={serializeRoute(route)} className="button" href={serializeRoute(route)} onClick={(event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || readRoute().page !== route.page) return;
    // Reset a failed lazy component if the save uses the same page module as the current route.
    event.preventDefault();
    replaceRoute(route);
    window.location.reload();
  }}>{label}</a>);
}
