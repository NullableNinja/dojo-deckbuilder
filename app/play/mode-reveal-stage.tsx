// The unlock reveal on screen (the owner, Dec 12: "a reveal when it unlocks and it can be a happy surprise"). The
// bookkeeping is app/play/mode-reveal.ts; this is the stage.
//
//   1. A level-up opens a mode. Nothing shows until the player is on Home with nothing else up (no match, tour, pack
//      opening or dialog: app/shell/shell-busy.ts), so it plays right after the level-up celebration when that was on Home.
//   2. The mode's tile drops in centre stage, taped shut. It shakes, the tape tears, a brass CLEARED stamp lands.
//   3. Go opens the mode. Later (or Escape) sends the tile flying to its home, the bar tab or the Desk tab, which
//      lights up as it lands: the mode only appears there now. Several reveals queue; Skip all files the rest at once.
//   Reduced motion: no drop, shake, tear or flight; a calm card "New: <mode>" with Go and Later.
//   Screen readers: one polite announcement per reveal; the card is a labelled modal dialog with focus kept inside.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useCareer } from "../career/use-career";
import { modeAccessFor } from "./mode-gate";
import { MODES, modeOfRoute, type ModeAccess } from "./mode-unlocks";
import { markGreeted, markRevealed, parseRevealRecord, pendingReveals, REVEAL_KEY, REVEAL_RECORD, revealMayStart, revealStore, settleRecord, welcomeWords, type RevealRecord } from "./mode-reveal";
import type { ToastInput } from "../ui/paper-toast-context";
import { onSaveChange, saveStorage } from "../platform/save-store";
import { shellBusyReason, subscribeShellBusy } from "../shell/shell-busy";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { PLACES, placeRoute } from "../shell/site-navigation";
import type { SiteRoute } from "../shell/routing";

// Only a newly unlocked mode needs the animated artwork, focus trap, and modal styles.
const RevealStage = lazyWithRetry(() => import("./mode-reveal-animation"));

const readRecord = () => { try { return parseRevealRecord(saveStorage.getItem(REVEAL_KEY)); } catch { /* storage blocked or the record unreadable: use the fallback */ return null; } };
const writeRecord = (record: RevealRecord) => {
  revealStore.set(record);
  try { saveStorage.setItem(REVEAL_KEY, JSON.stringify(record)); } catch { /* storage blocked: kept for this visit */ }
};

/** The record the rest of the shell reads (the bar, the Desk, search): null until the mount has read it. */
export const useRevealRecord = () => useSyncExternalStore(revealStore.subscribe, revealStore.get, revealStore.get);

/** How long the shell must stay quiet before a reveal starts, so it never lands on top of a closing sheet. */
const QUIET_BEAT = 700;

const placeOfMode = (id: string) => PLACES.find((place) => place.mode === id) ?? null;
const routeOf = (id: string): SiteRoute => { const place = placeOfMode(id); return place ? placeRoute(place) : { page: "home" }; };

/** Every mode's access for this career, for the reveal's bookkeeping. */
function useModeAccessList(): ModeAccess[] {
  const career = useCareer();
  return useMemo(() => { const of = modeAccessFor(career); return MODES.map((mode) => of.forMode(mode.id)).filter((entry): entry is ModeAccess => entry !== null); }, [career]);
}

/** How many reveals are still owed, or null until the record has been read. Another Home moment (the reprint note,
 *  app/cards/reprinted-cards.tsx) waits for 0, so the reveal always goes first and the two never show at once. */
export function useRevealsOwed(): number | null {
  const record = useRevealRecord();
  const access = useModeAccessList();
  return record ? pendingReveals(access, record).length : null;
}

export function ModeRevealMount({ route, onNavigate, onToast }: { route: SiteRoute; onNavigate: (route: SiteRoute) => void; onToast: (toast: ToastInput) => void }) {
  const career = useCareer();
  const record = useRevealRecord();
  const access = useModeAccessList();
  const ready = career.status === "career" && Boolean(career.state);

  // Settle the record: seed it on first run, add quietly opened modes, and take another copy's record (a save file,
  // the cloud) when it arrives. A career merged in from another copy opens its modes quietly: they were revealed there.
  useEffect(() => {
    if (!ready) return;
    const stored = readRecord();
    const base = career.changedBy === "import" && stored ? markQuiet(stored, access) : stored;
    const settled = settleRecord(access, base);
    if (!stored || settled !== stored || JSON.stringify(settled) !== JSON.stringify(stored)) writeRecord(settled);
    else if (revealStore.get() === null) revealStore.set(settled);
  }, [ready, access, career.changedBy]);
  useEffect(() => onSaveChange((change) => { if (change.name === REVEAL_RECORD) { const next = readRecord(); if (next) revealStore.set(next); } }), []);

  const queue = useMemo(() => (ready && record ? pendingReveals(access, record) : []), [ready, record, access]);
  const [showing, setShowing] = useState<ModeAccess[] | null>(null);

  // Start when Home has been quiet for a beat, in view, and something is owed. Keyed on the modes owed, not the list
  // object: the career ticks often, and a new list each tick must not restart the wait.
  const onHome = route.page === "home";
  const owed = queue.map((entry) => entry.mode.id).join(" ");
  const queueRef = useRef(queue);
  queueRef.current = queue;
  useEffect(() => {
    if (showing || !owed || !onHome) return;
    let quietSince: number | null = null;
    const check = () => {
      const quiet = revealMayStart({ onHome: true, visible: document.visibilityState === "visible", busy: shellBusyReason(document) });
      if (!quiet) { quietSince = null; return; }
      quietSince ??= performance.now();
      if (performance.now() - quietSince >= QUIET_BEAT) setShowing(queueRef.current);
    };
    check();
    const poll = window.setInterval(check, 200);
    const stop = subscribeShellBusy(check);
    return () => { window.clearInterval(poll); stop(); };
  }, [showing, owed, onHome]);

  // A revealed mode's first visit says hello, once.
  useEffect(() => {
    if (!record?.greet.length) return;
    const mode = modeOfRoute(route);
    if (!mode || !record.greet.includes(mode.id)) return;
    writeRecord(markGreeted(record, mode.id));
    onToast({ kind: "stamp", ...welcomeWords(mode.name), message: mode.pitch, duration: 4200 });
  }, [route, record, onToast]);

  const file = useCallback((ids: string[]) => { const now = revealStore.get(); if (now) writeRecord(markRevealed(now, ids)); }, []);
  if (!onHome || !showing?.length) return null;
  return <Suspense fallback={null}><RevealStage queue={showing} onFile={file} onGo={(id) => { setShowing(null); onNavigate(routeOf(id)); }} onDone={() => setShowing(null)} /></Suspense>;
}

/** Every mode open now counts as revealed (another copy already revealed them). */
const markQuiet = (record: RevealRecord, access: readonly ModeAccess[]): RevealRecord =>
  ({ ...record, revealed: [...new Set([...record.revealed, ...access.filter((entry) => entry.open).map((entry) => entry.mode.id)])] });
