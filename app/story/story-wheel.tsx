// The gamble wheel (framework §0.4, SM2-073): a gamble's odds drawn as a wheel whose segments are exactly the engine's
// weights (engine/story/events.mjs gambleShares), spun to the outcome the engine already drew on its gamble stream. The
// wheel shows the draw; it never makes it. Under reduced motion it stops on the outcome at once.
import { useEffect, useState } from "react";
import { Sheet } from "./story-sheet";
import { sagaStoryArt } from "./story-assets";

export type WheelDraw = { label: string; index: number; shares: { label: string; share: number }[] };

const SPIN_MS = 1100;
const TURNS = 3;

/** One segment of the wheel as an SVG path, from `start` to `end` (fractions of a turn, clockwise from the top). */
function segment(start: number, end: number) {
  const point = (turn: number) => [50 + 46 * Math.sin(turn * 2 * Math.PI), 50 - 46 * Math.cos(turn * 2 * Math.PI)].map((value) => value.toFixed(2)).join(" ");
  if (end - start >= 0.999) return "M50 4 A46 46 0 1 1 49.99 4 Z";
  return `M50 50 L${point(start)} A46 46 0 ${end - start > 0.5 ? 1 : 0} 1 ${point(end)} Z`;
}

export function GambleWheel({ draw, still, fast = false, onDone }: { draw: WheelDraw; still: boolean; fast?: boolean; onDone: () => void }) {
  const spinMs = fast ? SPIN_MS / 2 : SPIN_MS;
  const starts = draw.shares.reduce<number[]>((list, entry, index) => [...list, index ? list[index - 1] + draw.shares[index - 1].share : 0], []);
  const middle = starts[draw.index] + draw.shares[draw.index].share / 2;
  // The pointer is at the top: turn the wheel so the drawn segment's middle ends under it.
  const rest = TURNS * 360 + (1 - middle) * 360;
  const [spun, setSpun] = useState(still);
  useEffect(() => {
    if (still) return undefined;
    const frame = window.requestAnimationFrame(() => setSpun(true));
    return () => window.cancelAnimationFrame(frame);
  }, [still]);
  const [settled, setSettled] = useState(still);
  const rim = sagaStoryArt("pieces", "wheel-rim");
  const hub = sagaStoryArt("pieces", "wheel-hub");
  const pointer = sagaStoryArt("pieces", "wheel-pointer");
  useEffect(() => {
    if (still) return undefined;
    const timer = window.setTimeout(() => setSettled(true), spinMs);
    return () => window.clearTimeout(timer);
  }, [still, spinMs]);
  return <Sheet label="The wheel" tone="certify">
    <header className="saga-sheet-head"><span className="saga-eyebrow">Gamble · the wheel</span><h2>{settled ? `It came up: ${draw.label}` : "Spinning…"}</h2></header>
    <div className="saga-wheel">
      <svg viewBox="0 0 100 100" role="img" aria-label={`Wheel: ${draw.shares.map((entry) => `${entry.label} ${Math.round(entry.share * 100)}%`).join(", ")}`}>
        <g className="saga-wheel-disc" style={{ transform: `rotate(${spun ? rest : 0}deg)`, transitionDuration: still ? "0ms" : `${spinMs}ms` }}>
          {draw.shares.map((entry, index) => <path key={index} d={segment(starts[index], starts[index] + entry.share)} className={`saga-wheel-seg is-${index % 3}${settled && index === draw.index ? " is-drawn" : ""}`} />)}
          {rim && <image href={rim} width="100" height="100" data-board-piece="wheel-rim" />}
        </g>
        {hub ? <image href={hub} x="41" y="41" width="18" height="18" data-board-piece="wheel-hub" /> : <circle cx="50" cy="50" r="6" className="saga-wheel-hub" />}
        {pointer ? <image href={pointer} x="44" y="-8" width="12" height="18" data-board-piece="wheel-pointer" />
          : <path d="M50 1 L45 -6 L55 -6 Z" transform="translate(0 8)" className="saga-wheel-pointer" />}
      </svg>
      <ol className="saga-wheel-key">{draw.shares.map((entry, index) => <li key={index} className={settled && index === draw.index ? "is-drawn" : undefined}><i className={`saga-wheel-swatch is-${index % 3}`} aria-hidden="true" />{entry.label} <b>{Math.round(entry.share * 100)}%</b></li>)}</ol>
    </div>
    <div className="saga-sheet-actions">
      <button type="button" className="saga-primary" data-autofocus="" onClick={onDone}>Continue</button>
    </div>
  </Sheet>;
}
