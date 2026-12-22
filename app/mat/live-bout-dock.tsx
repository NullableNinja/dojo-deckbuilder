// The live bout pop-up (docs/auto-battle-reel-plan.md §1, §3.4–3.10): a bout handed to Auto plays on above every page in
// the Corporate Ladder's reel stage, live. Open, it is a non-modal dialog region (the page behind stays usable, nothing
// is trapped); Escape or [–] makes it a chip docked above the bottom bar. Take over and Watch on the mat hand the same
// session back to the mat; when the bout ends it turns to its result face ("Your fighter finished the bout"), filed
// once. It reads the one live bout (app/mat/live-bout.ts) and draws; it never plays a move of its own.
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { AUTO_SPEEDS, autoTape } from "./auto-battle-controls.ts";
import { AUTO_FINISHED_EVENT, LIVE_RETURN_EVENT, readFinishedAway, reelSaveWaiting, unattendedSaveWaiting } from "./auto-finished.ts";
import { finishedFacts, reelable } from "./auto-finished-facts.ts";
import { AutoFinishedCard, AutoReelLayer, FINISHED_WORDS, openFinishedResult } from "./auto-finished-card";
import { confirmSavedMatchReplacement } from "../today/event-handoff";
import { CURRENT_RULES, finishSavedDuel } from "./auto-runner.ts";
import { BEAT_MS, captionFor, posesFor } from "./bout-reel.ts";
import { BoutReel, ReelPayoff } from "./bout-reel-stage";
import { autoBattleScene } from "./auto-battle-scenes";
import { fighterIllustrationUrl } from "../cards/card-art";
import { cardMotionDisabled } from "../cards/card-motion";
import { sessionCardName, type CardNameSource } from "./session-card-name.ts";
import { healthTierWord } from "../ui/hp-words.ts";
import { LIVE_WORDS, liveBout, type LiveSnapshot } from "./live-bout.ts";
import { HOST_MOVED_EVENT, liveBoutHost } from "./live-bout-host.ts";
import { chipLine, chipName, type StageFighter } from "./live-reel.ts";
import { playFoley } from "../ui/paper-foley";
import { navigate } from "../shell/routing";
import { dropReelMark, readDuelSave } from "./duel-save.ts";
import type { SavedSession } from "./engine-session.ts";
import "./bout-reel-dialog.css";
import "./live-bout.css";
import "./live-bout-scene.css";
import { haptic } from "../ui/haptics.ts";
import { payoffSentence } from "../career/reel-payoff-model.ts";
import { filedPayoff } from "./reel-payoff";

/** The hit lands this far through a strike, as in the modal reel. */
const IMPACT = 0.45;

/**
 * A short buzz when the bout ends: a guarded extra, never the only signal, and never with reduced motion or before the
 * player has touched the page (the browser refuses it then, and says so in the console).
 */
function buzz() {
  if (cardMotionDisabled() || typeof navigator === "undefined") return;
  if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === false) return;
  haptic(18);
}

/** Done hands focus back to the page: its main heading, made focusable for the moment if it is not. */
function focusPageHeading() {
  const heading = document.querySelector<HTMLElement>(".view-stage h1");
  if (!heading) return;
  if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
}

function readDuel(): { saved: SavedSession; raw: string } | null {
  const raw = readDuelSave();
  if (raw === null) return null;
  try { return { saved: JSON.parse(raw) as SavedSession, raw }; } catch { return null; }
}

/**
 * What the pop-up picks up when it loads and whenever the page is shown again: a save it was playing before a reload
 * (back on Auto), a save left to Auto to finish (off Play: finished and filed now), or a result waiting.
 */
function pickUp(onPlay: boolean) {
  const bout = liveBout();
  if (bout.playing) return;
  if (reelSaveWaiting()) {
    const duel = readDuel();
    if (duel && bout.resumeSaved(duel.saved, duel.raw)) return;
    // Marked as ours but not playable here (retired, unreadable, refused): drop the mark, or a page waits on it forever.
    dropReelMark(duel?.raw ?? readDuelSave());
  }
  if (!onPlay && unattendedSaveWaiting()) finishSavedDuel(undefined, undefined, { rulesVersion: CURRENT_RULES });
  const waiting = readFinishedAway();
  if (waiting && waiting.at !== bout.snapshot().finished?.at) bout.showFinished(waiting);
}

