// A short row of choices fanned up as cards (x-factor proposal 8; docs/decisions/ladder-ask-on-boons.md): each card's
// tilt and drop come from the mat's classic fan (fanSlots, app/mat/hand-layouts.ts), so a pick of three reads as a hand.
// The cards sit side by side rather than overlapping, so every one stays readable and is its own 44px target.
// Presentation only: the caller draws each card and owns what a pick does.
import type { CSSProperties, ReactNode } from "react";
import { fanSlots } from "./hand-layouts";
import "./card-fan.css";

/** Each card's place on the fan arc, in order: its tilt in degrees and how far it drops. */
export const fanArc = (count: number) => fanSlots(count, 0, 0).map(({ rotate, drop }) => ({ rotate, drop }));

/** The fan: a labelled list, one slot per item, each slot turned to its place on the arc. */
export function CardFan<T>({ items, label, className = "", renderCard }: { items: readonly T[]; label: string; className?: string; renderCard: (item: T, index: number) => ReactNode }) {
  const arc = fanArc(items.length);
  return <ul className={`card-fan ${className}`.trim()} aria-label={label}>
    {items.map((item, index) => <li key={index} className="card-fan__slot" style={{ "--fan-r": `${arc[index].rotate}deg`, "--fan-drop": `${arc[index].drop}px`, "--fan-i": index } as CSSProperties}>
      {renderCard(item, index)}
    </li>)}
  </ul>;
}
