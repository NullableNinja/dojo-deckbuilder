// The bout reel on screen: an auto-battled bout played back in a pop-up, the two paper fighters trading blows in
// their drawn poses (strike, guard, hit reel, Belt bow, K.O., victory), with HP bars, damage pops and a running
// caption. It only replays a bout the engine has already finished and filed (app/mat/bout-reel.ts).
// A native <dialog>: focus stays inside, Escape skips to the finish, then closes. Skip and 2× speed are always there.
// A coached bout (the Quarterly Review) arrives a stretch at a time: the reel stops on each break and shows
// `between` (the coaching call) until the next stretch's beats are added, then plays on.
// Optional talk (Instant Replay): what each fighter says before the first beat and after the finish, as speech
// balloons over their standees, and announcer calls on chosen beats, as press-box bubbles over the stage.
// With reduced motion the poses and numbers still change beat by beat, but nothing lunges, shakes or floats.
// A host can start it at 2×, close it on its own after the finish, and carry a ticker (auto-continue's Watch view on
// the Corporate Ladder; the floating reel of task #98 can host the same ticker).
// `host="inline"` plays the same reel in the page instead of a pop-up (a <section>, not a modal <dialog>): nothing is
// made inert, Escape works only while focus is inside it, and the finish button takes focus only from inside the reel.
import { closeModal, openModal } from "../ui/modal-dialog";
import { useMediaQuery } from "../ui/use-media-query";
import { useShellHold } from "../shell/shell-busy-hooks";
import { flushSync } from "react-dom";
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { cardMotionDisabled } from "../cards/card-motion";
import { playFoley } from "../ui/paper-foley";
import { blockedRun, spokenLine, type ReelBeat, type ReelStatus } from "./bout-reel";
import { REEL_OPENING_MS, reelBeatMs, reelLandsAtMs } from "./reel-timing";
import { KO_HOLD_MS, KO_WORD } from "./impact";
import { BoutReel, captionFor, posesFor, ReelPayoff, type ReelFighter } from "./bout-reel-stage";
import { ANNOUNCERS, type CommentaryLine } from "./commentary";
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import type { AvatarKey } from "../platform/user-preferences";
import { radioArrowKeys } from "../ui/radio-keys";
import { payoffSentence, type Payoff } from "../career/reel-payoff-model.ts";
import { uprightFighterFloor } from "./reel-fighter-floors";
import { AutoCloseBar, useAutoClose } from "./reel-auto-close";
import { ClippedLine } from "./reel-clipped-line";
import "./bout-reel-dialog.css";

/** With lines to read before the bell, the opening holds long enough to read them; a beat with a call holds longer. */
const TALKING_REEL_OPENING_MS = 3600;
const CALL_MS = 1100;

/** Each side's line, left then right; null when that fighter says nothing. */
export type ReelTalk = [string | null, string | null];

type Fighter = ReelFighter;

/** Ringside's playback rates (SM2-135): 0 is Step (one beat per press). Skip is its own button. */
const REEL_SPEEDS = [0, 1, 2, 4] as const;
type ReelSpeed = (typeof REEL_SPEEDS)[number];
const SPEED_WORDS: Record<ReelSpeed, string> = { 0: "Step", 1: "1×", 2: "2×", 4: "4×" };

