// Settings on a phone held upright, as one screen (app/ui/pf-screen.tsx, app-feel A). The "saved" strip and the four
// folder tabs stay above it; the open tab's rows scroll in the screen's body, so the page itself never scrolls. There
// is no action row: each row opens its own sheet. A sheet opens over the screen, so closing it (or Back) finds the rows
// where they were; each tab starts at its top. Wider screens keep the page's flow.
import type { ReactNode } from "react";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import "./settings-screen.css";

export function SettingsScreen({ tab, children }: { tab: string; children: ReactNode }) {
  if (!usePfScreen()) return <>{children}</>;
  return <PfScreen key={tab} className="settings-screen">{children}</PfScreen>;
}
