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
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useCareer } from "../career/use-career";
import { fighterPortraitUrl } from "../mat/fighter-art";
import { cardMotionDisabled } from "../cards/card-motion";
import { trapTab } from "../ui/focus-trap";
import { modeAccessFor } from "./mode-gate";
import { MODES, modeById, modeOfRoute, type ModeAccess } from "./mode-unlocks";
import { markGreeted, markRevealed, parseRevealRecord, pendingReveals, REVEAL_KEY, REVEAL_RECORD, revealAnnouncement, revealHome, revealMayStart, revealStore, settleRecord, welcomeWords, type RevealRecord } from "./mode-reveal";
import { playFoley } from "../ui/paper-foley";
import type { ToastInput } from "../ui/paper-toast-context";
import { onSaveChange, saveStorage } from "../platform/save-store";
import { shellBusyReason, subscribeShellBusy } from "../shell/shell-busy";
import { useShellHold } from "../shell/shell-busy-hooks";
import { PLACES, SHELL_TABS, placeRoute } from "../shell/site-navigation";
import type { SiteRoute } from "../shell/routing";
import "./mode-reveal.css";
import { LAYER, TopLayer } from "../shell/top-layer";
import { softFailure } from "../platform/soft-failure.ts";

const readRecord = () => { try { return parseRevealRecord(saveStorage.getItem(REVEAL_KEY)); } catch { /* storage blocked or the record unreadable: use the fallback */ return null; } };
const writeRecord = (record: RevealRecord) => {
  revealStore.set(record);
  try { saveStorage.setItem(REVEAL_KEY, JSON.stringify(record)); } catch { /* storage blocked: kept for this visit */ }
};

/** The record the rest of the shell reads (the bar, the Desk, search): null until the mount has read it. */
export const useRevealRecord = () => useSyncExternalStore(revealStore.subscribe, revealStore.get, revealStore.get);

/** How long the shell must stay quiet before a reveal starts, so it never lands on top of a closing sheet. */
const QUIET_BEAT = 700;
/** The stages of one reveal, and how long each lasts with motion on (ms). */
type Stage = "drop" | "shake" | "tear" | "ready" | "fly";
const TIMING = { drop: 450, shake: 750, tear: 650, fly: 650 } as const;

const placeOfMode = (id: string) => PLACES.find((place) => place.mode === id) ?? null;
const artOf = (id: string) => { const art = placeOfMode(id)?.art; return art ? fighterPortraitUrl(art) : null; };
const routeOf = (id: string): SiteRoute => { const place = placeOfMode(id); return place ? placeRoute(place) : { page: "home" }; };
const vibrate = (pattern: number[]) => { try { if (typeof navigator.vibrate === "function") navigator.vibrate(pattern); } catch (error) { softFailure("reveal-vibrate", error); /* not offered */ } };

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
  if (!showing?.length) return null;
  return <RevealStage queue={showing} onFile={file} onGo={(id) => { setShowing(null); onNavigate(routeOf(id)); }} onDone={() => setShowing(null)} />;
}

/** Every mode open now counts as revealed (another copy already revealed them). */
const markQuiet = (record: RevealRecord, access: readonly ModeAccess[]): RevealRecord =>
  ({ ...record, revealed: [...new Set([...record.revealed, ...access.filter((entry) => entry.open).map((entry) => entry.mode.id)])] });

type StageProps = { queue: ModeAccess[]; onFile: (ids: string[]) => void; onGo: (id: string) => void; onDone: () => void };

