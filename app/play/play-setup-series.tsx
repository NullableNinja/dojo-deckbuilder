// Boss Blitz's tabs on the #play desk (decision M5): "Your ladder" (pick a team of three; random Bosses) and "Cases"
// (Department Case Files, a series of set ladders; app/play/cases-page.tsx, loaded on first open). The Cases tab has its
// own address, #play/boss-blitz/cases, and the old #cases lands on it. "Preview" (Try the new Bosses) opens the Boss
// rules revision 2 pilot ladder (app/play/boss-preview-panel.tsx).
import { Suspense, useRef, type KeyboardEvent, type ReactNode } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import type { PlaySeriesTab } from "./play-formats";
import "./play-setup-steps.css";

const CasesPanel = lazyWithRetry(() => import("./cases-page"));
const BossPreviewPanel = lazyWithRetry(() => import("./boss-preview-panel"));

/** "preview": Boss rules revision 2's pilot ladder (app/play/boss-preview-panel.tsx), a tab without an address of its own. */
export type BossTab = "ladder" | PlaySeriesTab | "preview";
const TABS: { id: BossTab; label: string; hint: string }[] = [
  { id: "ladder", label: "Your ladder", hint: "Pick a team; random Bosses" },
  { id: "cases", label: "Cases", hint: "Four set ladders to close" },
  { id: "preview", label: "Preview", hint: "Try the new Bosses" },
];

/** The two tabs over their panel. `phone`: the tabs sit above the phone's match ticket (app/play/play-phone.tsx). */
export function BossSeriesTabs({ tab, onTab, children, phone = false }: { tab: BossTab; onTab: (tab: BossTab) => void; children: ReactNode; phone?: boolean }) {
  const list = useRef<HTMLDivElement>(null);
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const index = TABS.findIndex((entry) => entry.id === tab);
    const next = event.key === "Home" ? TABS[0] : event.key === "End" ? TABS[TABS.length - 1] : TABS[(index + step + TABS.length) % TABS.length];
    onTab(next.id);
    list.current?.querySelector<HTMLButtonElement>(`#boss-tab-${next.id}`)?.focus();
  };
  return <div className={`boss-series${phone ? " boss-series--phone" : ""}`}>
    <div className="boss-series__tabs" role="tablist" aria-label="Boss Blitz" ref={list} onKeyDown={move}>
      {TABS.map((entry) => <button type="button" role="tab" key={entry.id} id={`boss-tab-${entry.id}`} aria-selected={entry.id === tab} aria-controls={`boss-panel-${entry.id}`} tabIndex={entry.id === tab ? 0 : -1} onClick={() => onTab(entry.id)}>
        <b>{entry.label}</b><small>{entry.hint}</small>
      </button>)}
    </div>
    <div className="boss-series__panel" role="tabpanel" id={`boss-panel-${tab}`} aria-labelledby={`boss-tab-${tab}`}>
      {tab === "cases" ? <Suspense fallback={<p className="boss-series__loading" aria-live="polite">Opening the cabinet…</p>}><CasesPanel /></Suspense>
        : tab === "preview" ? <Suspense fallback={<p className="boss-series__loading" aria-live="polite">Fetching the memo…</p>}><BossPreviewPanel /></Suspense> : children}
    </div>
  </div>;
}
