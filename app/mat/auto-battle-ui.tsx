// Auto battle on the mat (docs/auto-battle-plan.md §1, §3.5–3.7, §3.10, §3.11): the AUTO button, the style sheet, the
// "Auto is playing — Take over" bar with speed and Skip, the Take over choice, the Leave sheet (hand it to Auto and
// go, keep it for later, abandon) and the fight log's Auto marks. The "Your fighter finished the bout" card lives in
// app/mat/auto-finished-card.tsx, so the app shell can show it without the mat. One set of parts for the phone, tablet and desktop mats; each mat places them
// (app/mat/phone-mat.tsx, app/mat/match-table.tsx). `useAutoSeat` holds the mat's Auto state and paces Auto's play; the
// session is reached only through app/mat/auto-battle-controls.ts.
import { memo, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type RefObject, type SyntheticEvent } from "react";
import { trapTab } from "../ui/focus-trap";
import { useModalDialog } from "../ui/modal-dialog";
import { useBackCloses } from "../shell/use-back-closes";
import { careerStore, economy } from "../career/career";
import { fullPayToday, fullPayWords } from "../career/full-pay-meter";
import { boundedByContent } from "../../engine/economy/full-pay.mjs";
import { isTestBench } from "../career/career-match";
import type { SessionSetup } from "./engine-session";
import { eventOffClock, eventPays } from "../result/match-events";
import { isPractice } from "../result/match-events";
import {
  AUTO_SPEEDS, AUTO_STAND_MS, AUTO_WORDS, autoAllowed, autoButtonName, autoHasSeat, handOffNote, autoNextCard, autoStyleById, autoStyleOf, autoStyles, autoWait,
  eventCounts, handToAuto, isAutoController, personToAct, readAutoSpeed, readAutoStyle, skipToResult, speedWords, stepPaced,
  switchNow, switchesFromControl, takeSeatBack, writeAutoSpeed, writeAutoStyle,
  type AutoCapableSession, type AutoLogLine, type AutoSpeed, type AutoStyle, type SeatSwitch,
} from "./auto-battle-controls.ts";
import { AWAY_GRACE_MS, AwayClock } from "./auto-runner";
import "./auto-battle.css";
import { softFailure } from "../platform/soft-failure.ts";
import { haptic } from "../ui/haptics.ts";
import { formatAmount } from "../ui/amount.ts";

type AutoVariant = "phone" | "desk";

/** A short buzz on a change of hands: a guarded extra, never the only signal, and never with reduced motion. */
function buzz(still: boolean) {
  if (!still) haptic(12);
}

/** After taking the seat back, focus goes to what needs you: the open window's first option, else the dock's primary
 * action, else the hand (§3.11). */
const NEEDS_YOU = [
  ".qd-choice__sheet button", ".pm-slot.is-answer .pm-card", ".qd-hand-slot.is-answer .qd-hand-card-face",
  ".pm-dock-primary", ".qd-pill-primary", ".pm-slot.is-playable .pm-card", ".qd-hand-slot.is-playable .qd-hand-card-face", ".pm-card", ".qd-hand-card-face",
];
/** What needs the player on the mat now, by that order; null when nothing does. */
export function whatNeedsYou(root: HTMLElement | null): HTMLElement | null {
  const scope = root ?? (typeof document === "undefined" ? null : document.body);
  for (const selector of NEEDS_YOU) {
    const target = scope?.querySelector<HTMLElement>(selector) ?? null;
    if (target && !target.closest("[inert], [hidden]")) return target;
  }
  return null;
}
const focusWhatNeedsYou = (root: HTMLElement | null) => whatNeedsYou(root)?.focus();

// ---------- The mat's Auto state ----------