export function BoutReelDialog({ beats, fighters, start, place, cardName, onClose, between, stamp, eyebrow, opening, closing, calls, finishLabel = "See the report", aside, fastStart = false, closeAfterMs, ticker, payoff, stampSaid, startStatus, speed: initialSpeed, onSpeed, onSkip, onDismiss, dismissLabel = "Close the replay", onTakeOver, resumedAt, initialBeat = -1, onBeat, onWatched, host = "modal" }: {
  beats: ReelBeat[]; fighters: [Fighter, Fighter]; start: [number, number]; place: string; cardName: (id: string) => string; onClose: () => void;
  /** "modal" (the default): a pop-up <dialog> over the page. "inline": the same reel in the page, beside what hosts it. */
  host?: "modal" | "inline";
  /**
   * A watch-it-back reel (nothing waits on its result) can be left at any moment: a close button in the header and a
   * tap on the backdrop (mobile audit mat-2), and Escape (UX-21; Skip to the end stays its own button). Reels whose
   * result is filed (Story, Ladder, the Review) leave it unset: there Escape skips to the end, as before.
   */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** Shown while the reel waits on a break (a coached bout's call). */
  between?: ReactNode;
  /** The finish stamp's word, instead of Won / Lost. */
  stamp?: string;
  /** The header's eyebrow, instead of "Auto-battle · {place}". */
  eyebrow?: string;
  /** What the fighters say before the first beat, and after the finish. */
  opening?: ReelTalk;
  closing?: ReelTalk;
  /** Announcer calls on some beats, by beat index. */
  calls?: Record<number, CommentaryLine[]>;
  /** The closing button's words once the reel has finished (a reel watched back closes to what opened it). */
  finishLabel?: string;
  /** A secondary action beside the finish button once the reel ends (Story's "See the report" when Carry on leads). */
  aside?: { label: string; onPress: () => void };
  /** Start at 2× (auto-continue's Watch view). */
  fastStart?: boolean;
  /** Close on its own this long after the finish (auto-continue moves on); the button still closes it at once. */
  closeAfterMs?: number;
  /** What hosts the reel while it plays: auto-continue's ticker (its log, Stop, Fight the next bout myself). */
  ticker?: ReactNode;
  /** What the bout did for its fighter (docs/decisions/gold-stars/reel-payoff.md): drawn on the finished frame once it is
   * stamped and said once through a polite live region; it plays inside the end beat and adds no time. */
  payoff?: Payoff | null;
  /** Words a screen reader hears with the finish stamp, ahead of the payoff's sentence, in the same one region (the
   * Ladder's "This bout pays 12 Merit when you close the reel."). */
  stampSaid?: string;
  /** The bout's status before the first beat: with it (and beats that carry theirs) a status strip runs under the stage. */
  startStatus?: ReelStatus;
  /** Ringside speeds (Story Mode): start at this rate and offer Step, 1×, 2× and 4×; without it, the 2× toggle (which reports through onSpeed too). */
  speed?: ReelSpeed;
  /** The rate the player picked, for the host to remember. */
  onSpeed?: (speed: ReelSpeed) => void;
  /** Skip to the end was pressed: the share of the beats not shown (a host files them as unwatched). */
  onSkip?: (skippedShare: number) => void;
  /** Take over (Story Mode): play on from the beat on screen; gets that beat's event index (-1 before the first). */
  onTakeOver?: (eventIndex: number) => void;
  /** The reel resumes a bout handed back at this round (SM2-134): the opening says so instead of the first bell. */
  resumedAt?: number;
  /** Reopen a persisted reel at the last displayed beat. */
  initialBeat?: number;
  onBeat?: (index: number) => void;
  /** Seconds the reel has played on screen so far, each time a beat plays out (not Step's wait, nothing after Skip). */
  onWatched?: (seconds: number) => void;
}) {
  // A bout playing out has the player's attention, in a dialog or in the page: the sign-in memo waits (app/shell/shell-busy.ts).
  // "reel", not "match": only a live mat folds the shell's top bar (useShellMatch).
  useShellHold("reel");
  const dialogRef = useRef<HTMLElement>(null);
  const inline = host === "inline";
  // Opened, the reel's own heading ("A vs B") takes focus: the bout's name is what a screen reader hears, never a toggle
  // or a speed the player did not pick (A11Y-D26). Inline, the reel never takes focus.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { // before paint, as every dialog opens (app/ui/modal-dialog.ts)
    if (inline) return;
    const dialog = dialogRef.current as HTMLDialogElement | null;
    openModal(dialog);
    headingRef.current?.focus({ preventScroll: true });
    return () => closeModal(dialog);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const beside = useStageRoom(dialogRef, !inline); // after the open above (hooks run in order): measures the open reel
  // On an upright phone or a short screen, Stay and the ticker sit under the controls, and sideways the strip under
  // both, so they come in that order in the DOM as well: Tab reaches what is on screen first.
  const trailing = useMediaQuery(`${SHORT_UPRIGHT}, ${SHORT_SIDEWAYS}`) && !inline;
  const sideways = (useMediaQuery(SHORT_SIDEWAYS) && !inline) || beside;
  const inlineTitleId = useId();
  const titleId = inline ? inlineTitleId : "bout-reel-title";
  const [still] = useState(() => cardMotionDisabled());
  const [fast, setFast] = useState(fastStart);
  const speeds = initialSpeed !== undefined;
  const [rate, setRate] = useState<ReelSpeed>(initialSpeed ?? 1);
  const pickRate = (next: ReelSpeed) => { setRate(next); onSpeed?.(next); };
  // -1: the opening face-off, before the first beat.
  const [index, setIndex] = useState(() => Math.max(-1, Math.min(initialBeat, beats.length - 1)));
  const [impact, setImpact] = useState(false);
  const last = beats.length - 1;
  const beat = index >= 0 ? beats[index] : null;
  const finished = index >= last;
  const onBreak = finished && beat?.kind === "break";
  const previousHp = index > 0 ? beats[index - 1].hp : start;
  const hp = beat && (impact || beat.kind !== "attack") ? beat.hp : previousHp;
  const poses = posesFor(beat, impact, hp, fighters);
  const { knockout, stamped, scale, cutHold } = useKnockoutHold(finished ? beat : null, playbackScale(speeds, rate, fast));
  const played = useWatchedClock(onWatched);
  const paidOff = stamped && !onBreak ? payoff : null;


  useEffect(() => { onBeat?.(index); }, [index, onBeat]);

  // Walk the beats on a timer: each strike winds up, lands at IMPACT, then the next beat starts.
  useEffect(() => {
    if (finished) return;
    // Step: a beat plays its strike, then waits for Next beat.
    const stepping = speeds && rate === 0 && index >= 0;
    const length = holdMs(beats, index, fighters, Boolean(opening?.some(Boolean)), Boolean(calls?.[index]?.length));
    const timers: number[] = [];
    if (beat?.kind === "attack" && !impact) timers.push(window.setTimeout(() => setImpact(true), reelLandsAtMs(beat, beats[index + 1]) * scale));
    if (!stepping) timers.push(window.setTimeout(() => { played(length * scale); setImpact(false); setIndex(index + 1); }, length * scale));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [index, fast, finished, rate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Paper Foley for each beat (the player's sound settings apply); none with motion off.
  useEffect(() => {
    if (still || !beat) return;
    if (beat.kind === "attack" && !impact) playFoley("whoosh", 0.5);
    else if (beat.kind === "attack") playFoley(beat.blocked ? "stamp" : beat.damage >= 7 ? "tear-heavy" : beat.damage > 0 ? "snap" : "tick", 0.7);
    else if (beat.kind === "promotion") playFoley("chime", 0.6);
    else if (beat.kind === "finish") playFoley(beat.reason === "knockout" ? "knockout" : "bell");
  }, [index, impact]); // eslint-disable-line react-hooks/exhaustive-deps

  // The big moments Ringside nudges you at (SM2-139), without moving focus or timing you out: your fighter at 30% HP or
  // less, or the opponent at 25% or less.
  const momentAt = (at: readonly [number, number]) => onTakeOver && !finished && index >= 0 ? bigMomentFor(at, fighters) : null;
  const bigMoment = momentAt(hp);
  /** The event index of the beat on screen (the opening face-off is before the first). */
  const takeOverAt = () => onTakeOver?.(beat && "at" in beat ? beat.at : -1);
  const skip = () => { if (index < last) onSkip?.((last - Math.max(index, 0)) / Math.max(1, beats.length)); cutHold(); setImpact(false); setIndex(last); };
  const stepOn = () => { played(holdMs(beats, index, fighters, false, false) * scale); setImpact(false); setIndex((now) => Math.min(last, now + 1)); };
  // A screen reader hears one line a bout, not a hit (A11Y-D26): only Step, where the player asks for each beat, reads it.
  const stepping = speeds && rate === 0;
  // The spoken line's offer comes from the beat's own HP (the round's end, as spokenLine reads it), not the plates on screen,
  // which catch up a moment later: the line is decided once a beat, so it is never said again with the offer added.
  const beatHp = beats[index] && "hp" in beats[index] ? beats[index].hp : null;
  const spoken = useSpokenLine(beats, index, fighters, cardName, resumedAt, inline, beatHp ? offerWords(momentAt(beatHp), fighters) : null);
  const finishRef = useRef<HTMLButtonElement>(null);
  // Inline, the finish button takes focus only from inside the reel (or the page body): never from a control beside it.
  useEffect(() => { if (finished && !onBreak && (!inline || focusIsWithin(dialogRef.current))) finishRef.current?.focus(); }, [finished, onBreak]); // eslint-disable-line react-hooks/exhaustive-deps
  // Auto-continue closes the reel itself; only Stay or the player's own keyboard focus keeps it (reel-auto-close.tsx).
  const autoClose = useAutoClose({ reel: dialogRef, heading: headingRef, finish: finishRef }, stamped && !onBreak, closeAfterMs, onClose);

  // Talk on show: the opening lines before the first beat, the closing lines once the bout is over.
  const talk = index < 0 ? opening : finished && beat?.kind === "finish" ? closing : undefined;
  const called = index >= 0 ? calls?.[index] : undefined;

  /** Escape: leave a watch-it-back reel; otherwise skip to the end, then close (nothing on a coaching break). */
  const onEscape = () => { if (onDismiss) onDismiss(); else if (onBreak) return false; else if (finished) onClose(); else skip(); return true; };
  const className = `bout-reel${inline ? " bout-reel--inline" : ""}${still ? " is-still" : ""}${fast ? " is-fast" : ""}`;
  const style = { "--reel-speed": speeds ? rate || 2 : fast ? 2 : 1 } as CSSProperties;
  const Host = inline ? "section" : "dialog";
  const hostProps = inline
    ? { onKeyDown: (event: KeyboardEvent) => { if (event.key === "Escape" && onEscape()) { event.preventDefault(); event.stopPropagation(); } } }
    : { onCancel: (event: { preventDefault(): void }) => { event.preventDefault(); onEscape(); }, onClick: onDismiss ? (event: { target: unknown; currentTarget: unknown }) => { if (event.target === event.currentTarget) onDismiss(); } : undefined };
  const strip = (beat?.status ?? startStatus) && <ReelStatusStrip key="strip" status={(beat?.status ?? startStatus)!} round={beat?.round ?? 1} hp={hp} fighters={fighters} />;
  const holding = closeAfterMs !== undefined && !onBreak;
  // Stay and a host's ticker, after the slot a host's own control renders into first (Story's Stop autopilot on a
  // phone, app/story/story-stopbar.tsx): their buttons share a row over their notes, scrolling on their own when short.
  // Larger text on a short phone: the trailing row may fold to its first line and More (useStageRoom's foldTrailing).
  const [unfolded, setUnfolded] = useState(false);
  const unfold = () => {
    // Focus goes to the first control More shows (a button, never a line of text), else the row's first one showing.
    const row = dialogRef.current?.querySelector<HTMLElement>(":scope > .bout-reel__after");
    const first = row?.querySelector<HTMLElement>("button[data-folded], [data-folded] button");
    setUnfolded(true);
    requestAnimationFrame(() => (first ?? [...(row?.querySelectorAll<HTMLElement>("button:not(.bout-reel__more)") ?? [])].find((button) => button.getClientRects().length > 0))?.focus());
  };
  const after = (holding || ticker || !inline) && <div key="after" className="bout-reel__after">
    {!inline && <div className="bout-reel__slot" />}
    {holding && <AutoCloseBar {...autoClose} finishLabel={finishLabel} />}
    {ticker && <div className="bout-reel__ticker">{ticker}</div>}
    {!inline && <button type="button" className="button ghost bout-reel__more" aria-expanded={unfolded} onClick={unfold}>More</button>}
  </div>;
  const controls = <ReelControls key="controls" finished={finished} onBreak={onBreak} between={between} finishRef={finishRef} finishLabel={finishLabel} aside={aside} onClose={onClose}
    speeds={speeds} rate={rate} pickRate={pickRate} stepOn={stepOn} fast={fast} toggleFast={() => { setFast(!fast); onSpeed?.(fast ? 1 : 2); }}
    onTakeOver={onTakeOver ? takeOverAt : undefined} bigMoment={bigMoment} fighters={fighters} skip={skip} skipLabel={skipLabelFor(beats[last])} />;
  return <Host ref={dialogRef as never} className={className} style={style} data-fit={beside ? "beside" : undefined} data-more={unfolded ? "open" : undefined} aria-labelledby={titleId} {...hostProps}>
    <header className="bout-reel__head">
      <span className="eyebrow">{eyebrow ?? `Auto-battle · ${place}`}</span>
      <h2 id={titleId} ref={headingRef} tabIndex={-1}>{fighters[0].name} <em>vs</em> {fighters[1].name}</h2>
      <span className="bout-reel__round">{beat ? `Round ${beat.round}` : `Round ${resumedAt ?? 1}`}</span>
      {onDismiss && <button type="button" className="bout-reel__close" aria-label={dismissLabel} onClick={onDismiss}><span aria-hidden="true">✕</span></button>}
    </header>
    <BoutReel fighters={fighters} poses={poses} beat={beat} impact={impact} hp={hp} hpBefore={previousHp} beatKey={index} lines={talk}
      stamp={stamped && beat?.kind === "finish" ? stamp ?? (beat.winner === 0 ? "Won" : "Lost") : null} ko={knockout ? KO_WORD : null} calm={scale <= 0.25}>
      {called && called.length > 0 && <div className="reel-calls" key={`calls-${index}`} aria-hidden="true">{called.map((line) => <p key={line.id} className={`reel-call reel-call--${line.voice}`}>
        <img src={AVATAR_IMAGES[ANNOUNCERS[line.voice].avatar as AvatarKey]} alt="" /><span><b>{ANNOUNCERS[line.voice].name}</b>{line.text}</span>
      </p>)}</div>}
    </BoutReel>
    {!sideways && strip}
    <p className="sr-only" aria-live="polite">{stepping ? "" : spoken}</p>
    {/* Held to its lines, the line gives way inside the card's name, so it still ends on the result ("… for 1"). */}
    <p className="bout-reel__caption" aria-live={stepping ? "polite" : "off"}><ClippedLine text={!beat && resumedAt ? `Handed back, round ${resumedAt}: your agent plays on.` : captionFor(beat, fighters, cardName, blockedRun(beats, index))} give={lineGives(fighters, beat?.kind === "attack" ? cardName(beat.card) : null, winnerOf(beat, fighters))} keep={winnerOf(beat, fighters)} />
      {talk && <span className="sr-only">{talk.map((line, side) => line ? ` ${fighters[side].name}: “${line}”` : "").join("")}</span>}
      {(called || beat?.folded) && <span className="sr-only">{beat?.folded?.map((rider) => ` ${captionFor(rider, fighters, cardName)}`).join("")}{called?.map((line) => ` ${ANNOUNCERS[line.voice].name}: ${line.text}`).join("")}</span>}</p>
    <div className="bout-reel__progress" aria-hidden="true"><i style={{ width: `${((index + 1) / beats.length) * 100}%` }} /></div>
    <p className="sr-only" aria-live="polite">{stamped && !onBreak ? [stampSaid, paidOff && payoffSentence(paidOff)].filter(Boolean).join(" ") : ""}</p>
    {finished && !onBreak && payoff && <ReelPayoff payoff={payoff} waiting={!stamped} />}
    {trailing || beside ? [controls, after, sideways && strip] : [after, controls]}
  </Host>;
}

/** The big moments Ringside nudges you at (SM2-139): your fighter at 30% HP or less, or the opponent at 25% or less. */
const bigMomentFor = (at: readonly [number, number], fighters: readonly [ReelFighter, ReelFighter]): "yours" | "theirs" | null =>
  at[0] <= fighters[0].maxHp * 0.3 ? "yours" : at[1] <= fighters[1].maxHp * 0.25 ? "theirs" : null;

/** The names a line held to its lines gives way inside, in turn (ClippedLine): the fighters', the longer first (the
 *  plates name them too), then the card played, so it still ends on the result (lead: the caption follow-up). At the
 *  finish the result is who won: the winner's name gives way last (lead, #704). */
const lineGives = (fighters: readonly [ReelFighter, ReelFighter], card: string | null, winner: string | null = null) => [
  ...fighters.map((fighter) => fighter.name).filter((name) => name !== winner).sort((a, b) => b.length - a.length),
  ...(card ? [card] : []), ...(winner ? [winner] : []),
];

/** The name of the finish's winner (null on any other beat, or a bout with none). */
const winnerOf = (beat: ReelBeat | null | undefined, fighters: readonly [ReelFighter, ReelFighter]) =>
  beat?.kind === "finish" && beat.winner !== null ? fighters[beat.winner].name : null;

/** The words of a big moment's offer (Take over, or finish it yourself), or null when there is none. */
const offerWords = (bigMoment: "yours" | "theirs" | null, fighters: readonly [ReelFighter, ReelFighter]) =>
  bigMoment && (bigMoment === "yours" ? `${fighters[0].name} is in trouble: take over?` : `${fighters[1].name} is nearly down: finish it yourself?`);

/**
 * The reel's one spoken line (app/mat/bout-reel.ts spokenLine), kept between the moments it changes so nothing is said
 * twice. A modal reel's heading already names the bout when it takes focus, so the opening line is only an inline
 * reel's; it is set a moment after the reel appears, because a live region says nothing it was born with.
 */
function useSpokenLine(beats: readonly ReelBeat[], index: number, fighters: readonly [ReelFighter, ReelFighter], cardName: (id: string) => string, resumedAt: number | undefined, inline: boolean, offer: string | null) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setReady(true), 120); return () => window.clearTimeout(timer); }, []);
  const said = useRef("");
  const line = index < 0 && !inline ? "" : spokenLine(beats, index, fighters, cardName, resumedAt);
  // A big moment's offer joins the line it comes with (the end of the round), one announcement, not one more line a bout.
  if (line !== null) said.current = offer ? `${line} ${offer}` : line;
  return ready ? said.current : "";
}

/** The playback rate as a factor on every duration (Step plays a beat at 2x, then waits for Next beat). */
const playbackScale = (speeds: boolean, rate: ReelSpeed, fast: boolean) => speeds ? (rate === 0 ? 0.5 : 1 / rate) : fast ? 0.5 : 1;

/** How long beat `index` holds at 1x (-1: the opening face-off), with an announcer's call read on top. */
function holdMs(beats: ReelBeat[], index: number, fighters: [Fighter, Fighter], talking: boolean, called: boolean) {
  if (index < 0) return talking ? TALKING_REEL_OPENING_MS : REEL_OPENING_MS;
  return reelBeatMs(beats[index], beats[index + 1], [fighters[0].maxHp, fighters[1].maxHp]) + (called ? CALL_MS : 0);
}

/** Upright phones and short upright screens, where the pop-up reel is one column that fits the screen (bout-reel-dialog.css). */
const SHORT_UPRIGHT = "(orientation: portrait) and (max-height: 720px), (orientation: portrait) and (max-width: 600px)";
/** A phone held sideways: the stage beside the heading, caption and controls, the strip under both. */
const SHORT_SIDEWAYS = "(orientation: landscape) and (max-height: 420px)";
/** Sideways, the room the controls keep before the trailing row beside them takes more than its first row: the
 *  finish-it offer's line, its choice and the playback row (about 131px in CI's fonts); the trailing row's two rows
 *  (Stop autopilot, Stay, Stop after; About pay) then show whole on a phone on its side (UX desk, PR 671). */
const CONTROLS_KEEP = 140;
/** Under this height a fighter's effect tabs give way to one count chip at its feet and its Rush Order sticker sits
 *  small beside its head (UX desk, PR 695: at 320x568 they covered the figure). */
const SMALL_FIGHTER = 160;

/**
 * On an upright phone or short screen the pop-up reel shows its heading, stage, status strip, caption and controls at
 * once, the stage taking what the others leave of its height. Sideways the stage is its height less the strip, and the
 * column beside it scrolls its controls on their own when a beat adds to them (the finish-it offer). This keeps
 * `--reel-stage-room` (sideways `--reel-controls-room`) at that as the caption, the controls (Step adds a row) or the
 * screen change. Upright the stage leaves room for Stay and the ticker whole, so nothing scrolls inside the reel (a
 * scrolled reel once hid its heading under Story's Stop bar, #630). Measured before paint, and flushed from observers,
 * so a first frame is laid out as it settles. Returns whether a tablet or desktop reel is beside its stage (data-fit).
 */
function useStageRoom(reelRef: { current: HTMLElement | null }, popUp: boolean) {
  // A tablet or desktop reel whose rows outgrew its box (Story's Stop bar above it) is laid out as a phone held
  // sideways, and stays so while the screen keeps its shape: its fighters keep their size (lead, #671).
  const [beside, setBeside] = useState(false);
  const besideNow = useRef(false);
  useLayoutEffect(() => {
    const reel = reelRef.current;
    if (!reel || !popUp || typeof ResizeObserver === "undefined" || typeof matchMedia === "undefined") return;
    const upright = matchMedia(SHORT_UPRIGHT), sideways = matchMedia(SHORT_SIDEWAYS);
    const layBeside = (on: boolean) => { if (besideNow.current !== on) { besideNow.current = on; setBeside(on); } };
    const measure = () => {
      const part = (name: string) => reel.querySelector<HTMLElement>(`:scope > .${name}`);
      const [stage, controls, strip, head] = [part("bout-reel__stage"), part("bout-reel__controls"), part("reel-status"), part("bout-reel__head")];
      const after = part("bout-reel__after");
      if (upright.matches && stage && controls) {
        fitColumn(reel, stage, after);
      } else if (sideways.matches && controls && strip && head) {
        fitSideways(reel, { controls, strip, head, after });
      } else if (controls && strip && head && (besideNow.current || reel.scrollHeight > reel.clientHeight + 1)) {
        layBeside(true);
        fitSideways(reel, { controls, strip, head, after });
      } else {
        for (const name of ["--reel-stage-room", "--reel-controls-room", "--reel-after-room"]) reel.style.removeProperty(name);
        delete reel.dataset.tight;
        delete reel.dataset.offerTight;
      }
      markSmallFighters(reel);
    };
    const reshaped = () => { layBeside(false); unfoldTrailing(reel); measure(); };
    const resized = new ResizeObserver(() => flushSync(measure));
    // The trailing rows' own parts too: a "Paused" line grows them inside a box their room may clamp.
    // A host's control portalled into the trailing row later (Stop autopilot) grows it inside a box its room may clamp.
    const trailingRows = new MutationObserver(() => { watch(); flushSync(measure); });
    const watch = () => {
      resized.disconnect();
      resized.observe(reel);
      for (const row of reel.querySelectorAll(":scope > :not(.bout-reel__stage), :scope > .bout-reel__after > * > *")) resized.observe(row);
      trailingRows.disconnect();
      const after = reel.querySelector(":scope > .bout-reel__after");
      if (after) trailingRows.observe(after, { childList: true, subtree: true });
    };
    const rows = new MutationObserver(() => { watch(); flushSync(measure); });
    watch();
    rows.observe(reel, { childList: true });
    for (const query of [upright, sideways]) query.addEventListener("change", reshaped);
    window.addEventListener("resize", reshaped);
    // A fighter's image loading in changes the room its floor needs (keepFighterFloor).
    reel.addEventListener("load", measure, true);
    return () => { resized.disconnect(); rows.disconnect(); trailingRows.disconnect(); window.removeEventListener("resize", reshaped); reel.removeEventListener("load", measure, true); for (const query of [upright, sideways]) query.removeEventListener("change", reshaped); };
  }, [popUp]); // eslint-disable-line react-hooks/exhaustive-deps
  return beside;
}

/**
 * A phone held sideways, or a reel laid out beside its stage: the stage the reel's height less the strip; beside it the heading, the line and the controls,
 * then the trailing row, given what the controls keep (the finish-it offer whole) but never less than its first row
 * (Stop autopilot on a phone).
 */
function fitSideways(reel: HTMLElement, { controls, strip, head, after }: Record<"controls" | "strip" | "head", HTMLElement> & { after: HTMLElement | null }) {
  const room = Math.max(0, Math.floor(reel.clientHeight - strip.getBoundingClientRect().height)), above = controls.offsetTop - head.offsetTop;
  const needed = after?.scrollHeight ?? 0;
  const trailing = Math.min(needed, Math.max(firstRow(after), room - above - Math.min(CONTROLS_KEEP, controlsNeed(controls))));
  reel.style.setProperty("--reel-stage-room", `${room}px`);
  reel.style.setProperty("--reel-controls-room", `${Math.max(0, room - above - trailing)}px`);
  reel.style.setProperty("--reel-after-room", `${trailing}px`);
}

/**
 * A reel laid out as one column the height of its box: the trailing rows (Stop autopilot on a phone, Stay, the ticker)
 * show whole and the stage takes what the rest leave (lead and owner, PR 692: nothing scrolls inside the reel; the
 * fighters' least height at each size is reel-finish-check's).
 */
function fitColumn(reel: HTMLElement, stage: HTMLElement, after: HTMLElement | null) {
  const shared = reel.clientHeight - flowEnd(reel) + stage.offsetHeight + (after?.offsetHeight ?? 0);
  const room = Math.max(0, shared - (after?.scrollHeight ?? 0));
  reel.style.setProperty("--reel-stage-room", `${room}px`);
  reel.style.setProperty("--reel-after-room", `${Math.max(0, shared - room)}px`);
  keepFighterFloor(reel, stage, room, after);
}

/**
 * The room a fighter's floor needs comes from the beat's line, never from the fighters (lead, PR 695): when the stage
 * would stand its shorter fighter under its floor (reel-fighter-floors.ts), the finish-it offer's line keeps to one
 * (`data-offer-tight`), then the beat's line too (`data-tight`, still read whole); each lets go only once two of its
 * lines are spare again, so it never flickers between the two.
 */
function keepFighterFloor(reel: HTMLElement, stage: HTMLElement, room: number, after: HTMLElement | null) {
  const drawn = [...stage.querySelectorAll<HTMLImageElement>(".reel-standee img")].filter((image) => image.complete && image.naturalHeight > 0);
  if (!drawn.length) return;
  // This phone's own floor (the shared table), so a 320-wide phone never folds to keep a 360-wide phone's 200px.
  const floor = stage.offsetHeight - Math.min(...drawn.map((image) => image.offsetHeight)) + uprightFighterFloor(innerWidth);
  const caption = reel.querySelector<HTMLElement>(":scope > .bout-reel__caption");
  const line = caption ? parseFloat(getComputedStyle(caption).lineHeight) || 20 : 20;
  // The second lever (larger text, lead PR 695): the line already at one and the stage still short, the trailing row
  // folds to its first line and More, never an inner scroll. Once folded it stays so until the screen reshapes.
  if (room < floor && "tight" in reel.dataset && after && !("fold" in reel.dataset) && reel.dataset.more !== "open") foldTrailing(reel, after);
  if (reel.dataset.more === "open") unfoldTrailing(reel);
  // The finish-it offer's own line gives way first (lead: the caption follow-up), to one line that still ends on its
  // question (ClippedLine); then the caption. Each lets go, the caption first, only with two of its lines spare: the
  // second line costs more than one line-height where the caption keeps a two-line minimum (larger text), and less
  // margin would flicker between the two.
  const offer = reel.querySelector<HTMLElement>(":scope > .bout-reel__controls .bout-reel__nudge");
  const offerLine = offer ? parseFloat(getComputedStyle(offer).lineHeight) || 16 : 0;
  if (!offer) delete reel.dataset.offerTight;
  if (room < floor) {
    // The caption may have given way already, before the offer came up: the offer's line still keeps to one.
    if (offer && !("offerTight" in reel.dataset) && offer.offsetHeight > 1.5 * offerLine) reel.dataset.offerTight = "";
    else reel.dataset.tight = "";
  } else if ("tight" in reel.dataset) {
    if (room - 2 * line >= floor) delete reel.dataset.tight;
  } else if (room - 2 * offerLine >= floor) delete reel.dataset.offerTight;
}

/**
 * A fighter this small is mostly covered by its effects' tabs and stickers: the reel moves them off the figure
 * (`data-small`). Judged as drawn (a picture fitted to a narrow box stands shorter than the box), in every layout, so a
 * reel turned on its side keeps it only while it still applies (code desk, PR 698).
 */
function markSmallFighters(reel: HTMLElement) {
  const drawn = [...reel.querySelectorAll<HTMLImageElement>(":scope > .bout-reel__stage .reel-standee img")].filter((image) => image.complete && image.naturalHeight > 0);
  if (!drawn.length) return;
  const standing = Math.min(...drawn.map((image) => Math.min(image.offsetHeight, (image.offsetWidth * image.naturalHeight) / image.naturalWidth)));
  if (standing < SMALL_FIGHTER) reel.dataset.small = ""; else delete reel.dataset.small;
}

/** The height the controls' own rows take, their padding included: less than their room once a beat leaves fewer
 *  (the finish), so the trailing row beside them can show whole. */
function controlsNeed(controls: HTMLElement) {
  // Drawn rows only: a screen reader's own line (.sr-only, 1px) is no row.
  const rows = [...controls.children].map((row) => row.getBoundingClientRect()).filter((box) => box.height > 1);
  if (!rows.length) return 0;
  const style = getComputedStyle(controls);
  return Math.ceil(Math.max(...rows.map((box) => box.bottom)) - Math.min(...rows.map((box) => box.top)) + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom));
}

