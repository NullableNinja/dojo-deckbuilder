// Settings on a phone held upright, as one screen (app/ui/pf-screen.tsx, app-feel A). The "saved" strip and the four
// folder tabs stay above it; the open tab's rows scroll in the screen's body, so the page itself never scrolls. There
// is no action row: each row opens its own sheet. A sheet opens over the screen, so closing it (or Back) finds the rows
// where they were; each tab starts at its top. Wider screens keep the page's flow, in the same tree.
import type { ReactNode } from "react";
import { PfScreen } from "../ui/pf-screen";
import "./settings-screen.css";

/**
 * One tree in both layouts: off a screen PfScreen passes through (display: contents), so turning the phone keeps an
 * open row's sheet and a half-typed transfer code. A new tab is a new screen, at its top.
 */
export function SettingsScreen({ tab, children }: { tab: string; children: ReactNode }) {
  return <PfScreen key={tab} className="settings-screen">{children}</PfScreen>;
}
