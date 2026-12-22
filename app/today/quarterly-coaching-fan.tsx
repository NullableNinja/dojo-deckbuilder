// The Quarterly Review's coaching break and damage meter (x-factor proposal 12; docs/decisions/qr-coaching-fan.md). At a
// break the reel stops and the coaching plans fan up as cards (content/quarterly-review.json `coaching.plans`, on the
// mat's fan arc, app/mat/hand-layouts.ts); a pick is the host's `onCall(planId)`, which files it as a `coach()` control
// entry. The meter draws every milestone of the attempt's table as a notch on the bar ahead of time: the table comes
// from the caller (attemptMilestones, the table the attempt is paid on), never from here. Presentation only.
import { useEffect, useRef, type CSSProperties } from "react";
import type { ReelBeat } from "../mat/bout-reel";
import { fanSlots } from "../mat/hand-layouts";
import { COACHING, PLANS, currentPlan, planById, reviewDamage, type CoachedReview } from "./quarterly-coaching";

type Milestone = { damage: number };
/** `low`: the number hangs on a second row, because the notch before it is too close for both numbers to fit. */
export type Notch = { damage: number; at: number; state: "reached" | "next" | "ahead"; low: boolean };

/**
 * How far apart two notch numbers on one row must be, in percent of the bar: a number is at most 3 digits of 11px mono
 * (about 20px) plus a 4px gap, on the narrowest bar the meter draws (240px: the week's scorecard on a 360px phone).
 * V3's 95 and 100 are 3.8% apart, so 100 drops to the second row.
 */
export const LABEL_GAP_PERCENT = 10;

/** Which notch numbers drop to the second row: a number goes low when the last number on the top row is too close. */
function lowLabels(places: readonly number[]) {
  let lastTop = -Infinity;
  return places.map((at) => {
    if (at - lastTop >= LABEL_GAP_PERCENT) { lastTop = at; return false; }
    return true;
  });
}

/**
 * Every milestone as a notch on a bar running from 0 to the table's top milestone: `at` is its place in percent, the
 * first one not reached is "next". `isReached` defaults to the damage passing it (the week's meter also counts paid ones).
 */
export function milestoneNotches(milestones: readonly Milestone[], damage: number, isReached = (threshold: number) => damage >= threshold) {
  const top = Math.max(1, ...milestones.map((milestone) => milestone.damage));
  const nextIndex = milestones.findIndex((milestone) => !isReached(milestone.damage));
  const places = milestones.map((milestone) => Math.round((milestone.damage / top) * 1000) / 10);
  const low = lowLabels(places);
  const notches: Notch[] = milestones.map((milestone, index) => ({
    damage: milestone.damage,
    at: places[index],
    state: index === nextIndex ? "next" : isReached(milestone.damage) ? "reached" : "ahead",
    low: low[index],
  }));
  return { top, notches, next: nextIndex >= 0 ? milestones[nextIndex] : undefined };
}

/** The meter's words: what a screen reader hears in place of the notches. */
export const nextMilestoneWords = (next: Milestone | undefined) => next ? `Next milestone: ${next.damage} damage` : "All weekly milestones reached";

/** The damage bar with a notch per milestone: reached ones filled, the next one emphasised, the words above it. */
export function MilestoneMeter({ damage, milestones, isReached, label }: { damage: number; milestones: readonly Milestone[]; isReached?: (threshold: number) => boolean; label: string }) {
  const { top, notches, next } = milestoneNotches(milestones, damage, isReached);
  return <div className="qr-meter">
    <p className="qr-meter-next">{nextMilestoneWords(next)}</p>
    <div className="qr-meter-bar">
      <progress max={top} value={Math.min(damage, top)} aria-label={`${label}: ${damage} of ${top} damage`} />
      <ol className="qr-meter-notches" aria-hidden="true">{notches.map((notch) => <li key={notch.damage} className={`is-${notch.state}${notch.low ? " is-low" : ""}`} style={{ "--notch-at": `${notch.at}%` } as CSSProperties}>
        <span>{notch.damage}</span>
      </li>)}</ol>
    </div>
  </div>;
}