/** Folds the trailing row to what fits on its first line beside More (shown by `data-fold`); the rest is marked
 *  `data-folded`, kept in order: once one item folds, every one after it does. */
function foldTrailing(reel: HTMLElement, after: HTMLElement) {
  const more = after.querySelector<HTMLElement>(":scope > .bout-reel__more");
  // Only controls fold (a button, or the wrapper a host's button sits in): a status line ("Paused · …") or a live
  // region stays shown and heard (code desk, PR 700).
  const items = [...after.querySelectorAll<HTMLElement>(":scope > * > *")]
    .filter((item) => item.offsetWidth > 0 && (item.matches("button") || item.querySelector("button")) && !item.matches("[role=status], [aria-live]"));
  const style = getComputedStyle(after);
  const width = after.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), gap = parseFloat(style.columnGap) || 0;
  // More is laid out unseen until the row folds, so its width is known before anything is hidden.
  let used = more?.offsetWidth ?? 0, folding = false;
  const folded = items.filter((item, index) => {
    folding ||= index > 0 && used + gap + item.offsetWidth > width;
    if (!folding) used += gap + item.offsetWidth;
    return folding;
  });
  // More only shows when it has something to show (code desk, PR 700).
  if (!folded.length) return;
  for (const item of folded) item.dataset.folded = "";
  reel.dataset.fold = "";
}

