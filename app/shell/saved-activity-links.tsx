import { fieldTestStatus } from "../ladder/ladder-status";
import { readSavedMatch } from "../mat/saved-match";
import { sagaStatus } from "../story/story-status";
import { readReview } from "../today/quarterly-review";
import { readRoute, replaceRoute, serializeRoute, type SiteRoute } from "./routing";

export function SavedActivityLinks() {
  const links: { route: SiteRoute; label: string }[] = [];
  const match = readSavedMatch();
  if (match) links.push({ route: { page: "playtest" }, label: `Resume ${match.label}` });
  const story = sagaStatus().active;
  if (story) links.push({ route: { page: "campaigns", story: { view: "board" } }, label: story.night ? "Resume Night Shift" : "Resume Story Mode" });
  if (fieldTestStatus().active) links.push({ route: { page: "fieldtest" }, label: "Resume the Corporate Ladder" });
  if (readReview().active) links.push({ route: { page: "review" }, label: "Resume Quarterly Review" });
  return links.map(({ route, label }) => <a key={route.page} className="button" href={serializeRoute(route)} onClick={(event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || readRoute().page !== route.page) return;
    // Reset a failed lazy component if the save uses the same page module as the current route.
    event.preventDefault();
    replaceRoute(route);
    window.location.reload();
  }}>{label}</a>);
}
