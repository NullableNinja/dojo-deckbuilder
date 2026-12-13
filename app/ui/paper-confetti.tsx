// Paper confetti: the Department's celebration, shared by the pack opening and a won match. Strips, squares, dots and
// little ticket stubs in ember, brass, ink-blue, paper and manila (gold added for a big moment), thrown once and
// tumbling down. Seeded, so the same moment always throws the same confetti. Never in the way of a click; with reduced
// motion it is not drawn at all (the CSS hides it, and callers skip it). One frame after mount it renders into the top
// modal dialog (topModalDialog), else the page body: a celebration opens in <TopLayer>, the browser's top layer, which
// would otherwise draw over confetti in the body (owner, Dec 12: on the phone the confetti fell BEHIND the pop-up).
//   burst:   from one point near the middle of the screen (the pack opening).
//   poppers: two party poppers from the bottom corners (a won match).
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { topModalDialog } from "../learn/tour/page-inert";
import "./paper-confetti.css";

/** A small seeded random (mulberry32). */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const COLORS = ["var(--pf-action)", "var(--pf-brass)", "var(--pf-blue)", "#fffaf0", "var(--pf-manila)", "var(--pf-action-deep)"];
const GOLD = ["var(--pf-brass)", "#f6d77a", "#fffaf0", "#e2b84a"];
const SHAPES = ["strip", "square", "ticket", "strip", "dot", "curl"];

type ConfettiMode = "burst" | "poppers";

/** Where the confetti renders: the page body at first, then, one frame after mount (once the pop-up's dialog is open), the top modal dialog. */
function useConfettiHost(): Element {
  const [host, setHost] = useState<Element>(() => document.body);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setHost(topModalDialog() ?? document.body));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return host.isConnected ? host : document.body;
}

export function PaperConfetti({ seed, count, delay = 0, gold = false, mode = "burst", className = "" }: { seed: number; count: number; delay?: number; gold?: boolean; mode?: ConfettiMode; className?: string }) {
  const host = useConfettiHost();
  const random = seeded(seed * 7919 + count);
  const colors = gold ? [...COLORS, ...GOLD, ...GOLD] : COLORS;
  const pieces = Array.from({ length: count }, (_, index) => {
    // Poppers: alternate corners; each throws up and inward, then the piece drifts down across the screen.
    const left = mode === "poppers" ? index % 2 === 0 : false;
    const spread = random();
    return {
      side: mode === "poppers" ? (left ? "left" : "right") : "middle",
      x: mode === "poppers" ? Math.round((left ? 1 : -1) * (12 + spread * 44)) : Math.round((spread - 0.5) * 70),
      dx: Math.round((random() - 0.5) * (mode === "poppers" ? 26 : 60)),
      up: Math.round(mode === "poppers" ? 48 + random() * 38 : 18 + random() * 26),
      fall: Math.round(mode === "poppers" ? 105 + random() * 20 : 60 + random() * 45),
      spin: Math.round((random() - 0.5) * 1080),
      tumble: (0.5 + random() * 0.9).toFixed(2),
      time: ((mode === "poppers" ? 2.2 : 1.9) + random() * (mode === "poppers" ? 1.1 : 1.4)).toFixed(2),
      wait: (delay / 1000 + random() * (mode === "poppers" ? 0.25 : 0.35)).toFixed(2),
      color: colors[Math.floor(random() * colors.length)], shape: SHAPES[index % SHAPES.length], size: ((mode === "poppers" ? 1.15 : 0.8) + random() * (mode === "poppers" ? 0.9 : 0.7)).toFixed(2),
    };
  });
  return createPortal(<div className={`paper-confetti paper-confetti--${mode} ${className}`} aria-hidden="true">{pieces.map((piece, index) => <i key={index} className={`is-${piece.side}`} style={{
    "--x": `${piece.x}vw`, "--dx": `${piece.dx}vw`, "--up": `${piece.up}vh`, "--fall": `${piece.fall}vh`, "--spin": `${piece.spin}deg`,
    "--t": `${piece.time}s`, "--wait": `${piece.wait}s`, "--c": piece.color, "--s": piece.size, "--tumble": `${piece.tumble}s`,
  } as CSSProperties}><b className={`is-${piece.shape}`} /></i>)}</div>, host);
}

/** Retire the confetti layer once its last strip has fallen, including the animated paper inside each strip. */
export function CampaignConfetti({ seed }: { seed: number }) {
  const [falling, setFalling] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setFalling(false), 3700);
    return () => window.clearTimeout(timer);
  }, []);
  const count = document.documentElement.dataset.effectIntensity === "high" ? 28 : 18;
  return falling ? <PaperConfetti seed={seed} count={count} mode="poppers" className="campaign-confetti" gold /> : null;
}
