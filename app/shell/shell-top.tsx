// The top bar (docs/design/nav-shell/plan.md, M3): the brand on a tab's own page or a back arrow to the tab that owns
// a deeper page, the page's one name with its crumb, search (phones and tablets; the rail has it on desktop), and the
// Field Agent badge. In a live match it folds to one pull tab that opens the Desk over the paused match.
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { serializeRoute, type SiteRoute } from "./routing";
import { DESK_ID, routeClick } from "./shell-bar";
import { ShellIcon } from "./shell-icons";
import { backRoute, isTabRoot, ownerOfPage, pageLabel, type PlaceOwner } from "./site-navigation";
import { formatTitle } from "../play/play-formats";

const OWNER_NAME: Record<PlaceOwner, string> = { home: "Home", story: "Story", play: "Play", cards: "Cards", desk: "Desk", agent: "Field Agent" };

type Props = {
  route: SiteRoute;
  match: boolean;
  deskOpen: boolean;
  brand: ReactNode;
  badge: ReactNode;
  onNavigate: (route: SiteRoute) => void;
  onDesk: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onSearch: (event: ReactMouseEvent<HTMLButtonElement>) => void;
};

export function ShellTop({ route, match, deskOpen, brand, badge, onNavigate, onDesk, onSearch }: Props) {
  if (match) return <header className="shell-top shell-top--match">
    <button type="button" className="shell-match-tab" onClick={onDesk} aria-haspopup="dialog" aria-expanded={deskOpen} aria-controls={DESK_ID}><ShellIcon name="desk" size={16} /><b>Desk</b></button>
  </header>;
  const owner = ownerOfPage(route.page);
  const root = isTabRoot(route);
  const back = backRoute(route);
  // Play is titled by the format being set up (#play/tag-team reads "Tag Team", not the page's "Quick Duel").
  const title = route.page === "playtest" && route.format ? formatTitle(route.format) : pageLabel(route.page);
  const phoneTitle = route.page === "fundamentals" ? "Exams" : title;
  return <header className="shell-top">
    {root
      ? <a className="shell-brand" href={serializeRoute({ page: "home" })} aria-label="Dojo Deckbuilder, Home" onClick={(event) => routeClick(event, () => onNavigate({ page: "home" }))}>{brand}</a>
      : <a className="shell-back" href={serializeRoute(back)} aria-label={`Back to ${pageLabel(back.page)}`} onClick={(event) => routeClick(event, () => onNavigate(back))}><ShellIcon name="back" /></a>}
    <div className="shell-title">
      {!root && <small>{OWNER_NAME[owner]}</small>}
      <b>{phoneTitle}</b>
    </div>
    <button type="button" className="shell-search" onClick={onSearch} aria-label="Search modes, cards and rules" aria-keyshortcuts="/ Control+K Meta+K" aria-haspopup="dialog"><ShellIcon name="search" /></button>
    {badge}
  </header>;
}