type AutoSeatOptions = {
  session: AutoCapableSession;
  /** The seat Auto may play for its person (the mat's own seat). */
  seat: number;
  /** The mat's render counter: Auto steps again after every move. */
  tick: number;
  /** Auto waits while the mat is busy with a moment of its own (the face-off, the Care Package, a scene reveal). */
  paused: boolean;
  still: boolean;
  /** Whose style memory to use (the career profile id). */
  player: string;
  /** How long the moment on screen still plays (ms), and the rest after it (BEAT_GAP_MS). */
  beatLeft: () => number;
  gap: number;
  /** Save and redraw after a move (the mat's afterMove). */
  afterMove: () => void;
  /** The mat's root, for moving focus after taking over. */
  root: RefObject<HTMLElement | null>;
  /** Take over from the start: the host swaps in a new session from the same setup. Absent: not offered. */
  restart?: () => void;
  /** A fresh session from this match's save with no decisions, for placing a restored save's changes of hands in the
   * fight log. Absent: a restored match's log shows no switch notes (its Auto plays are still filed). */
  replay?: () => (Parameters<typeof eventCounts>[1]) | null;
  /** The page is hidden with Auto on (mark the save unattended, §3.7), or shown again (`false`). */
  onUnattended?: (unattended: boolean) => void;
  /** Leave the mat with the bout handed to Auto (the Leave sheet's first choice): the host finishes and files it. */
  onHandOff?: () => void;
  /** The bout came back from the pop-up (docs/auto-battle-reel-plan.md §3.4): taken over, or still on Auto. */
  returned?: "take-over" | "watch";
};

/** Why the style sheet is open: to hand the seat to Auto and watch, or to hand it over and leave the mat. */
type SheetPurpose = "play" | "leave";

export type AutoSeat = {
  allowed: boolean;
  style: AutoStyle | null;
  speed: AutoSpeed;
  /** The hand card Auto is about to play (it stands up out of the fan), or null. */
  pickId: string | null;
  /** The bout was finished while its player was away: the "finished" card waits on the mat, holding the result. */
  finished: boolean;
  switches: readonly SeatSwitch[];
  buttonRef: RefObject<HTMLButtonElement | null>;
  takeOverRef: RefObject<HTMLButtonElement | null>;
  /** The AUTO button's action: the style sheet while a person plays, the Take over choice while Auto plays. */
  press: () => void;
  start: (styleId: string, purpose?: SheetPurpose) => void;
  /** Hand the bout to Auto and leave the mat: straight away while Auto plays, else after picking a style. */
  handOff: (() => void) | null;
  takeOverHere: () => void;
  restartBout: (() => void) | null;
  skip: () => void;
  setSpeed: (speed: AutoSpeed) => void;
  dismissFinished: () => void;
  layer: { sheetOpen: boolean; sheetPurpose: SheetPurpose; takeOverOpen: boolean; initialStyle: string; announcement: { id: number; text: string }; closeSheet: () => void; closeTakeOver: () => void };
};