/** The stage: one reveal at a time, in level order. */
function RevealStage({ queue, onFile, onGo, onDone }: StageProps) {
  useShellHold("reveal");
  const still = cardMotionDisabled();
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<Stage>(still ? "ready" : "drop");
  const [said, setSaid] = useState("");
  const paperRef = useRef<HTMLElement>(null);
  const tileRef = useRef<HTMLDivElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(typeof document !== "undefined" ? document.activeElement as HTMLElement | null : null);
  const entry = queue[index];
  const left = queue.length - index - 1;
  const art = artOf(entry.mode.id);

  // The sequence: drop, shake, tear (with the stamp), then the buttons. Reduced motion starts at the buttons.
  useEffect(() => {
    setSaid(revealAnnouncement(entry.mode.name));
    if (still) { setStage("ready"); return; }
    setStage("drop");
    playFoley("tape", .7);
    const timers = [
      window.setTimeout(() => setStage("shake"), TIMING.drop),
      window.setTimeout(() => { setStage("tear"); playFoley("rip"); playFoley("stamp", 1, .18); vibrate([18, 40, 30]); }, TIMING.drop + TIMING.shake),
      window.setTimeout(() => setStage("ready"), TIMING.drop + TIMING.shake + TIMING.tear),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  // Focus enters the card at once (so Escape and Tab work during the show), then moves to Go when it is ready.
  useEffect(() => { paperRef.current?.focus({ preventScroll: true }); }, [index]);
  useEffect(() => { if (stage === "ready") goRef.current?.focus({ preventScroll: true }); }, [stage]);

  /** Back to where focus was before the reveal, or the tile's new home. */
  const restoreFocus = (home: HTMLElement | null) => {
    const opener = openerRef.current;
    const target = opener && opener !== document.body && opener.isConnected ? opener : home;
    target?.focus?.({ preventScroll: true });
  };

  /** Later: file this one, send the tile home (it appears there as it lands), then the next or close. */
  const later = async (all = false) => {
    if (stage === "fly") return;
    const ids = all ? queue.slice(index).map((item) => item.mode.id) : [entry.mode.id];
    const home = homeTab(entry.mode.id);
    if (!still && home && tileRef.current) {
      setStage("fly");
      playFoley("whoosh", .8);
      await flyTo(tileRef.current, home);
    }
    onFile(ids);
    glow(all ? ids.map(homeTab) : [homeTab(entry.mode.id)], still);
    // The next tile starts taped shut: reset the stage in the same render, so it never mounts torn.
    if (!all && left > 0) { setStage(still ? "ready" : "drop"); setIndex(index + 1); return; }
    onDone();
    restoreFocus(home);
  };
  const go = () => { onFile([entry.mode.id]); onGo(entry.mode.id); };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); void later(); }
    if (event.key === "Tab") trapTab(event, paperRef.current);
  };

  const torn = stage === "tear" || stage === "ready" || stage === "fly";
  return <TopLayer rank={LAYER.unlock}><div className={`mode-reveal is-${stage}${still ? " is-still" : ""}`} role="dialog" aria-modal="true" aria-labelledby="mode-reveal-title" aria-describedby="mode-reveal-pitch" onKeyDown={onKeyDown}>
    <p className="sr-only" role="status" aria-live="polite">{said}</p>
    <section ref={paperRef} className="mode-reveal-paper" key={entry.mode.id} tabIndex={-1}>
      <span className="eyebrow mode-reveal-eyebrow">{still ? `New: ${entry.mode.name}` : "Cleared for duty"}{queue.length > 1 ? ` · ${index + 1} of ${queue.length}` : ""}</span>
      {!still && <div ref={tileRef} className={`mode-reveal-tile${torn ? " is-torn" : ""}`} aria-hidden="true">
        <span className="mode-reveal-tile-art">{art ? <img src={art} alt="" /> : null}</span>
        <b className="mode-reveal-tile-name">{entry.mode.name}</b>
        <span className="mode-reveal-tape mode-reveal-tape--a"><i /><i /></span>
        <span className="mode-reveal-tape mode-reveal-tape--b"><i /><i /></span>
        <span className="mode-reveal-stamp">Cleared</span>
      </div>}
      <h2 id="mode-reveal-title">{entry.mode.name}</h2>
      <p id="mode-reveal-pitch" className="mode-reveal-pitch">{entry.mode.pitch}</p>
      <div className="mode-reveal-actions">
        <button ref={goRef} type="button" className="button primary" disabled={stage === "fly"} onClick={go}>{torn || still ? `Go to ${entry.mode.name}` : "Open it"} <span aria-hidden="true">→</span></button>
        <button type="button" className="button ghost" disabled={stage === "fly"} onClick={() => void later()}>Later</button>
        {left > 0 && <button type="button" className="text-link mode-reveal-skip" disabled={stage === "fly"} onClick={() => void later(true)}>Skip all ({left + 1})</button>}
      </div>
    </section>
  </div></TopLayer>;
}

/** The bar tab (or the Desk tab) the mode lands on, as drawn now. */
function homeTab(modeId: string): HTMLElement | null {
  const id = revealHome(SHELL_TABS, modeById(modeId)?.pages ?? []);
  const shown = (element: Element | null): element is HTMLElement => element instanceof HTMLElement && element.getClientRects().length > 0;
  const tab = document.querySelector(`.shell-tab--${id}`);
  if (shown(tab)) return tab;
  const desk = document.querySelector(".shell-tab--desk");
  return shown(desk) ? desk : null;
}

/** The tile shrinks and flies onto its tab. Resolves when it lands (or at once if animation is unavailable). */
async function flyTo(tile: HTMLElement, home: HTMLElement) {
  const from = tile.getBoundingClientRect();
  const to = home.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = Math.max(.08, Math.min(to.width / from.width, to.height / from.height));
  if (typeof tile.animate !== "function") return;
  const flight = tile.animate([
    { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1 },
    { transform: `translate(${dx * .55}px, ${dy * .35 - 40}px) scale(${(1 + scale) / 2}) rotate(-8deg)`, opacity: 1, offset: .5 },
    { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(4deg)`, opacity: .15 },
  ], { duration: TIMING.fly, easing: "cubic-bezier(.45, 0, .25, 1)", fill: "forwards" });
  try { await flight.finished; } catch (error) { softFailure("reveal-flight", error); /* cancelled: land anyway */ }
}

/** The tab the tile landed on lights up for a moment (a steady ring under reduced motion). */
function glow(homes: (HTMLElement | null)[], still: boolean) {
  // The tab can re-render as the mode appears (Learn becomes Cards), so find it again after React has drawn it.
  window.requestAnimationFrame(() => {
    for (const home of new Set(homes)) {
      const id = [...(home?.classList ?? [])].find((name) => name.startsWith("shell-tab--"));
      const tab = id ? document.querySelector<HTMLElement>(`.${id}`) : null;
      if (!tab) continue;
      tab.classList.add(still ? "is-revealed-still" : "is-revealed");
      window.setTimeout(() => tab.classList.remove("is-revealed", "is-revealed-still"), 1800);
    }
  });
}