function unfoldTrailing(reel: HTMLElement) {
  delete reel.dataset.fold;
  for (const item of reel.querySelectorAll<HTMLElement>("[data-folded]")) delete item.dataset.folded;
}

/** The height of a trailing row's first line, its padding above included: what it keeps in view however short the
 *  reel (Story's Stop autopilot on a phone, else Stay). */
function firstRow(after: HTMLElement | null) {
  const first = after?.querySelector<HTMLElement>("button");
  if (!after || !first) return 0;
  return Math.ceil(first.getBoundingClientRect().bottom - after.getBoundingClientRect().top + after.scrollTop);
}

/** Where the reel's last row in its flow ends, from the reel's top: a bar pinned to the screen (Story's Stop autopilot)
 *  and text a screen reader alone gets are out of the flow. */
function flowEnd(reel: HTMLElement) {
  let end = 0;
  for (const row of reel.children) {
    if (!(row instanceof HTMLElement) || row.classList.contains("sr-only") || getComputedStyle(row).position === "fixed") continue;
    end = Math.max(end, row.offsetTop + row.offsetHeight);
  }
  return end;
}

/** The reel's clock of time played on screen: `played(ms)` adds a beat that played out and reports the total in seconds. */
function useWatchedClock(onWatched?: (seconds: number) => void) {
  const total = useRef(0);
  return (ms: number) => { total.current += ms; onWatched?.(Math.round(total.current) / 1000); };
}