/** Where the dock stands: the bottom bar's top (phones) or the window's bottom (wider screens). */
function dockFloor() {
  // The shell's bar (app/shell/shell-bar.tsx) is a bottom bar on phones and tablets and a left rail on desktop; only the
  // bottom bar is a floor. Its raised PLAY tab stands 12px above it, so the floor is taken from there.
  const bar = document.querySelector<HTMLElement>(".shell-bar");
  const box = bar && getComputedStyle(bar).display !== "none" ? bar.getBoundingClientRect() : null;
  return box && box.top > window.innerHeight / 2 ? box.top - 12 : window.innerHeight;
}

/**
 * The room the page leaves at its foot for the dock: from the dock's top down to the floor, plus a gap. The page's own
 * bottom-bar padding already covers the bar itself.
 */
function dockSpace(dock: HTMLElement | null) {
  return dock ? Math.max(0, Math.ceil(dockFloor() - dock.getBoundingClientRect().top + 12)) : 0;
}

/** A page's own bar pinned to the floor (the Forge's Save to Binder bar): fixed, short, not a dialog, not ours. */
function pinnedBarOf(element: Element, floor: number): HTMLElement | null {
  for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
    if (node.matches(".live-dock, .shell-bar, dialog, [aria-modal='true']")) return null;
    if (getComputedStyle(node).position !== "fixed") continue;
    const box = node.getBoundingClientRect();
    return box.bottom >= floor - 4 && box.height > 0 && box.height <= window.innerHeight / 3 ? node as HTMLElement : null;
  }
  return null;
}

/**
 * How far a page's own pinned bar rises above the floor, so the dock stands on it instead of under or over it (a pinned
 * main button stays usable, and so do Take over and the chip). Found by what is fixed just above the floor.
 */
function pageBarLift() {
  const floor = dockFloor();
  let top = floor;
  for (const share of [0.2, 0.5, 0.8]) {
    for (const element of document.elementsFromPoint(window.innerWidth * share, floor - 2)) {
      const bar = pinnedBarOf(element, floor);
      if (bar) top = Math.min(top, bar.getBoundingClientRect().top);
    }
  }
  return Math.max(0, Math.ceil(floor - top));
}

