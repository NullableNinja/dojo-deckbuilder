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
import { closeModal, openModal } from "../ui/modal-dialog";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cardMotionDisabled } from "../cards/card-motion";
import { playFoley } from "../ui/paper-foley";
import { BEAT_MS, blockedRun, type ReelBeat, type ReelStatus } from "./bout-reel";
import { BoutReel, captionFor, posesFor, type ReelFighter } from "./bout-reel-stage";
import { ANNOUNCERS, type CommentaryLine } from "./commentary";
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import type { AvatarKey } from "../platform/user-preferences";
import { radioArrowKeys } from "../ui/radio-keys";
import "./bout-reel-dialog.css";

const IMPACT = 0.45;
const OPENING_MS = 700;
/** With lines to read before the bell, the opening holds long enough to read them; a beat with a call holds longer. */
const TALKING_OPENING_MS = 3600;
const CALL_MS = 1100;

/** Each side's line, left then right; null when that fighter says nothing. */
export type ReelTalk = [string | null, string | null];

type Fighter = ReelFighter;

/** Ringside's playback rates (SM2-135): 0 is Step (one beat per press). Skip is its own button. */
const REEL_SPEEDS = [0, 1, 2, 4] as const;
type ReelSpeed = (typeof REEL_SPEEDS)[number];
const SPEED_WORDS: Record<ReelSpeed, string> = { 0: "Step", 1: "1×", 2: "2×", 4: "4×" };

