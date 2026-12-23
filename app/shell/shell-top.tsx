// The top bar (docs/design/nav-shell/plan.md, M3): the brand on a tab's own page or a back arrow to the tab that owns
// a deeper page, the page's one name with its crumb, search (at every width), and the
// Field Agent badge. In a live match it folds to one pull tab that opens the Desk over the paused match.
import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { serializeRoute, type SiteRoute } from "./routing";
import { DESK_ID, routeClick } from "./shell-bar";
import { ShellIcon } from "./shell-icons";
import { backLabel, backRoute, barTabs, GAME_NAME, isTabRoot, pageLabel, pageShortLabel, routeSection, type PlacePage } from "./site-navigation";
import { formatTitle } from "../play/play-formats";
import { useShellOverlay } from "./shell-busy-hooks";


type Props = {
  route: SiteRoute;
  match: boolean;
  deskOpen: boolean;
  brand: ReactNode;
  badge: ReactNode;
  onNavigate: (route: SiteRoute) => void;
  onDesk: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onSearch: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** Whether a tab's page is still closed for this player, so the crumb names the tab the bar actually lights. */
  sealed?: (page: PlacePage) => boolean;
};

/** The screen's name, as the top bar says it and the route announcer speaks it (app/shell/route-focus.ts). Play is titled
 * by the format being set up (#play/tag-team reads "Tag Team", not the page's "Quick Duel"). */
export const screenTitle = (route: SiteRoute) => (route.page === "playtest" && route.format ? formatTitle(route.format) : pageLabel(route.page));

/**
 * In a live match the top folds to one pull tab. While a dialog or sheet is up over the mat (the Fight log, a decision,
 * the Acquisition Desk), the tab steps aside and leaves the tab order (inert): nothing of the shell sits over the mat's
 * own dialogs or their close buttons. The Desk it opens keeps it, lit.
 */
function MatchTop({ deskOpen, onDesk }: Pick<Props, "deskOpen" | "onDesk">) {
  const underDialog = useUnderOtherDialog(deskOpen);
  return <header className={`shell-top shell-top--match${underDialog ? " is-under-dialog" : ""}`} inert={underDialog}>
    <button type="button" className="shell-match-tab" onClick={onDesk} aria-haspopup="dialog" aria-expanded={deskOpen} aria-controls={DESK_ID}><ShellIcon name="desk" size={16} /><b>Desk</b></button>
  </header>;
}

/**
 * Whether a dialog other than the Desk holds the shell. The overlay signal outlives the Desk's close by a frame or so;
 * counting that tail would make the tab inert just as the closing Desk hands focus back to it, dropping focus to the
 * page. So the overlay the Desk raised is its own until it drops.
 */
function useUnderOtherDialog(deskOpen: boolean): boolean {
  const overlay = useShellOverlay();
  const [deskOwnsOverlay, setDeskOwnsOverlay] = useState(false);
  if (deskOpen && !deskOwnsOverlay) setDeskOwnsOverlay(true);
  if (!deskOpen && !overlay && deskOwnsOverlay) setDeskOwnsOverlay(false);
  return overlay && !deskOpen && !deskOwnsOverlay;
}

export function ShellTop({ route, match, deskOpen, brand, badge, onNavigate, onDesk, onSearch, sealed = () => false }: Props) {
  if (match) return <MatchTop deskOpen={deskOpen} onDesk={onDesk} />;
  const section = routeSection(barTabs(sealed), route);
  const root = isTabRoot(route);
  const back = backRoute(route);
  const title = screenTitle(route);
  // A long name's short form, never a second name (W2-10: Fundamentals, never a second word for the exams). Home names
  // the game, as an app's first screen does; the HOME tab already says where you are (app-feel H3).
  const phoneTitle = route.page === "playtest" ? title : route.page === "home" ? GAME_NAME : pageShortLabel(route.page);
  return <header className="shell-top">
    {root
      ? <a className="shell-brand" href={serializeRoute({ page: "home" })} aria-label={`${GAME_NAME}, Home`} onClick={(event) => routeClick(event, () => onNavigate({ page: "home" }))}>{brand}</a>
      : <a className="shell-back" href={serializeRoute(back)} aria-label={`Back to ${backLabel(back.page)}`} onClick={(event) => routeClick(event, () => onNavigate(back))}><ShellIcon name="back" /></a>}
    <div className="shell-title">
      {!root && <small>{section.label}</small>}
      <b data-long={phoneTitle.length > 10 || undefined}>{phoneTitle}</b>
    </div>
    <button type="button" className="shell-search" onClick={onSearch} aria-label="Search modes, cards and rules" aria-keyshortcuts="/ Control+K Meta+K" aria-haspopup="dialog"><ShellIcon name="search" /></button>
    {badge}
  </header>;
}