/**
 * A knockout holds its K.O. before the stamp says who won (app/mat/impact.ts), with reduced motion too: it is a pause.
 * `finish`: the beat on screen once the reel has finished (null before). `scale`: the playback rate as a factor.
 */
function useKnockoutHold(finish: ReelBeat | null, scale: number) {
  const knockout = finish?.kind === "finish" && (finish.reason === "knockout" || finish.reason === "simultaneous-knockout");
  const [koHeld, setKoHeld] = useState(false);
  // Skip to the end goes straight to the stamp; a reel taken back from its finish holds the K.O. again next time.
  const [cut, setCut] = useState(false);
  useEffect(() => {
    if (!knockout) { setKoHeld(false); setCut(false); return; }
    const timer = window.setTimeout(() => setKoHeld(true), KO_HOLD_MS * scale);
    return () => window.clearTimeout(timer);
  }, [knockout]); // eslint-disable-line react-hooks/exhaustive-deps
  const held = koHeld || cut;
  return { knockout: knockout && !held, stamped: Boolean(finish) && (!knockout || held), scale, cutHold: () => setCut(true) };
}

/** Whether focus is inside `element` (or nowhere in particular: on the page body). */
/** The Skip button's words: to the end, or to the pause the reel stops at (the host's own words for it, if it has any). */
const skipLabelFor = (last: ReelBeat | undefined) => last?.kind === "break" ? last.skipLabel ?? "Skip to coaching break" : "Skip to the end";

