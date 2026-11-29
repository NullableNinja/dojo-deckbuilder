// The win celebration, in the Department's own materials instead of party confetti: one fall of receipt-paper
// ticker tape (printed lines, perforated edges) and, from the CERTIFIED stamp, a single burst of shredded
// paperwork with a brass shine across the seal. It plays once and is gone; with reduced motion it never plays.
// Paper, ink, ember and brass only, from tokens, so light and dark are both designed.
import type { CSSProperties } from "react";
import "./victory-tape.css";

const TONES = ["paper", "receipt", "ember", "paper", "brass", "receipt"] as const;

/** Ticker tape: long receipt strips that fall once, curling as they go. */
export function VictoryTape() {
  return <div className="victory-tape" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} className={`victory-tape__strip is-${TONES[index % TONES.length]}`} style={{
    "--x": `${4 + ((index * 53) % 92)}%`,
    "--delay": `${(index % 6) * 0.12 + Math.floor(index / 6) * 0.22}s`,
    "--len": `${70 + ((index * 37) % 90)}px`,
    "--sway": `${((index * 29) % 70) - 35}px`,
    "--spin": `${(index % 2 ? 1 : -1) * (160 + ((index * 41) % 260))}deg`,
    "--fall": `${2.6 + ((index * 13) % 9) / 10}s`,
  } as CSSProperties} />)}</div>;
}

/** The stamp's moment: shredded paperwork bursts out of the seal once, and a brass shine crosses it. */
export function StampBurst() {
  return <span className="stamp-burst" aria-hidden="true">
    <span className="stamp-burst__shine" />
    {Array.from({ length: 16 }, (_, index) => <i key={index} className={`stamp-burst__shred is-${TONES[(index * 5) % TONES.length]}`} style={{
      "--angle": `${(index * 360) / 16 + ((index * 17) % 14)}deg`,
      "--dist": `${70 + ((index * 23) % 60)}px`,
      "--turn": `${(index % 2 ? 1 : -1) * (120 + ((index * 31) % 200))}deg`,
    } as CSSProperties} />)}
  </span>;
}
