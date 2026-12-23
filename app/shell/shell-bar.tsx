// The Thumb Tabs bar, at every width (docs/design/nav-shell/plan.md, M3; desktop keeps it too, decision SN-10).
// Home · Story · PLAY · Cards · Desk: each page belongs to exactly one tab (app/shell/site-navigation.ts), filled on its
// own page and outlined on a deeper page it owns. The brand, search and the Field Agent badge live in the top bar.
import { useState, type MouseEvent as ReactMouseEvent } from "react";
import { serializeRoute, topLevelRoute, type SiteRoute } from "./routing";
import { barCurrent, barTabs, type PlacePage } from "./site-navigation";
import { ShellIcon } from "./shell-icons";
import { TaskDot } from "../ui/task-dot";
import type { OpenTask } from "../today/open-tasks.ts";
import { pageScroll, scrollPageTo } from "../ui/page-scroll";
import { paperScrollBehavior } from "../ui/paper-toast-context";
import { tabTap } from "./tab-tap";
import { useKeyboardOpen } from "./keyboard-open";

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
  /** Booster Tickets waiting, counted on the tab that owns the Collection (design study W1-26). */
  packs?: { tab: string; count: number };
};

/** The tab drawn in ember (`.shell-tab--play`, shell.css): its dot takes the on-action treatment so it still shows. */
const EMBER_TAB = "play";

/** Said once each time a tab tap scrolls back up; the trailing space makes a repeat a new message for screen readers. */
const BACK_TO_TOP = "Back to the top";

/** A tab tap (app/shell/tab-tap.ts) and what it says. On phones it replaces the Top button on every page a tab owns. */
function useTabTap(onNavigate: (route: SiteRoute) => void) {
  const [announcement, setAnnouncement] = useState("");
  const tapTab = (target: SiteRoute, current: boolean) => {
    if (tabTap(current, pageScroll().top) === "go") { onNavigate(target); return; }
    scrollPageTo(0, paperScrollBehavior());
    setAnnouncement((said) => (said === BACK_TO_TOP ? `${BACK_TO_TOP} ` : BACK_TO_TOP));
  };
  return { tapTab, announcement };
}

export function ShellBar({ route, deskOpen, onNavigate, onDesk, sealed = () => false, dots = () => [], packs }: Props) {
  const tabs = barTabs(sealed);
  const { tapTab, announcement } = useTabTap(onNavigate);
  // While the on-screen keyboard is up the bar steps aside (app/shell/keyboard-open.ts); its space stays reserved.
  const keyboard = useKeyboardOpen();
  return <nav className="shell-bar" aria-label="Main" data-keyboard={keyboard || undefined}>
    <div className="shell-tabs">
      {tabs.map((tab) => {
        // A stand-in (a closed tab's slot) carries no dot: the work it would count is behind the closed tab.
        // The dot sits in the tab's own top corner (one rule for every tab, portrait and sideways), clear of the icon and the
        // label; its words stay inside the tab, so its accessible name still counts the work (design study W1-26, Dec 18).
        const count = packs && packs.count > 0 && tab.icon === tab.id && tab.id === packs.tab ? packs.count : 0;
        const inner = <><span className="shell-tab-icon"><ShellIcon name={tab.icon} />{count > 0 && <PackCount count={count} />}</span><b>{tab.label}</b>{tab.icon === tab.id && <TaskDot tasks={dots(`tab:${tab.id}`)} className={tab.id === EMBER_TAB ? "task-dot--on-action" : undefined} />}</>;
        if (!tab.page) {
          const current = barCurrent(tabs, tab.id, route);
          return <button type="button" key={tab.id} className={`shell-tab shell-tab--${tab.id}`} onClick={onDesk} aria-haspopup="dialog" aria-expanded={deskOpen} aria-controls={DESK_ID} aria-current={deskOpen ? undefined : current}>{inner}</button>;
        }
        const target = topLevelRoute(tab.page);
        return <a key={tab.id} className={`shell-tab shell-tab--${tab.id}`} data-tab-page={tab.page} href={serializeRoute(target)} aria-current={barCurrent(tabs, tab.id, route)} onClick={(event) => routeClick(event, () => tapTab(target, Boolean(barCurrent(tabs, tab.id, route))))}>{inner}</a>;
      })}
    </div>
    <span className="sr-only" aria-live="polite">{announcement}</span>
  </nav>;
}

/** Packs to open, as a brass count on the icon: lasting state, not a task, so it never pulses and is not ember. */
function PackCount({ count }: { count: number }) {
  return <span className="shell-tab-count"><span aria-hidden="true">{count > 99 ? "99+" : count}</span><span className="sr-only">{` (${count} ${count === 1 ? "pack" : "packs"} to open)`}</span></span>;
}