export function useAutoSeat(options: AutoSeatOptions): AutoSeat {
  const { session, seat, tick, paused, still, player } = options;
  const latest = useRef(options);
  latest.current = options;
  const allowed = autoAllowed(session, seat);
  const style = autoStyleOf(session, seat);
  const on = Boolean(style);
  const [speed, setSpeedState] = useState<AutoSpeed>(readAutoSpeed);
  const [pickId, setPickId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetPurpose, setSheetPurpose] = useState<SheetPurpose>("play");
  const [takeOverOpen, setTakeOverOpen] = useState(false);
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const [finished, setFinished] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const takeOverRef = useRef<HTMLButtonElement>(null);
  const say = (text: string) => setAnnouncement((current) => ({ id: current.id + 1, text }));
  const focusSoon = (target: () => void) => window.setTimeout(target, 60);

  // Changes of hands placed in the event log, for the fight log's notes. A restored save's are read off one replay.
  const [switches, setSwitches] = useState<SeatSwitch[]>(() => {
    const control = session.control ?? [];
    if (!control.length || !options.replay) return [];
    try { return switchesFromControl(control, eventCounts({ decisions: session.decisions as never }, options.replay())); } catch (error) { softFailure("auto-switch-marks", error); return []; }
  });

  // Auto's pace: its own decisions one at a time (the chosen card stands up first), the opponent's at its usual
  // floor, every wait divided by the speed (§3.6). The table's own computer timer stands aside while Auto is on. While
  // the Take over choice is open the table holds, so "from here" is the position the player saw when they pressed it.
  useEffect(() => {
    if (!on || paused || takeOverOpen || session.over || personToAct(session, seat)) return;
    const autoToAct = session.waitingOn() === seat;
    const wait = autoWait({ speed, beatLeft: latest.current.beatLeft(), gap: latest.current.gap, autoToAct });
    const timers: number[] = [];
    if (autoToAct) timers.push(window.setTimeout(() => setPickId(autoNextCard(session, seat)), Math.max(0, wait - AUTO_STAND_MS / speed)));
    timers.push(window.setTimeout(() => { setPickId(null); stepPaced(session); latest.current.afterMove(); }, wait));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [tick, on, paused, takeOverOpen, speed, session]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!on || takeOverOpen) setPickId(null); }, [on, takeOverOpen]);
  // The match ended under an open sheet (Auto played it out): nothing is left to choose.
  useEffect(() => { if (session.over) { setSheetOpen(false); setTakeOverOpen(false); } }, [session.over, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back from the pop-up: say who has the seat and put focus where it is needed (what needs you, or Take over).
  useEffect(() => {
    if (options.returned === "take-over") { say(AUTO_WORDS.youHaveSeat); focusSoon(() => focusWhatNeedsYou(latest.current.root.current)); }
    else if (options.returned === "watch" && style) { say(autoHasSeat(style)); focusSoon(() => takeOverRef.current?.focus()); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const record = (controller: Parameters<typeof switchNow>[2]) => setSwitches((current) => [...current, switchNow(session, seat, controller)]);

  // `purpose`: what the start is for, the style sheet's own by default; "Let Auto play" on the mat says "play" itself, so a
  // leave sheet cancelled earlier never turns it into a hand-off.
  const start = (styleId: string, purpose: SheetPurpose = sheetPurpose) => {
    if (!handToAuto(session, seat, styleId)) { setSheetOpen(false); return; }
    const chosen = autoStyleById(styleId);
    writeAutoStyle(player, chosen.id);
    record({ kind: "auto", style: chosen.id });
    setSheetOpen(false);
    if (purpose === "leave") { latest.current.onHandOff?.(); return; }
    say(autoHasSeat(chosen));
    buzz(still);
    latest.current.afterMove();
    focusSoon(() => takeOverRef.current?.focus());
  };

  const takeOverHere = () => {
    setTakeOverOpen(false);
    setPickId(null);
    if (!takeSeatBack(session, seat)) return;
    record({ kind: "person" });
    say(AUTO_WORDS.youHaveSeat);
    buzz(still);
    latest.current.afterMove();
    focusSoon(() => focusWhatNeedsYou(latest.current.root.current));
  };

  const restartBout = options.restart && !session.over ? () => {
    setTakeOverOpen(false);
    setPickId(null);
    // The host mounts a new session; its own live region says so (this hook's state goes with the old mat).
    latest.current.restart?.();
  } : null;

  const skip = () => {
    setPickId(null);
    say(AUTO_WORDS.skipping);
    skipToResult(session);
    latest.current.afterMove();
  };

  const setSpeed = (next: AutoSpeed) => {
    setSpeedState(next);
    writeAutoSpeed(next);
    say(speedWords(next));
  };

  // Away (§3.7): hidden for AWAY_GRACE_MS or more with Auto on, the bout is finished at once and a card waits on the
  // mat; a shorter glance carries on. A hidden desktop tab's (throttled) timer finishes it without waiting to be shown.
  const awayClock = useRef(new AwayClock());
  useEffect(() => {
    if (!on || session.over || typeof document === "undefined") return;
    let timer: number | undefined;
    const finishAway = () => {
      if (session.over || !isAutoController(session.controllerOf?.(seat))) return;
      setPickId(null);
      skipToResult(session);
      if (session.over) setFinished(true);
      latest.current.afterMove();
    };
    const onVisibility = () => {
      const now = performance.now();
      if (document.visibilityState === "hidden") {
        awayClock.current.hidden(now);
        latest.current.onUnattended?.(true);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { if (document.visibilityState === "hidden") finishAway(); }, AWAY_GRACE_MS);
        return;
      }
      window.clearTimeout(timer);
      if (awayClock.current.shown(now) === "finish") finishAway();
      else latest.current.onUnattended?.(false);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { document.removeEventListener("visibilitychange", onVisibility); window.clearTimeout(timer); };
  }, [on, session]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    allowed, style, speed, pickId, finished, switches, buttonRef, takeOverRef,
    press: () => { if (on) setTakeOverOpen(true); else { setSheetPurpose("play"); setSheetOpen(true); } },
    start, takeOverHere, restartBout, skip, setSpeed,
    handOff: options.onHandOff && (on || allowed) && !session.over ? () => { if (on) latest.current.onHandOff?.(); else { setSheetPurpose("leave"); setSheetOpen(true); } } : null,
    dismissFinished: () => setFinished(false),
    layer: {
      sheetOpen, sheetPurpose, takeOverOpen, initialStyle: style?.id ?? readAutoStyle(player).id, announcement,
      closeSheet: () => { setSheetOpen(false); focusSoon(() => buttonRef.current?.focus()); },
      closeTakeOver: () => { setTakeOverOpen(false); focusSoon(() => (takeOverRef.current ?? buttonRef.current)?.focus()); },
    },
  };
}

/** The dialogs and the live region an Auto seat needs, mounted once by the mat. */
type TakeoverPosition = { round: number; fighter: string; hp: string; prompt: string };

export function AutoSeatLayer({ auto, variant, position, setup }: { auto: AutoSeat; variant: AutoVariant; position?: TakeoverPosition; setup?: SessionSetup }) {
  const { layer } = auto;
  return <>
    <AutoStyleSheet open={layer.sheetOpen} purpose={layer.sheetPurpose} initial={layer.initialStyle} variant={variant} setup={setup} onStart={auto.start} onClose={layer.closeSheet} />
    <TakeOverDialog open={layer.takeOverOpen} variant={variant} style={auto.style} position={position} onHere={auto.takeOverHere} onRestart={auto.restartBout} onClose={layer.closeTakeOver} />
    <p className="sr-only" role="status" aria-live="polite" key={layer.announcement.id}>{layer.announcement.text}</p>
  </>;
}

/**
 * A sheet's `close` event, for any close: the mat's own (its state went false, so nothing more to do) or the
 * browser's (Escape where `cancel` is not fired), which counts as cancelling the sheet.
 */
function useBrowserClose(open: boolean, onCancel: () => void) {
  const openNow = useRef(open);
  openNow.current = open;
  return () => { if (openNow.current) onCancel(); };
}

// ---------- The AUTO button ----------

export function AutoButton({ auto, variant }: { auto: AutoSeat; variant: AutoVariant }) {
  if (!auto.allowed && !auto.style) return null;
  return <button ref={auto.buttonRef} type="button" className={`auto-button auto-button--${variant}${auto.style ? " is-on" : ""}`} aria-haspopup="dialog" aria-label={autoButtonName(auto.style)} onClick={auto.press}>
    <span aria-hidden="true">Auto</span>
    {variant === "desk" && auto.style && <small aria-hidden="true">{auto.style.name}</small>}
  </button>;
}

// ---------- The style sheet ----------

const GAUGES = [["attack", "Attack"], ["guard", "Guard"], ["focus", "Focus use"]] as const;
const GAUGE_LEVELS = ["Low", "Medium", "High"];

// The gauges read only the style's data (app/mat/auto-styles.ts), so the sheet's three rows skip every mat re-render.
const StyleGauges = memo(function StyleGauges({ gauges }: { gauges: AutoStyle["gauges"] }) {
  return <span className="auto-gauges">
    {GAUGES.map(([key, label]) => <span className="auto-gauge" key={key}>
      <small aria-hidden="true">{label}<span className="auto-gauge-level"> · {GAUGE_LEVELS[gauges[key] - 1]}</span></small>
      <span className="auto-gauge-pips" aria-hidden="true">{[1, 2, 3].map((pip) => <i key={pip} className={pip <= gauges[key] ? "is-on" : undefined} />)}</span>
      <span className="sr-only">{label} {gauges[key]} of 3.</span>
    </span>)}
  </span>;
});

export function AutoStyleSheet({ open, purpose = "play", initial, variant, setup, onStart, onClose }: { open: boolean; purpose?: SheetPurpose | "drill"; initial: string; variant: AutoVariant; setup?: SessionSetup; onStart: (styleId: string) => void; onClose: () => void }) {
  const leaving = purpose === "leave";
  const drilling = purpose === "drill";
  const ref = useRef<HTMLDialogElement>(null);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const titleId = useId();
  const styles = autoStyles();
  const [picked, setPicked] = useState(initial);
  const onBrowserClose = useBrowserClose(open, onClose);
  useModalDialog(ref, open);
  useBackCloses("mat-auto", open, onClose);
  useEffect(() => {
    if (!open) return;
    setPicked(initial);
    const index = Math.max(0, styles.findIndex((style) => style.id === initial));
    window.requestAnimationFrame(() => radios.current[index]?.focus());
  }, [open, initial]); // eslint-disable-line react-hooks/exhaustive-deps
  // A radio group: the arrow keys move the choice, Home and End jump to the ends (Enter or Space picks the focused card).
  const onKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const from = Math.max(0, styles.findIndex((style) => style.id === picked));
    const step = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[event.key];
    const to = step !== undefined ? (from + step + styles.length) % styles.length : event.key === "Home" ? 0 : event.key === "End" ? styles.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    setPicked(styles[to].id);
    radios.current[to]?.focus();
  };
  return <dialog ref={ref} className={`auto-sheet auto-sheet--${variant}`} aria-labelledby={titleId} {...sheetHandlers(ref, onBrowserClose, onClose)}>
    <form className="auto-sheet-paper" onSubmit={(event) => { event.preventDefault(); onStart(picked); }}>
      <header className="auto-sheet-head">
        <span className="eyebrow">{drilling ? "Away sparring" : leaving ? AUTO_WORDS.leaveEyebrow : AUTO_WORDS.sheetEyebrow}</span>
        <h2 id={titleId}>{drilling ? "Choose a sparring style" : AUTO_WORDS.sheetTitle}</h2>
        <p>{drilling ? "Your saved Auto style also applies to future sparring reports." : leaving ? AUTO_WORDS.leaveNote : "Auto plays your seat from exactly where you are. Take over at any time."}</p>
      </header>
      {open && !drilling && setup && <AutoRewardTerms setup={setup} />}
      <div className="auto-styles" role="radiogroup" aria-labelledby={titleId} onKeyDown={onKey}>
        {styles.map((style, index) => <button type="button" role="radio" key={style.id} ref={(node) => { radios.current[index] = node; }} className="auto-style" aria-checked={picked === style.id} tabIndex={picked === style.id ? 0 : -1} onClick={() => setPicked(style.id)} onDoubleClick={() => onStart(style.id)}>
          <span className="auto-style-mark" aria-hidden="true" />
          <span className="auto-style-text"><b>{style.name}{style.id === "balanced" ? " · Recommended" : ""}</b><span>{style.line}</span></span>
          <StyleGauges gauges={style.gauges} />
        </button>)}
      </div>
      <footer className="auto-sheet-foot">
        <button type="submit" className="auto-start">{drilling ? "Save Auto style" : leaving ? AUTO_WORDS.handOff : AUTO_WORDS.start}</button>
        <button type="button" className="auto-cancel" onClick={onClose}>{drilling || leaving ? "Back" : "Keep playing"}</button>
      </footer>
    </form>
  </dialog>;
}

function AutoRewardTerms({ setup }: { setup: SessionSetup }) {
  const event = setup.event?.kind;
  const paidTable = !isPractice(setup) && !eventOffClock(event) && !isTestBench(setup.table) && (setup.career || setup.table?.cardPool || eventPays(event));
  if (!paidTable || !careerStore.get().state) return null;
  const { fullPay, timesheet } = economy.packs.earnRules as typeof economy.packs.earnRules & { fullPay: { dayMerit: number; dayTickets: number } };
  const exempt = Boolean(event && timesheet.exempt?.events.includes(event));
  const skippedRoom = careerStore.timesheet("unwatched")?.available ?? 0;
  // Full pay (earnRules.fullPay): told positively, as time left today, in the modes it is counted in.
  const meter = boundedByContent(fullPay, event) ? null : fullPayWords(fullPayToday());
  return <details className="auto-reward-terms">
    <summary>Auto pay and Clearance{meter ? ` · ${meter}` : ""}</summary>
    <p>Auto you watch earns the bout's full pay, at any speed: Merit, bonuses, Tickets and full level credit. Playing yourself adds a Hands-on bonus.</p>
    <p>{exempt ? "Skipped, it still pays its Merit and tickets, and Story bouts leave the Timesheet alone. Its level credit counts the time you watched." : `Skipped, it still earns its Merit from the Timesheet (${formatAmount(skippedRoom)} Merit left today for skipped turns), without Tickets, and part of its level credit.`}</p>
    {meter && <p>Here, full pay covers {formatAmount(fullPay.dayMerit)} Merit and {fullPay.dayTickets} Tickets of Auto a day. After that, Auto keeps earning Merit and level at its everyday rate, without Tickets.</p>}
  </details>;
}

// ---------- While Auto plays: the Take over bar ----------

export function AutoTakeOverBar({ auto, variant, checkpoint, merit, showEstimate }: { auto: AutoSeat; variant: AutoVariant; checkpoint?: string; merit?: string | null; showEstimate?: boolean }) {
  if (!auto.style) return null;
  return <section className={`auto-bar auto-bar--${variant}`} aria-label="Auto is playing your seat">
    <div className="auto-tape" role="status"><span><b>Auto has your seat</b><span aria-hidden="true"> · </span>{auto.style.name}</span>
      {checkpoint && <small>{checkpoint}</small>}
      {showEstimate && <small>{merit ? `${merit} so far, if this bout pays.` : "Merit estimate updates after the first Auto turn."}</small>}
    </div>
    <button ref={auto.takeOverRef} type="button" className="auto-takeover" aria-haspopup={variant === "desk" ? "dialog" : undefined} onClick={variant === "phone" ? auto.takeOverHere : auto.press}>{AUTO_WORDS.takeOver}</button>
    <div className="auto-tools">
      <div className="auto-speed-controls">
        <small aria-hidden="true">Playback speed</small>
        <div className="auto-speed" role="group" aria-label="Playback speed">
          {AUTO_SPEEDS.map((speed) => <button type="button" key={speed} aria-pressed={auto.speed === speed} aria-label={`${speed}× speed`} onClick={() => auto.setSpeed(speed)}>{speed}×</button>)}
        </div>
      </div>
      <button type="button" className="auto-skip" title="Resolve the rest of the match now" onClick={auto.skip}>{AUTO_WORDS.skip}</button>
    </div>
  </section>;
}

// ---------- Take over: from here, or from the start ----------

function TakeOverDialog({ open, variant, style, position, onHere, onRestart, onClose }: { open: boolean; variant: AutoVariant; style: AutoStyle | null; position?: TakeoverPosition; onHere: () => void; onRestart: (() => void) | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);
  const onBrowserClose = useBrowserClose(open, onClose);
  useModalDialog(ref, open);
  useEffect(() => { if (open) setConfirming(false); }, [open]);
  // `autoFocus={open}`: a choice mounted while the sheet is open (Start over, Back) takes focus; the mat's own mount, with
  // the sheet closed, focuses nothing (a closed dialog cannot take focus, and trying forced a whole-mat layout on entry).
  return <dialog ref={ref} className={`auto-sheet auto-sheet--${variant} auto-takeover-sheet`} aria-labelledby={titleId} {...sheetHandlers(ref, onBrowserClose, onClose)}>
    <div className="auto-sheet-paper">
      <header className="auto-sheet-head">
        <span className="eyebrow">{style ? `Auto · ${style.name}` : "Auto"}</span>
        <h2 id={titleId}>{confirming ? "Start this bout over?" : "Take the seat back"}</h2>
        {confirming ? <p>What Auto did is thrown away. Same fighters, same shuffle, same Market, from the first bell.</p>
          : position && <p>Round {position.round} · {position.fighter} · {position.hp} HP<br />{position.prompt}</p>}
      </header>
      {confirming ? <div className="auto-choices">
        <button type="button" className="auto-choice is-primary" autoFocus={open} onClick={onRestart ?? undefined}><b>Start over</b><span>{AUTO_WORDS.fromStartNote}</span></button>
        <button type="button" className="auto-choice" onClick={() => setConfirming(false)}><b>Back</b><span>Keep this bout.</span></button>
      </div> : <div className="auto-choices">
        <button type="button" className="auto-choice is-primary" autoFocus={open} onClick={onHere}><b>{AUTO_WORDS.fromHere}</b><span>{AUTO_WORDS.fromHereNote}</span></button>
        {onRestart && <button type="button" className="auto-choice" onClick={() => setConfirming(true)}><b>{AUTO_WORDS.fromStart}</b><span>{AUTO_WORDS.fromStartNote}</span></button>}
      </div>}
      <footer className="auto-sheet-foot"><button type="button" className="auto-cancel" onClick={onClose}>Let Auto play on</button></footer>
    </div>
  </dialog>;
}

// ---------- Leave the mat: hand it to Auto and go, keep it for later, or abandon ----------

/**
 * "Leave the mat" with a match still running (docs/auto-battle-plan.md §1, §5): hand it to Auto and go (Auto finishes
 * and files it, the card waits wherever you go), keep it for later (the save waits on Play), or abandon it (today's
 * behaviour). Hand it to Auto is offered only where Auto is allowed.
 */
export function LeaveMatSheet({ open, variant, auto, onKeep, onAbandon, onClose }: { open: boolean; variant: AutoVariant; auto: AutoSeat; onKeep: () => void; onAbandon: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onBrowserClose = useBrowserClose(open, onClose);
  useModalDialog(ref, open);
  useBackCloses("mat-leave", open, onClose);
  const handOff = auto.handOff;
  // `autoFocus={open}`, as in the take-over sheet above: no focus attempt while the mat mounts with this sheet closed.
  return <dialog ref={ref} className={`auto-sheet auto-sheet--${variant} auto-leave-sheet`} aria-labelledby={titleId} {...sheetHandlers(ref, onBrowserClose, onClose)}>
    <div className="auto-sheet-paper">
      <header className="auto-sheet-head">
        <span className="eyebrow">The match is still on</span>
        <h2 id={titleId}>{AUTO_WORDS.leaveTitle}</h2>
      </header>
      <div className="auto-choices">
        {handOff && <button type="button" className="auto-choice is-primary" autoFocus={open} onClick={() => { onClose(); handOff(); }}><b>{AUTO_WORDS.leaveHandOff}</b><span>{handOffNote(auto.style)}</span></button>}
        <button type="button" className="auto-choice" autoFocus={open && !handOff} onClick={onKeep}><b>{AUTO_WORDS.leaveKeep}</b><span>{AUTO_WORDS.leaveKeepNote}</span></button>
        <button type="button" className="auto-choice is-quiet" onClick={onAbandon}><b>{AUTO_WORDS.leaveAbandon}</b><span>{AUTO_WORDS.leaveAbandonNote}</span></button>
      </div>
      <footer className="auto-sheet-foot auto-sheet-foot--single"><button type="button" className="auto-cancel" onClick={onClose}>{AUTO_WORDS.leaveStay}</button></footer>
    </div>
  </dialog>;
}

/**
 * What every Auto sheet answers: the browser's own close, Escape (onClose), a tap on the backdrop, and Tab kept inside
 * the sheet like the game's other sheets (app/ui/focus-trap.ts), where it used to leave once for the browser's own
 * controls (A11Y-D32).
 */
function sheetHandlers(ref: RefObject<HTMLDialogElement | null>, onBrowserClose: () => void, onClose: () => void) {
  return {
    onClose: onBrowserClose,
    onCancel: (event: SyntheticEvent<HTMLDialogElement>) => { event.preventDefault(); onClose(); },
    onClick: (event: MouseEvent<HTMLDialogElement>) => { if (event.target === event.currentTarget) onClose(); },
    onKeyDown: (event: ReactKeyboardEvent<HTMLDialogElement>) => trapTab(event, ref.current),
  };
}

// ---------- The fight log with Auto's plays marked ----------

export function AutoLogLines({ lines }: { lines: readonly AutoLogLine[] }) {
  return <>{lines.map((line) => <li key={line.key} className={line.kind === "switch" ? "auto-log-switch" : line.auto ? "auto-log-auto" : undefined}>
    {line.kind === "play" && line.auto && <b className="auto-log-tag">Auto<span className="sr-only">:</span></b>}
    {line.line}
  </li>)}</>;
}

// ---------- "Your fighter finished the bout." and the Merit split line: app/mat/auto-finished-card.tsx ----------

export { AutoFinishedCard } from "./auto-finished-card";