const focusIsWithin = (element: HTMLElement | null) => !document.activeElement || document.activeElement === document.body || Boolean(element?.contains(document.activeElement));

/** The reel's footer: the speed control, Take over and Skip while it plays; on a break the host's call; then the finish button. */
function ReelControls({ finished, onBreak, between, finishRef, finishLabel, aside, onClose, speeds, rate, pickRate, stepOn, fast, toggleFast, onTakeOver, bigMoment, fighters, skip, skipLabel }: {
  finished: boolean; onBreak: boolean; between?: ReactNode; finishRef: { current: HTMLButtonElement | null }; finishLabel: string; aside?: { label: string; onPress: () => void }; onClose: () => void;
  speeds: boolean; rate: ReelSpeed; pickRate: (next: ReelSpeed) => void; stepOn: () => void; fast: boolean; toggleFast: () => void;
  onTakeOver?: () => void; bigMoment: "yours" | "theirs" | null; fighters: [Fighter, Fighter]; skip: () => void; skipLabel: string;
}) {
  const footer = useRef<HTMLElement>(null);
  const more = useScrollEdges(footer, "block");
  const offer = offerWords(bigMoment, fighters);
  const playback = <Fragment key="playback">
    {!finished && !speeds && <button type="button" className="button ghost" aria-pressed={fast} onClick={toggleFast}>{fast ? "Normal speed" : "2× speed"}</button>}
    {!finished && speeds && <div className="bout-reel__speeds" role="radiogroup" aria-label="Playback speed" onKeyDown={radioArrowKeys}>
      {REEL_SPEEDS.map((value) => <button key={value} type="button" role="radio" aria-checked={rate === value} tabIndex={rate === value ? 0 : -1} className="button ghost" onClick={() => pickRate(value)}>{SPEED_WORDS[value]}</button>)}
    </div>}
    {!finished && speeds && rate === 0 && <button type="button" className="button primary" onClick={stepOn}>Next beat</button>}
  </Fragment>;
  // The choice comes first while the offer is up (Tab reaches it as it is seen), after the playback row otherwise. It moves,
  // the playback row never does: React refocuses a focused node it moves (Next beat, in Step), and a browser scrolls every
  // box to a refocused node it cannot see whole, the reel itself included, which took the stage and heading off its top.
  const choiceRow = (key: string) => <Fragment key={key}>
    {offer && <p className="bout-reel__nudge" aria-hidden="true"><ClippedLine text={offer} give={lineGives(fighters, null)} spoken={false} /></p>}
    {!finished && onTakeOver && <button type="button" className={`button ${bigMoment ? "primary" : "ghost"} bout-reel__takeover`} onClick={onTakeOver}>Take over</button>}
    {!finished && <button type="button" className="button ghost bout-reel__skip" onClick={skip}>{skipLabel}</button>}
  </Fragment>;
  return <footer ref={footer} className={`bout-reel__controls${more.end ? " has-more-after" : ""}`}>
    {/* The offer is never announced by moving focus. While the reel plays, it is said with the round-end line (the reel's
        one spoken line, useSpokenLine); in Step, where that line is silent and the caption reads each beat, it is said
        here as it fires. The line on screen is the same words, read once. */}
    <p className="sr-only" aria-live="polite">{speeds && rate === 0 ? offer || "" : ""}</p>
    {/* While the offer is up it comes first, with its choice (Take over, Skip) right under it, in the order Tab reaches them. */}
    {[offer ? choiceRow("choice-first") : null, playback, offer ? null : choiceRow("choice-last")]}
    {onBreak && between}
    {finished && !onBreak && <button type="button" ref={finishRef} className="button primary bout-reel__finish" onClick={onClose}>{finishLabel} <span aria-hidden="true">→</span></button>}
    {finished && !onBreak && aside && <button type="button" className="button ghost bout-reel__aside" onClick={aside.onPress}>{aside.label}</button>}
  </footer>;
}

