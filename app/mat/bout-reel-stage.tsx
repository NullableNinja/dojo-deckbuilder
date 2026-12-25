// The bout reel's stage, shared by the modal reel (app/mat/bout-reel-dialog.tsx: the Corporate Ladder, Instant Replay, the
// Quarterly Review) and the live pop-up that plays a bout handed to Auto (app/mat/live-bout-dock.tsx): each fighter's pose
// for a beat, the caption that tells it, and one side of the stage (HP bar, paper standee, damage pop, speech balloon).
// Presentation only: a beat says what happened, this draws it.
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { resolveSprite, type PoseId } from "./fighter-sprites";
import { facingProps, type ArtCard } from "../cards/card-art";
import type { ReelBeat, ReelSideIndex } from "./bout-reel";
import { arenaCardDecor } from "./arena-card-fx";
import { notesFor } from "./reel-fold";
import { HIT_STOP_MS, KO_HIT_STOP_MS, POP_KEPT_MS, POP_SHORTEST_MS, SHAKE_MS, SHAKE_PX, impactOf } from "./impact";
import { cardMotionDisabled } from "../cards/card-motion";
import { playFoley } from "../ui/paper-foley";
import type { ArenaSeatState } from "./arena-moment";
// The finished frame's payoff strip is drawn by both hosts of this stage (the reel and the pop-up); exported from here so
// it travels in the stage's chunk instead of a chunk of its own that every lazy route's preload list would name.
export { ReelPayoff } from "./reel-payoff";

export { captionFor, posesFor, type ReelSideIndex } from "./bout-reel";

/** A fighter on the stage: the card that draws them, the name the caption uses and their full HP. */
export type ReelFighter = { card: ArtCard; name: string; maxHp: number; arena?: ArenaSeatState };

/** The impact tokens as the stylesheet reads them (app/mat/impact.ts is their only copy). */
const IMPACT_STYLE = { "--hit-stop": `calc(${HIT_STOP_MS}ms / var(--reel-speed, 1))`, "--shake-ms": `${SHAKE_MS}ms`, "--shake-px": `${SHAKE_PX}px`, "--pop-shortest": `${POP_SHORTEST_MS}ms` } as CSSProperties;
/** The finishing blow's longer freeze, divided by the rate the reel plays at (its host sets --reel-speed). */
const KO_STYLE = { ...IMPACT_STYLE, "--hit-stop": `calc(${KO_HIT_STOP_MS}ms / var(--reel-speed, 1))` } as CSSProperties;
/** When the stamp lands in its own animation (.35s, bout-reel-dialog.css reel-stamp), for its paper thud. */
const STAMP_LANDS_MS = 180;

/** Chips one fighter shows on a beat before the rest are counted ("+2"). */
const MOST_NOTES = 3;

/** A strike's damage number as drawn: the beat it belongs to, and its words and size. */
type Pop = { key: number | string; blocked: boolean; words: string; scale: number };

/**
 * The damage numbers on stage: the one landing now, and any earlier one for at least POP_KEPT_MS after it landed, so at
 * 2x and 4x a number is still there to read when the next beat starts (it overlaps that beat; it never holds it up).
 * Oldest first; when two overlap on one fighter the older is lifted above the newer, so it never hides it.
 */
