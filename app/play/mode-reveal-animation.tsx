// The animation when a mode is unsealed: the envelope drops, shakes and tears open under its stamp, then the mode's
// tile flies to the tab it now lives on. Reduced motion starts at the buttons.
import { useEffect, useRef, useState } from "react";
import { cardMotionDisabled } from "../cards/card-motion";
import { fighterPortraitUrl } from "../mat/fighter-art";
import { softFailure } from "../platform/soft-failure";
import { useShellHold } from "../shell/shell-busy-hooks";
import { PLACES, SHELL_TABS } from "../shell/site-navigation";
import { LAYER, TopLayer } from "../shell/top-layer";
import { trapTab } from "../ui/focus-trap";
import { playFoley } from "../ui/paper-foley";
import { revealAnnouncement, revealHome } from "./mode-reveal";
import { modeById, type ModeAccess } from "./mode-unlocks";
import "./mode-reveal.css";

/** The stages of one reveal, and how long each lasts with motion on (ms). */
type Stage = "drop" | "shake" | "tear" | "ready" | "fly";
const TIMING = { drop: 450, shake: 750, tear: 650, fly: 650 } as const;

const artOf = (id: string) => {
  const art = PLACES.find((place) => place.mode === id)?.art;
  return art ? fighterPortraitUrl(art) : null;
};

const vibrate = (pattern: number[]) => {
  try {
    if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
  } catch (error) {
    softFailure("reveal-vibrate", error);
  }
};

type StageProps = { queue: ModeAccess[]; onFile: (ids: string[]) => void; onGo: (id: string) => void; onDone: () => void };

/** The stage: one reveal at a time, in level order. */
export default function RevealStage({ queue, onFile, onGo, onDone }: StageProps) {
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
