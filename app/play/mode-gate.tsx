// Mode unlocks on screen (app/play/mode-unlocks.ts has the rules): the friendly page a closed mode shows to a direct link
// instead of a dead end, and the route wrapper that notes each mode the
// player opens so it stays open for them. Presentation only.
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { careerStore, collectionActive, economy, type CareerSnapshot } from "../career/career";
import { useCareer } from "../career/use-career";
import "../career/level-meter.css";
import { Term } from "../ui/term-lazy";
import { modeAccess, modeById, modeOfPlayCard, modeOfRoute, type ModeAccess, type ModeInfo } from "./mode-unlocks";
import { navigate, type SiteRoute } from "../shell/routing";
import { useFirstPackEntry } from "../collection/first-pack-entry";
import "./mode-gate.css";
import { formatAmount } from "../ui/amount";

/** Access to every mode for a career snapshot; with no career in use, every mode is open. */
export function modeAccessFor(snapshot: CareerSnapshot) {
  const state = snapshot.state;
  const everything = economy.unlockEverything || !collectionActive(snapshot);
  const facts = { level: economy.levelOf(state), used: new Set(state?.modesUsed ?? []), everything, unlockLevel: economy.modeUnlockLevel };
  const of = (mode: ModeInfo | null): ModeAccess | null => (mode ? modeAccess(mode, facts) : null);
  return {
    forMode: (id: string) => of(modeById(id)),
    forRoute: (route: SiteRoute) => of(modeOfRoute(route)),
    /** A navigation item's page (its whole mode: "cards" is the Library browser). */
    forPage: (page: string) => of(modeOfRoute({ page } as SiteRoute)),
    forPlayCard: (id: string) => of(modeOfPlayCard(id)),
  };
}

/** Access to every mode for the career on this device, kept current as the career changes. */
export function useModeAccess() {
  const career = useCareer();
  return useMemo(() => modeAccessFor(career), [career]);
}

/** Whether this player can open a mode now (true for a mode the track does not gate), so links can skip a sealed page. */
export function modeIsOpen(id: string, snapshot: CareerSnapshot = careerStore.get()) {
  return modeAccessFor(snapshot).forMode(id)?.open ?? true;
}

/** The Clearance Level at which this player can open Booster packs (the Collection's Pack Counter), or null when they can now. */
export function packsLockedAt(snapshot: CareerSnapshot = careerStore.get()) {
  const counter = modeAccessFor(snapshot).forMode("collection");
  return counter && !counter.open ? counter.level : null;
}

/** Wraps a page: a locked mode shows its gate; an open one is noted as played, so it stays open for good. */
export function ModeGate({ route, children }: { route: SiteRoute; children: ReactNode }) {
  const access = useModeAccess().forRoute(route);
  const playable = access?.open && access.reason !== "everything" && access.reason !== "played";
  useEffect(() => { if (playable && access) careerStore.noteModesUsed([access.mode.id]); }, [playable, access?.mode.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (access && !access.open) return <LockedMode access={access} />;
  return <>{children}</>;
}

/** The gate page. Closed modes are never browsed to (the Desk, the bar, search and Home leave them out), so this only
 *  opens from a direct link: a bookmark or an old link. It says so kindly in three lines (design study W1-17): when it
 *  opens, one meter toward that level, and what to play meanwhile. The rules of what counts live in the Merit term
 *  slip. It names the level, but nothing else that level brings, and the mode appears on Home when it opens. */
function LockedMode({ access }: { access: ModeAccess }) {
  const career = useCareer();
  const state = career.state;
  // The Pack Counter's own gate also opens a new career's first pack (content/packs.json boosterRules.firstPack), at
  // every width; once it is opened, focus goes to the gate's main button.
  const card = useRef<HTMLElement>(null);
  // Only the Pack Counter's gate asks, so no other gate (Kata, the Ladder…) prefetches the opener.
  const packCounterGate = access.mode.id === modeOfRoute({ page: "collection", tab: "packs" })?.id;
  const firstPack = useFirstPackEntry(() => card.current?.querySelector<HTMLElement>(".mode-gate-actions .button.primary") ?? null, { enabled: packCounterGate });
  const packGate = firstPack.offered;
  const target = economy.levels.find((entry) => entry.level === access.level)?.meritTotal ?? 0;
  const merit = Math.min(state?.merit ?? 0, target);
  const pct = target > 0 ? Math.round((merit / target) * 100) : 100;
  return <main className="page-shell shell mode-gate" aria-labelledby="mode-gate-title">
    <section className="mode-gate-card" ref={card}>
      <span className="mode-gate-stamp" aria-hidden="true">Early</span>
      <span className="eyebrow">You found this one early</span>
      <h1 id="mode-gate-title">{access.mode.name}</h1>
      <p className="mode-gate-pitch">{access.mode.pitch}</p>
      {access.mode.id === "kata" && <p>One-turn sample: Steve has 6 HP and guards High and Low. Which zone lets both of your attacks get through?</p>}
      <p className="mode-gate-where"><b>Opens at Level {access.level}.</b> The mode appears on Home when it opens.</p>
      {state && target > 0 && <div className="level-meter is-compact">
        <div className="level-meter-head"><span><Term id="merit">{formatAmount(merit)} / {formatAmount(target)} Merit to Level {access.level}</Term></span></div>
        <div className="level-meter-bar" role="progressbar" aria-label={`Merit toward Level ${access.level}`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={merit} aria-valuetext={`${pct} per cent of the way to Level ${access.level}`}><i className="level-meter-fill" style={{ width: `${pct}%` }} /></div>
      </div>}
      {packGate && <p className="mode-gate-where"><b>Your first pack is ready.</b> Open it now; the rest of the counter opens at Level {access.level}.</p>}
      <div className="mode-gate-actions">
        {packGate && <button type="button" className="button primary" onClick={firstPack.open}>Open your pack <span aria-hidden="true">→</span></button>}
        <button type="button" className={`button ${packGate ? "ghost" : "primary"}`} onClick={() => navigate({ page: "playtest" })}>Play Quick Duel <span aria-hidden="true">→</span></button>
        {access.mode.id === "kata" && <button type="button" className="button ghost" onClick={() => navigate({ page: "fundamentals" })}>Train in The Fundamentals</button>}
        <button type="button" className="button ghost" onClick={() => navigate({ page: "campaigns", story: {} })}>Story Mode</button>
        <button type="button" className="button ghost" onClick={() => navigate({ page: "fieldtest" })}>The Corporate Ladder</button>
      </div>
    </section>
    {firstPack.opener}
  </main>;
}
