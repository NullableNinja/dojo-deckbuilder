// Mode unlocks on screen (app/play/mode-unlocks.ts has the rules): the friendly page a closed mode shows to a direct link
// instead of a dead end, and the route wrapper that notes each mode the
// player opens so it stays open for them. Presentation only.
import { useEffect, useMemo, type ReactNode } from "react";
import { careerStore, collectionActive, economy, type CareerSnapshot } from "../career/career";
import { useCareer } from "../career/use-career";
import { LevelMeter } from "../career/level-meter";
import { modeAccess, modeById, modeOfPlayCard, modeOfRoute, type ModeAccess, type ModeInfo } from "./mode-unlocks";
import { navigate, type SiteRoute } from "../shell/routing";
import "./mode-gate.css";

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
 *  opens from a direct link: a bookmark or an old link. It says so kindly: you found it early, it is on its way, and
 *  when it opens it will be revealed on Home. It names the level, but nothing else that level brings. */
function LockedMode({ access }: { access: ModeAccess }) {
  const career = useCareer();
  const state = career.state;
  const target = economy.levels.find((entry) => entry.level === access.level);
  const left = target && state ? Math.max(0, target.meritTotal - state.merit) : null;
  const rounds = economy.packs.earnRules.eligibility.minimumCompletedRounds;
  return <main className="page-shell shell mode-gate" aria-labelledby="mode-gate-title">
    <section className="mode-gate-card">
      <span className="mode-gate-stamp" aria-hidden="true">Early</span>
      <span className="eyebrow">You found this one early</span>
      <h1 id="mode-gate-title">{access.mode.name}</h1>
      <p className="mode-gate-pitch">{access.mode.pitch}</p>
      {access.mode.id === "kata" && <p>One-turn sample: Steve has 6 HP and guards High and Low. Which zone lets both of your attacks get through?</p>}
      <p className="mode-gate-where">It opens at Clearance Level {access.level}{left !== null && left > 0 ? `, ${left.toLocaleString()} more Merit toward your level` : ""}. Play a Quick Duel by hand in My Collection and complete at least {rounds} rounds to earn full level credit for eligible match pay. The mode appears on Home when it opens.</p>
      {state && <LevelMeter state={state} meritHelp="row" />}
      <div className="mode-gate-actions">
        {access.mode.id === "kata" && <button type="button" className="button ghost" onClick={() => navigate({ page: "fundamentals" })}>Train in The Fundamentals</button>}
        <button type="button" className="button primary" onClick={() => navigate({ page: "playtest" })}>Play Quick Duel <span aria-hidden="true">→</span></button>
        <button type="button" className="button ghost" onClick={() => navigate({ page: "campaigns", story: {} })}>Story Mode</button>
        <button type="button" className="button ghost" onClick={() => navigate({ page: "fieldtest" })}>The Corporate Ladder</button>
      </div>
    </section>
  </main>;
}