/**
 * The plans as fan cards, in content order: each card's tilt and drop from the mat's classic fan (fanSlots), so the
 * three read as a hand; they sit side by side rather than overlapping, so every call stays readable.
 */
export function coachingFanCards(current: string) {
  const arc = fanSlots(PLANS.length, 0, 0);
  return PLANS.map((plan, index) => ({ id: plan.id, name: plan.name, call: plan.call, current: plan.id === current, rotate: arc[index].rotate, drop: arc[index].drop }));
}

/**
 * Where focus goes when the fan closes: back where it was when the fan opened if that is inside the reel, else the
 * reel's Skip, else its first control (the finish button once the bout is over). Never outside the reel: the page
 * behind the modal is inert, and focus left there falls to <body>.
 */
function restoreFocus(previous: Element | null, reel: Element | null) {
  if (!reel) return;
  const back = previous?.isConnected && reel.contains(previous) ? previous : null;
  const target = back ?? reel.querySelector(".bout-reel__skip") ?? reel.querySelector(".bout-reel__controls")?.querySelector("button");
  (target as HTMLElement | null | undefined)?.focus({ preventScroll: true });
}

type CoachCallProps = { review: CoachedReview; beats: ReelBeat[]; names: [string, string]; milestones: readonly Milestone[]; onCall: (planId: string) => void; onTakeOver: () => void };

/** The corner's call at a break: where the bout stands, the damage meter, the plans fanned as cards, and Take over. */
export function CoachCall({ review, beats, names, milestones, onCall, onTakeOver }: CoachCallProps) {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    const reel = currentRef.current?.closest(".bout-reel") ?? null;
    // A frame later, so the card keeps focus on a resumed break: there the reel opens its modal in its own effect, which
    // runs after this one and focuses the dialog's first control. Plain focus scrolls the card into view: on a short
    // landscape screen the reel scrolls and the fan sits below its fold.
    const frame = window.requestAnimationFrame(() => { currentRef.current?.focus(); });
    return () => {
      window.cancelAnimationFrame(frame);
      window.requestAnimationFrame(() => restoreFocus(previous, reel));
    };
  }, []);
  const last = beats.at(-1);
  const current = currentPlan(review);
  const damage = reviewDamage(review);
  // The round and both HP values head the call (UX-10): on a short landscape screen the stage above has scrolled away.
  return <div className="qr-call" role="group" aria-labelledby="qr-call-title">
    <dl className="qr-call-score" aria-label="Where the bout stands"><div><dt>Round</dt><dd>{last?.round ?? 1}</dd></div><div><dt>{names[0]}</dt><dd>{last?.hp[0] ?? 0} HP</dd></div><div><dt>{names[1]}</dt><dd>{last?.hp[1] ?? 0} HP</dd></div></dl>
    <p id="qr-call-title"><b>Call {Math.min(review.calls.length, COACHING.calls)} of {COACHING.calls}.</b> {damage} damage dealt. Current plan: {planById(current).name}.</p>
    <MilestoneMeter damage={damage} milestones={milestones} label="This attempt" />
    <ul className="qr-fan" aria-label={`Pick a plan for the next ${COACHING.every} rounds`}>
      {coachingFanCards(current).map((card, index) => <li key={card.id} className="qr-fan-slot" style={{ "--fan-r": `${card.rotate}deg`, "--fan-drop": `${card.drop}px`, "--fan-i": index } as CSSProperties}>
        <button type="button" ref={card.current ? currentRef : undefined} className={`qr-plan${card.current ? " is-current" : ""}`} onClick={() => onCall(card.id)}>
          {card.current && <small className="qr-plan-tag">Current plan</small>}
          <b>{card.name}</b><span>{card.call}</span>
        </button>
      </li>)}
    </ul>
    <p className="qr-call-takeover"><button type="button" className="button ghost" onClick={onTakeOver}>Take over</button> <span>Fight the rest yourself on the mat. Your score then counts as played by hand, and the coaching stops.</span></p>
  </div>;
}
