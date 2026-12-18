// The Thumb Tabs bar, at every width (docs/design/nav-shell/plan.md, M3; desktop keeps it too, decision SN-10).
// Home · Story · PLAY · Cards · Desk: each page belongs to exactly one tab (app/shell/site-navigation.ts), filled on its
// own page and outlined on a deeper page it owns. The brand, search and the Field Agent badge live in the top bar.
import type { MouseEvent as ReactMouseEvent } from "react";
import { serializeRoute, topLevelRoute, type SiteRoute } from "./routing";
import { barCurrent, barTabs, type PlacePage } from "./site-navigation";
import { ShellIcon } from "./shell-icons";
import { TaskDot } from "../ui/task-dot";
import type { OpenTask } from "../today/open-tasks.ts";

export const DESK_ID = "shell-desk";

/** A plain click goes through the app's router; a modified click (new tab, new window) keeps the browser's own. */
export const routeClick = (event: ReactMouseEvent<HTMLAnchorElement>, go: () => void) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  go();
};

type Props = {
  route: SiteRoute;
  deskOpen: boolean;
  onNavigate: (route: SiteRoute) => void;
  onDesk: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** Whether a tab's page is still closed for this player. A closed tab is never drawn: its stand-in holds the slot. */
  sealed?: (page: PlacePage) => boolean;
  /** Open work under a key (`tab:<id>`), for the notification dot (app/today/open-tasks.ts). */
  dots?: (key: string) => readonly OpenTask[];
};

export function ShellBar({ route, deskOpen, onNavigate, onDesk, sealed = () => false, dots = () => [] }: Props) {
  const tabs = barTabs(sealed);
  return <nav className="shell-bar" aria-label="Main">
    <div className="shell-tabs">
      {tabs.map((tab) => {
        // A stand-in (a closed tab's slot) carries no dot: the work it would count is behind the closed tab.
        const inner = <><ShellIcon name={tab.icon} /><b>{tab.label}</b>{tab.icon === tab.id && <TaskDot tasks={dots(`tab:${tab.id}`)} />}</>;
        if (!tab.page) {
          const current = barCurrent(tabs, tab.id, route);
          return <button type="button" key={tab.id} className={`shell-tab shell-tab--${tab.id}`} onClick={onDesk} aria-haspopup="dialog" aria-expanded={deskOpen} aria-controls={DESK_ID} aria-current={deskOpen ? undefined : current}>{inner}</button>;
        }
        const target = topLevelRoute(tab.page);
        return <a key={tab.id} className={`shell-tab shell-tab--${tab.id}`} data-tab-page={tab.page} href={serializeRoute(target)} aria-current={barCurrent(tabs, tab.id, route)} onClick={(event) => routeClick(event, () => onNavigate(target))}>{inner}</a>;
      })}
    </div>
  </nav>;
}