/** The strike lands IMPACT of the way through its beat: until then the HP and poses are the ones before it. */
function useImpact(state: LiveSnapshot) {
  const [impact, setImpact] = useState(true);
  const { beat, beatKey, speed } = state;
  useEffect(() => {
    if (beat?.kind !== "attack") { setImpact(true); return; }
    setImpact(false);
    const timer = window.setTimeout(() => setImpact(true), (BEAT_MS.attack * IMPACT) / speed);
    return () => window.clearTimeout(timer);
  }, [beatKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return impact;
}

/** Paper Foley for each beat, quieter than the modal reel (the player is doing something else); none with motion off. */
function useBeatSound(state: LiveSnapshot, impact: boolean, still: boolean) {
  useEffect(() => {
    const { beat } = state;
    if (still || !beat || state.view !== "open") return;
    if (beat.kind === "attack" && impact) playFoley(beat.blocked ? "stamp" : beat.damage >= 7 ? "tear-heavy" : beat.damage > 0 ? "snap" : "tick", 0.35);
    else if (beat.kind === "promotion") playFoley("chime", 0.3);
    else if (beat.kind === "finish") playFoley(beat.reason === "knockout" ? "knockout" : "bell", 0.5);
  }, [state.beatKey, impact]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The chip's two faces and HP, or the pop-up's stage, from the same snapshot. */
function HpPip({ fighter, hp }: { fighter: StageFighter; hp: number }) {
  const share = Math.max(0, Math.min(1, hp / Math.max(1, fighter.maxHp)));
  return <span className="live-chip-hp"><b>{hp}</b><i style={{ "--hp": share } as CSSProperties} className={share <= .25 ? "is-low" : share <= .5 ? "is-mid" : ""} /></span>;
}

function LiveChip({ state, popupId, chipRef, onOpen }: { state: LiveSnapshot; popupId: string; chipRef: React.RefObject<HTMLButtonElement | null>; onOpen: () => void }) {
  const fighters = state.fighters;
  const over = state.status === "finished";
  const facts = state.finished?.facts;
  const line = over ? (facts ? `Auto · ${facts.won ? "Won" : "Lost"}` : "Auto · Bout over") : chipLine(state.round);
  const name = over ? `Auto bout over${facts ? `: ${facts.won ? "won" : "lost"} in round ${facts.round}` : ""}. Open the result` : fighters ? chipName(state.round, fighters, state.hp) : line;
  return <button ref={chipRef} type="button" className={`live-chip${over ? " is-over" : ""}`} aria-expanded="false" aria-controls={popupId} aria-label={name} onClick={onOpen}>
    {fighters && <span className="live-chip-faces" aria-hidden="true">
      {fighters.map((fighter, side) => <img key={side} src={fighterIllustrationUrl(fighter.card)} alt="" />)}
    </span>}
    <span className="live-chip-body" aria-hidden="true">
      <b className="live-chip-line">{line}</b>
      {fighters && <span className="live-chip-bars"><HpPip fighter={fighters[0]} hp={state.hp[0]} /><HpPip fighter={fighters[1]} hp={state.hp[1]} /></span>}
    </span>
    <span className="live-chip-open" aria-hidden="true">▴</span>
  </button>;
}

export default function LiveBoutDock({ onPlay }: { onPlay: boolean }) {
  const bout = liveBout();
  const state = useSyncExternalStore(bout.subscribe, bout.snapshot, bout.snapshot);
  // Cards are named as the bout's own printing dealt them (a Second Printing bout reuses First Printing catalog IDs for
  // different cards); the game is kept past the finish so the last caption still reads it.
  const lastGame = useRef<CardNameSource | null>(null);
  if (bout.live) lastGame.current = bout.live.game as unknown as CardNameSource;
  const cardName = (catalogId: string) => sessionCardName(lastGame.current ?? {}, catalogId);
  const [still] = useState(() => cardMotionDisabled());
  const [watching, setWatching] = useState<SavedSession | null>(null);
  const popupId = useId();
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const impact = useImpact(state);
  useBeatSound(state, impact, still);

  // On load, on return to the tab, and when a bout is finished elsewhere: pick up what waits (§3.8).
  useEffect(() => {
    pickUp(onPlay);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") { bout.pageHidden(performance.now()); return; }
      bout.pageShown(performance.now());
      pickUp(onPlay);
    };
    const onFinished = () => pickUp(onPlay);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(AUTO_FINISHED_EVENT, onFinished);
    return () => { document.removeEventListener("visibilitychange", onVisibility); window.removeEventListener(AUTO_FINISHED_EVENT, onFinished); };
  }, [onPlay]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus (§3.9): a bout moving in from the mat brings focus to the pop-up's heading; a bout ending while the player is
  // in the pop-up brings it to See the result; otherwise focus stays where the player is.
  const lastStatus = useRef<LiveSnapshot["status"]>("idle");
  useEffect(() => {
    const was = lastStatus.current;
    lastStatus.current = state.status;
    if (was === "playing" || state.status !== "playing" || state.origin === "boot" || state.view !== "open") return;
    // After the page change has settled (the shell scrolls the new page to its top).
    const timer = window.setTimeout(() => headingRef.current?.focus({ preventScroll: true }), 160);
    return () => window.clearTimeout(timer);
  }, [state.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // Whether the player was last in the pop-up (kept across the controls giving way to the result face).
  const focusWithin = useRef(false);
  const [focusResult, setFocusResult] = useState(false);
  useEffect(() => {
    if (state.status !== "finished") return;
    setFocusResult(focusWithin.current);
    if (!state.endedAway) buzz(); // a result met on return, or after a reload, is not news this instant
  }, [state.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const minimise = useCallback(() => { bout.minimise(); window.setTimeout(() => chipRef.current?.focus(), 30); }, [bout]);
  // Moved into a sheet (app/mat/live-bout-host.ts), the pop-up makes itself small: its chip keeps Take over one tap away
  // without covering the sheet's own controls. Focus stays in the sheet, or goes to the chip if it was in the pop-up.
  useEffect(() => {
    const host = liveBoutHost();
    const moved = (event: Event) => {
      if (!(event as CustomEvent<{ intoModal: boolean }>).detail.intoModal) return;
      if (host.contains(document.activeElement)) minimise(); else bout.minimise();
    };
    host.addEventListener(HOST_MOVED_EVENT, moved);
    return () => host.removeEventListener(HOST_MOVED_EVENT, moved);
  }, [bout, minimise]);
  const expand = () => { bout.expand(); window.setTimeout(() => headingRef.current?.focus(), 30); };
  const done = () => {
    bout.dismiss();
    window.setTimeout(focusPageHeading, 30);
  };
  const backToMat = (mode: "take-over" | "watch") => {
    const replacement = bout.replacementSave;
    if (replacement !== null && !confirmSavedMatchReplacement("Return to the Auto bout")) return;
    if (!bout.release(mode, replacement)) return;
    // Play already open on its setup is not remounted by a navigation: it opens the mat on the bout when told.
    if (onPlay) window.dispatchEvent(new Event(LIVE_RETURN_EVENT));
    else navigate({ page: "playtest", resume: true });
  };

  // The dock space (§3.5): the page leaves room for the chip or the pop-up at its foot, so neither covers the end of a
  // page or its pinned main button; the toasts stand above it on phones.
  const shown = state.status !== "idle" && state.matsShown === 0;
  const dockRef = useRef<HTMLDivElement>(null);
  // A page's own pinned bar (§3.5) comes and goes with the page and its tabs: the dock stands on it, measured again
  // whenever the page changes.
  useEffect(() => {
    const root = document.documentElement;
    const dock = dockRef.current;
    if (!shown || !dock) { root.style.removeProperty("--pf-dock-space"); return; }
    let frame = 0;
    const measure = () => {
      dock.style.setProperty("--live-dock-lift", `${pageBarLift()}px`);
      root.style.setProperty("--pf-dock-space", `${dockSpace(dock)}px`);
    };
    const soon = () => { if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; measure(); }); };
    measure();
    const resized = typeof ResizeObserver === "function" ? new ResizeObserver(soon) : null;
    resized?.observe(dock);
    const page = document.querySelector(".site-frame");
    // The dock's own beats change it many times a second: only the page's changes count.
    const changed = typeof MutationObserver === "function" && page ? new MutationObserver((records) => { if (records.some((record) => !dock.contains(record.target))) soon(); }) : null;
    if (changed && page) changed.observe(page, { childList: true, subtree: true });
    window.addEventListener("resize", soon);
    return () => {
      window.cancelAnimationFrame(frame);
      resized?.disconnect();
      changed?.disconnect();
      window.removeEventListener("resize", soon);
      root.style.removeProperty("--pf-dock-space");
    };
  }, [shown, state.view]);

  // The payoff beat (docs/decisions/gold-stars/reel-payoff.md) of a bout the player watched end, read once from its
  // filing; a result met on return has no beat to play.
  const finishedBout = state.finished;
  const payoff = useMemo(() => (finishedBout && !state.endedAway ? filedPayoff(state.fighters?.[0]?.name ?? "", finishedBout.filed?.payroll ?? null, finishedBout.filed?.seal ?? null) : null), [finishedBout]); // eslint-disable-line react-hooks/exhaustive-deps

  const announcement = <p className="sr-only" role="status" aria-live="polite" key={state.announcement.id}>{state.announcement.text}</p>;
  if (!shown) return <>{announcement}<AutoReelLayer saved={watching} onClose={() => setWatching(null)} /></>;

  const { fighters, beat, status } = state;
  const over = status === "finished";
  const scene = autoBattleScene(bout.live?.setup.seed ?? state.finished?.saved.setup.seed);
  const hp = beat?.kind === "attack" && !impact ? state.hpBefore : state.hp;
  const poses = fighters ? posesFor(beat, impact, [hp[0], hp[1]], fighters) : null;
  const caption = state.stalled ? LIVE_WORDS.stalled : beat && fighters ? captionFor(beat, fighters, cardName) : state.caption;
  const facts = state.finished?.facts ?? (state.finished ? finishedFacts({ winner: null, round: 0, players: [] }, 0, state.finished.filed?.payroll) : null);
  const eyebrow = over ? "Auto · Bout over" : [state.style ? autoTape(state.style) : "Auto", state.label].filter(Boolean).join(" · ");

  return <div ref={dockRef} className={`live-dock is-${state.view}`}>
    {announcement}
    <p className="sr-only" aria-live="polite">{over && payoff ? payoffSentence(payoff) : ""}</p>
    <section id={popupId} className={`live-bout bout-reel${still ? " is-still" : ""}${over ? " is-over" : ""}`} role="dialog" aria-modal="false" aria-labelledby={titleId}
      hidden={state.view === "small"} style={{ "--reel-speed": state.speed } as CSSProperties}
      onFocus={() => { focusWithin.current = true; }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) focusWithin.current = false; }}
      onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); minimise(); } }}>
      <header className="live-bout__head">
        <span className="eyebrow">{eyebrow}</span>
        <h2 id={titleId} ref={headingRef} tabIndex={-1}>{fighters ? <>{fighters[0].name} <em>vs</em> {fighters[1].name}</> : "Auto bout"}<span className="sr-only">, Auto</span></h2>
        {!over && <span className="bout-reel__round">Round {state.round}</span>}
        <button type="button" className="live-bout__small" aria-label={LIVE_WORDS.minimise} aria-expanded="true" aria-controls={popupId} onClick={minimise}><span aria-hidden="true">–</span></button>
      </header>
      {fighters && poses && <BoutReel className="live-bout__stage" fighters={fighters} poses={poses} beat={beat} impact={impact} hp={hp} hpBefore={[state.hpBefore[0], state.hpBefore[1]]} quiet={state.view !== "open"} beatKey={state.beatKey}
        hpWords={[healthTierWord(hp[0], fighters[0].maxHp), healthTierWord(hp[1], fighters[1].maxHp)]}
        stamp={over && beat?.kind === "finish" ? (beat.winner === 0 ? "Won" : "Lost") : null}>
        {scene && <span className="live-bout__scene" data-scene={scene.id} aria-hidden="true">
          <img src={scene.url} alt="" draggable={false} loading="lazy" decoding="async" />
        </span>}
      </BoutReel>}
      {state.crowd.length > 0 && <ul className="live-bout__crowd" aria-label="The other fighters">
        {state.crowd.map((entry) => <li key={entry.seat} className={entry.out ? "is-out" : undefined}><b>{entry.name}</b> {entry.out ? "out" : `${entry.hp}/${entry.maxHp} HP`}</li>)}
      </ul>}
      {!over && <p className="bout-reel__caption live-bout__caption">{caption}</p>}
      {over && facts && state.finished ? <div className="live-bout__result">
        <AutoFinishedCard facts={facts} placement="reel" autoFocus={focusResult} eyebrow={state.endedAway ? FINISHED_WORDS.away : FINISHED_WORDS.watched}
          onSee={() => { const saved = state.finished!.saved; bout.dismiss(); openFinishedResult(saved); }}
          onWatch={reelable(state.finished.saved) ? () => setWatching(state.finished!.saved) : undefined}
          onDismiss={done}>{payoff && <ReelPayoff payoff={payoff} />}</AutoFinishedCard>
      </div> : <footer className="live-bout__controls">
        <div className="live-bout__pace">
          <div className="auto-speed live-bout__speed" role="group" aria-label="Auto speed">
            {AUTO_SPEEDS.map((speed) => <button type="button" key={speed} aria-pressed={state.speed === speed} aria-label={`${speed}× speed`} onClick={() => bout.setSpeed(speed)}>{speed}×</button>)}
          </div>
          <button type="button" className="live-bout__skip" onClick={() => bout.skip()} disabled={state.stalled}>{LIVE_WORDS.skip}</button>
        </div>
        <div className="live-bout__hands">
          <button type="button" className="auto-start live-bout__take" onClick={() => backToMat("take-over")}>{LIVE_WORDS.takeOver}</button>
          <button type="button" className="auto-cancel live-bout__watch" onClick={() => backToMat("watch")}>{LIVE_WORDS.watch}</button>
        </div>
      </footer>}
    </section>
    {state.view === "small" && <LiveChip state={state} popupId={popupId} chipRef={chipRef} onOpen={expand} />}
    <AutoReelLayer saved={watching} onClose={() => setWatching(null)} />
  </div>;
}