function useKeptPops(pop: Pop | null) {
  const [kept, setKept] = useState<Pop[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    if (!pop) return;
    setKept((now) => [...now.filter((entry) => entry.key !== pop.key), pop]);
    timers.current.push(window.setTimeout(() => setKept((now) => now.filter((entry) => entry.key !== pop.key)), POP_KEPT_MS));
  }, [pop?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  return pop && !kept.some((entry) => entry.key === pop.key) ? [...kept, pop] : kept;
}

/** The HP bar's band: low at a quarter, mid at a half. */
const hpShareClass = (share: number) => share <= 0.25 ? "is-low" : share <= 0.5 ? "is-mid" : "";

/**
 * One side of the stage: the fighter's HP bar, their standee in the beat's pose, the damage or Belt pop when the beat
 * lands on them, and what they say. `beatKey` restarts the pops' animation for each new beat.
 */
function ReelSide({ which, fighter, pose, beat, impact, hp, beatKey, line, hpWord, knockedOut = false, hpBefore }: {
  which: ReelSideIndex; fighter: ReelFighter; pose: PoseId; beat: ReelBeat | null; impact: boolean; hp: number; beatKey: number | string;
  /** This fighter just took the finishing blow: the HP it took breaks off the bar as the last chip. */
  knockedOut?: boolean;
  /** This fighter's HP before the beat on stage, so the chip is the HP the blow removed (an overkill hit's damage is more). */
  hpBefore?: number;
  /** What this fighter says on this beat (a speech balloon), if anything. */
  line?: string | null;
  /** A word for the HP bar's band (Steady, Hurt, Critical) for screen readers. */
  hpWord?: string;
}) {
  const sprite = resolveSprite(fighter.card, pose);
  const strike = beat?.kind === "attack" ? beat : null;
  const attacking = strike?.attacker === which;
  const struck = strike !== null && strike.attacker !== which && impact ? strike : null;
  const arena = beat?.arena ? beat.arena[which] : fighter.arena;
  const statusMoment = beat?.kind === "status" && beat.player === which ? beat.moment : null;
  const statusDecor = arenaCardDecor(arena, statusMoment ? [statusMoment] : [], which === 0 ? "right" : "left");
  const statusesId = useId();
  const statuses = arena?.effects.map(({ name, id, stacks }) => `${name ?? id}, ${stacks} ${stacks === 1 ? "stack" : "stacks"}`) ?? [];
  if (arena?.reimburse) statuses.push("Reimburse");
  // A small fighter (useStageRoom marks the reel) shows one chip for its effects instead of the tabs over the figure.
  const effectCount = (arena?.effects.length ?? 0) + (arena?.reimburse ? 1 : 0);
  const onlyEffect = arena?.effects[0];
  const countWords = effectCount === 1 ? (onlyEffect ? onlyEffect.name ?? onlyEffect.id : "Reimburse") : `${effectCount} effects`;
  const share = Math.max(0, Math.min(1, hp / Math.max(1, fighter.maxHp)));
  const pops = useKeptPops(struck ? { key: beatKey, blocked: struck.blocked, words: struck.blocked ? "Blocked" : struck.damage > 0 ? `−${struck.damage}` : "Miss", scale: impactOf(struck.damage, fighter.maxHp).scale } : null);
  // What rode in on this beat for this fighter (a status, a Belt): a few chips, the rest counted (app/mat/reel-fold.ts).
  const notes = notesFor(beat, which);
  const belts = notes.filter((note) => note.belt), others = notes.filter((note) => !note.belt);
  // Knocked out without a drawn K.O. pose: the paper standee tips over instead.
  const fallen = pose === "ko-flat" && sprite.pose !== "ko-flat";
  const classes = [
    "reel-fighter", `reel-fighter--${which === 0 ? "left" : "right"}`, attacking ? "is-attacking" : "", attacking && impact ? "is-landing" : "",
    struck && !struck.blocked && struck.damage > 0 ? "is-struck" : "", struck?.blocked ? "is-guarding" : "", fallen ? "is-fallen" : "",
  ].filter(Boolean).join(" ");
  return <div className={classes}>
    <div className="reel-hp" role="img" aria-label={`${fighter.name}: ${hp} of ${fighter.maxHp} HP${hpWord ? `, ${hpWord}` : ""}`} aria-describedby={statuses.length ? statusesId : undefined}>
      <b>{fighter.name}</b><span>{hp}/{fighter.maxHp}</span>
      <s className="reel-hp-trail" style={{ "--hp": share } as CSSProperties} aria-hidden="true" />
      <i style={{ "--hp": share } as CSSProperties} className={hpShareClass(share)} />
      {knockedOut && struck && <s key={`chip-${beatKey}`} className="reel-hp-chip" style={{ "--from": share, "--chip": Math.min(1 - share, Math.max(0, Math.min(struck.damage, (hpBefore ?? hp + struck.damage) - hp)) / Math.max(1, fighter.maxHp)) } as CSSProperties} aria-hidden="true" />}
    </div>
    {statuses.length > 0 && <span id={statusesId} className="sr-only">{statuses.join(". ")}.</span>}
    <div className="reel-standee">
      <img src={sprite.url} alt="" draggable={false} {...facingProps(sprite.url)} className={sprite.source === "portrait" ? "is-portrait" : ""} />
      {statusDecor && <span className={`reel-standee-status fx-compact ${statusDecor.className}`}>{statusDecor.panel}</span>}
      {effectCount > 0 && <span className="reel-standee-count" aria-hidden="true">{countWords}</span>}
      {pops.map((pop, index) => <span key={pop.key} className={`reel-pop${pop.blocked ? " is-block" : ""}`} style={{ "--pop-scale": pop.scale, "--pop-lift": pops.length - 1 - index } as CSSProperties} aria-hidden="true">{pop.words}</span>)}
      {beat?.kind === "promotion" && beat.player === which && <span key={beatKey} className="reel-pop is-belt" aria-hidden="true">{beat.belt} Belt</span>}
    </div>
    {notes.length > 0 && <span key={`notes-${beatKey}`} className="reel-notes" aria-hidden="true">{belts.map((note, index) => <i key={`belt-${index}`} className="is-belt">{note.words}</i>)}{others.slice(0, MOST_NOTES).map((note, index) => <i key={index}>{note.words}</i>)}{others.length > MOST_NOTES && <i>+{others.length - MOST_NOTES}</i>}</span>}
    {line && <span key={`say-${beatKey}`} className={`reel-say reel-say--${which === 0 ? "left" : "right"}`}>{line}</span>}
  </div>;
}

/** The finish stamp lands with one paper thud (the player's sound setting applies); none with motion off, as for every
 * reel sound, and never the only sign: the stamp is drawn. */
function useStampThud(stamped: boolean) {
  useEffect(() => { if (stamped && !cardMotionDisabled()) playFoley("stamp", 0.9, STAMP_LANDS_MS); }, [stamped]);
}

/**
 * The one bout reel stage (docs/auto-play.md §6): both fighters, whatever the stage carries between them (announcer
 * calls), and the finish stamp. The modal reel (a precomputed tape played at speed) and the live pop-up (a bout being
 * stepped) both draw it, so a bout looks the same wherever it plays itself. `stamp`: the finish stamp's word, shown
 * only on the finish beat. `lines` and `hpWords`: each side's speech balloon and HP band word, if any.
 */
export function BoutReel({ fighters, poses, beat, impact, hp, hpBefore, beatKey, lines, hpWords, stamp, ko, calm = false, quiet = false, className, children }: {
  fighters: readonly [ReelFighter, ReelFighter]; poses: readonly [PoseId, PoseId]; beat: ReelBeat | null; impact: boolean;
  hp: readonly [number, number]; beatKey: number | string;
  lines?: readonly [string | null, string | null] | null; hpWords?: readonly [string, string];
  stamp?: string | null;
  /** The knockout's word, held on stage before the stamp (app/mat/impact.ts). */
  ko?: string | null;
  /** Played fast (4x): a heavy hit does not shake the stage, which would only flicker at that rate. */
  calm?: boolean;
  /** Both fighters' HP before the beat on stage (the last chip is what the finishing blow removed). */
  hpBefore?: readonly [number, number];
  /** The stage is out of sight (the pop-up made small): the stamp lands without its thud. */
  quiet?: boolean;
  className?: string; children?: ReactNode;
}) {
  // A landed strike freezes on contact; a heavy one shakes the stage (app/mat/impact.ts; no shake with reduced motion). The
  // finishing blow (a strike that leaves its target at 0 HP) freezes longer and chips the last of the bar off
  // (docs/decisions/gold-stars/ko-moment.md).
  const landed = impact && beat?.kind === "attack" && beat.damage > 0 ? impactOf(beat.damage, fighters[1 - beat.attacker].maxHp) : null;
  const knockedOut = landed && beat?.kind === "attack" && hp[1 - beat.attacker] <= 0 ? 1 - beat.attacker : null;
  const hit = landed ? ` is-hit${landed.heavy && !calm ? " is-heavy-hit" : ""}${knockedOut !== null ? " is-finishing" : ""}` : "";
  const stamped = Boolean(stamp && beat?.kind === "finish");
  useStampThud(stamped && !quiet);
  return <div className={`bout-reel__stage${hit}${className ? ` ${className}` : ""}`} style={knockedOut !== null ? KO_STYLE : IMPACT_STYLE}>
    {([0, 1] as const).map((side) => <ReelSide key={side} which={side} fighter={fighters[side]} pose={poses[side]} beat={beat} impact={impact} hp={hp[side]} beatKey={beatKey} line={lines?.[side]} hpWord={hpWords?.[side]} knockedOut={knockedOut === side} hpBefore={hpBefore?.[side]} />)}
    {children}
    {ko && <span className="bout-reel__ko" aria-hidden="true">{ko}</span>}
    {stamped && beat?.kind === "finish" && <span className={`bout-reel__stamp${beat.winner === 0 ? " is-won" : " is-lost"}`} aria-hidden="true">{stamp}</span>}
  </div>;
}