/**
 * The watched bout's status strip (Story Mode's Ringside, SM2-132): the round, both fighters' HP, Belt and training
 * stripes, Momentum where the printing has it, the location in play and how many cards the opponent holds. It follows
 * the beat on screen; a screen reader reads it as one line per change. It never scrolls: on a short phone it shows the
 * key three and keeps the rest as text (bout-reel-dialog.css). The group and its name sit on a wrapper: a role on the
 * <dl> would replace the list and orphan its label and value pairs.
 */
function ReelStatusStrip({ status, round, hp, fighters }: { status: ReelStatus; round: number; hp: [number, number]; fighters: [Fighter, Fighter] }) {
  const pips = (count: number) => (count > 0 ? ` ${"●".repeat(Math.min(count, 5))}` : "");
  // Momentum: each fighter's, then the cap they build to (the same all bout: a short phone keeps it as text only).
  const momentum = status.momentum && <>{`${status.momentum[0]} · ${status.momentum[1]}`}{status.momentumCap ? <span className="reel-status__cap">{` / ${status.momentumCap}`}</span> : null}</>;
  const facts: [fact: string, label: string, value: ReactNode][] = [
    ["round", "Round", String(round)],
    ["hp", "HP", `${hp[0]} · ${hp[1]}`],
    ["belt", "Belt", `${status.belts[0]}${pips(status.stripes[0])} · ${status.belts[1]}${pips(status.stripes[1])}`],
    ...(momentum ? [["momentum", "Momentum", momentum] as [string, string, ReactNode]] : []),
    ["location", "Location", status.location ?? "None in play"],
    ["hand", `${fighters[1].name.split(",")[0]}'s hand`, `${status.hands[1]} card${status.hands[1] === 1 ? "" : "s"}`],
  ];
  return <div className="reel-status" role="group" aria-label="Bout status">
    <dl className="reel-status__facts">
      {facts.map(([fact, label, value]) => <div key={fact} data-fact={fact}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  </div>;
}

/**
 * Whether a box that scrolls has more to show before or after what is in view, along `axis` (the strip's one line on
 * the shortest phones, sideways; the controls beside a sideways stage, down): its edge fades on that side. The strip
 * also takes a tab stop only while there is more, so a keyboard can scroll it.
 */
function useScrollEdges(boxRef: { current: HTMLElement | null }, axis: "inline" | "block" = "inline") {
  const [edges, setEdges] = useState({ start: false, end: false });
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const [scrolled, shown, whole] = axis === "inline" ? [box.scrollLeft, box.clientWidth, box.scrollWidth] : [box.scrollTop, box.clientHeight, box.scrollHeight];
      const start = scrolled > 1, end = scrolled + shown < whole - 1;
      setEdges((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    const resized = new ResizeObserver(measure);
    const watch = () => { resized.disconnect(); resized.observe(box); for (const part of box.children) resized.observe(part); };
    const parts = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => { watch(); measure(); });
    watch();
    parts?.observe(box, { childList: true });
    box.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => { resized.disconnect(); parts?.disconnect(); box.removeEventListener("scroll", measure); };
  }, [axis]); // eslint-disable-line react-hooks/exhaustive-deps
  return edges;
}