export function BoutReelDialog({ beats, fighters, start, place, cardName, onClose, between, stamp, eyebrow, opening, closing, calls, finishLabel = "See the report", fastStart = false, closeAfterMs, ticker, startStatus, speed: initialSpeed, onSpeed, onSkip, onDismiss, dismissLabel = "Close the replay", onTakeOver, resumedAt, initialBeat = -1, onBeat }: {
  beats: ReelBeat[]; fighters: [Fighter, Fighter]; start: [number, number]; place: string; cardName: (id: string) => string; onClose: () => void;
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
  /** Start at 2× (auto-continue's Watch view). */
  fastStart?: boolean;
  /** Close on its own this long after the finish (auto-continue moves on); the button still closes it at once. */
  closeAfterMs?: number;
  /** What hosts the reel while it plays: auto-continue's ticker (its log, Stop, Fight the next bout myself). */
  ticker?: ReactNode;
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
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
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

  useEffect(() => {
    const dialog = dialogRef.current;
    openModal(dialog);
    return () => closeModal(dialog);
  }, []);

  useEffect(() => { onBeat?.(index); }, [index, onBeat]);

  // Walk the beats on a timer: each strike winds up, lands at IMPACT, then the next beat starts.
  useEffect(() => {
    if (finished) return;
    // Step: a beat plays its strike, then waits for Next beat.
    const stepping = speeds && rate === 0 && index >= 0;
    const scale = speeds ? (rate === 0 ? 0.5 : 1 / rate) : fast ? 0.5 : 1;
    const length = index < 0 ? (opening?.some(Boolean) ? TALKING_OPENING_MS : OPENING_MS) : BEAT_MS[beats[index].kind] + (calls?.[index]?.length ? CALL_MS : 0);
    const timers: number[] = [];
    if (beat?.kind === "attack" && !impact) timers.push(window.setTimeout(() => setImpact(true), length * IMPACT * scale));
    if (!stepping) timers.push(window.setTimeout(() => { setImpact(false); setIndex(index + 1); }, length * scale));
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
  const bigMoment = onTakeOver && !finished && index >= 0 ? (hp[0] <= fighters[0].maxHp * 0.3 ? "yours" : hp[1] <= fighters[1].maxHp * 0.25 ? "theirs" : null) : null;
  /** The event index of the beat on screen (the opening face-off is before the first). */
  const takeOverAt = () => onTakeOver?.(beat && "at" in beat ? beat.at : -1);
  const skip = () => { if (index < last) onSkip?.((last - Math.max(index, 0)) / Math.max(1, beats.length)); setImpact(false); setIndex(last); };
  const stepOn = () => { setImpact(false); setIndex((now) => Math.min(last, now + 1)); };
  // At 2× and 4× a screen reader hears one line a round, not every beat (SM2-193).
  const perRound = speeds && rate >= 2;
  const roundLine = perRound && beat && (finished || beats[index + 1]?.round !== beat.round) ? `Round ${beat.round}: ${fighters[0].name} ${hp[0]}, ${fighters[1].name} ${hp[1]} HP.` : "";
  const finishRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (finished && !onBreak) finishRef.current?.focus(); }, [finished, onBreak]);
  useEffect(() => {
    if (!finished || onBreak || closeAfterMs === undefined) return;
    const timer = window.setTimeout(onClose, closeAfterMs);
    return () => window.clearTimeout(timer);
  }, [finished, onBreak, closeAfterMs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Talk on show: the opening lines before the first beat, the closing lines once the bout is over.
  const talk = index < 0 ? opening : finished && beat?.kind === "finish" ? closing : undefined;
  const called = index >= 0 ? calls?.[index] : undefined;

  return <dialog ref={dialogRef} className={`bout-reel${still ? " is-still" : ""}${fast ? " is-fast" : ""}`} style={{ "--reel-speed": speeds ? rate || 2 : fast ? 2 : 1 } as CSSProperties} aria-labelledby="bout-reel-title" onCancel={(event) => { event.preventDefault(); if (onDismiss) onDismiss(); else if (onBreak) return; else if (finished) onClose(); else skip(); }}
    onClick={onDismiss ? (event) => { if (event.target === event.currentTarget) onDismiss(); } : undefined}>
    <header className="bout-reel__head">
      <span className="eyebrow">{eyebrow ?? `Auto-battle · ${place}`}</span>
      <h2 id="bout-reel-title">{fighters[0].name} <em>vs</em> {fighters[1].name}</h2>
      <span className="bout-reel__round">{beat ? `Round ${beat.round}` : `Round ${resumedAt ?? 1}`}</span>
      {onDismiss && <button type="button" className="bout-reel__close" aria-label={dismissLabel} onClick={onDismiss}><span aria-hidden="true">✕</span></button>}
    </header>
    <BoutReel fighters={fighters} poses={poses} beat={beat} impact={impact} hp={hp} beatKey={index} lines={talk}
      stamp={finished && beat?.kind === "finish" ? stamp ?? (beat.winner === 0 ? "Won" : "Lost") : null}>
      {called && called.length > 0 && <div className="reel-calls" key={`calls-${index}`} aria-hidden="true">{called.map((line) => <p key={line.id} className={`reel-call reel-call--${line.voice}`}>
        <img src={AVATAR_IMAGES[ANNOUNCERS[line.voice].avatar as AvatarKey]} alt="" /><span><b>{ANNOUNCERS[line.voice].name}</b>{line.text}</span>
      </p>)}</div>}
    </BoutReel>
    {(beat?.status ?? startStatus) && <ReelStatusStrip status={(beat?.status ?? startStatus)!} round={beat?.round ?? 1} hp={hp} fighters={fighters} />}
    {speeds && <p className="sr-only" aria-live="polite">{roundLine}</p>}
    <p className="bout-reel__caption" aria-live={perRound ? "off" : "polite"}>{!beat && resumedAt ? `Handed back, round ${resumedAt}: your agent plays on.` : captionFor(beat, fighters, cardName, blockedRun(beats, index))}
      {talk && <span className="sr-only">{talk.map((line, side) => line ? ` ${fighters[side].name}: “${line}”` : "").join("")}</span>}
      {called && <span className="sr-only">{called.map((line) => ` ${ANNOUNCERS[line.voice].name}: ${line.text}`).join("")}</span>}</p>
    <div className="bout-reel__progress" aria-hidden="true"><i style={{ width: `${((index + 1) / beats.length) * 100}%` }} /></div>
    {ticker && <div className="bout-reel__ticker">{ticker}</div>}
    <footer className="bout-reel__controls">
      {!finished && !speeds && <button type="button" className="button ghost" aria-pressed={fast} onClick={() => { setFast(!fast); onSpeed?.(fast ? 1 : 2); }}>{fast ? "Normal speed" : "2× speed"}</button>}
      {!finished && speeds && <div className="bout-reel__speeds" role="radiogroup" aria-label="Playback speed" onKeyDown={radioArrowKeys}>
        {REEL_SPEEDS.map((value) => <button key={value} type="button" role="radio" aria-checked={rate === value} tabIndex={rate === value ? 0 : -1} className="button ghost" onClick={() => pickRate(value)}>{SPEED_WORDS[value]}</button>)}
      </div>}
      {!finished && speeds && rate === 0 && <button type="button" className="button primary" onClick={stepOn}>Next beat</button>}
      {!finished && onTakeOver && <button type="button" className={`button ${bigMoment ? "primary" : "ghost"} bout-reel__takeover`} onClick={takeOverAt}>Take over</button>}
      {bigMoment && <p className="bout-reel__nudge">{bigMoment === "yours" ? `${fighters[0].name} is in trouble: take over?` : `${fighters[1].name} is nearly down: finish it yourself?`}</p>}
      {!finished && <button type="button" className="button ghost bout-reel__skip" onClick={skip}>{beats[last]?.kind === "break" ? "Skip to coaching break" : "Skip to the end"}</button>}
      {onBreak && between}
      {finished && !onBreak && <button type="button" ref={finishRef} className="button primary" onClick={onClose}>{finishLabel} <span aria-hidden="true">→</span></button>}
    </footer>
  </dialog>;
}

/**
 * The watched bout's status strip (Story Mode's Ringside, SM2-132): the round, both fighters' HP, Belt and training
 * stripes, Momentum where the printing has it, the location in play and how many cards the opponent holds. It follows
 * the beat on screen; a screen reader reads it as one line per change.
 */
function ReelStatusStrip({ status, round, hp, fighters }: { status: ReelStatus; round: number; hp: [number, number]; fighters: [Fighter, Fighter] }) {
  const pips = (count: number) => (count > 0 ? ` ${"●".repeat(Math.min(count, 5))}` : "");
  const facts: [string, string][] = [
    ["Round", String(round)],
    ["HP", `${hp[0]} · ${hp[1]}`],
    ["Belt", `${status.belts[0]}${pips(status.stripes[0])} · ${status.belts[1]}${pips(status.stripes[1])}`],
    ...(status.momentum ? [["Momentum", `${status.momentum[0]} · ${status.momentum[1]}${status.momentumCap ? ` / ${status.momentumCap}` : ""}`] as [string, string]] : []),
    ["Location", status.location ?? "None in play"],
    [`${fighters[1].name.split(",")[0]}'s hand`, `${status.hands[1]} card${status.hands[1] === 1 ? "" : "s"}`],
  ];
  return <dl className="reel-status" aria-label="Bout status">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
