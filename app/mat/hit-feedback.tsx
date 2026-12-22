// Hit feedback on a fighter's portrait. Two independent signals:
//  - every change to HP (an Attack, a status tick, a heal, lifesteal) floats its number off the portrait;
//  - an Attack leaves a mark at the zone it struck (High, Mid or Low): a torn slash for a hit, a stamped shield
//    for a block, paper shreds that grow with the damage, and a starburst that grows red and larger on heavy hits.
// Presentation only: it reads the engine's numbers and never changes them. With reduced motion the marks and
// shreds are skipped and the number simply appears and fades.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./hit-feedback.css";

export type Impact = { side: "human" | "computer"; zone: string | null; damage: number; ko: boolean; reversal: boolean };
type Float = { key: number; amount: number };

const ZONE_ROW: Record<string, string> = { High: "24%", Mid: "50%", Low: "76%" };
const HEAVY = 7;
/** How much bigger the HP number grows per point of HP it shows, up to a cap: a big hit reads big ("Every play lands"). */
const SCALE_PER_HP = 0.05;
const SCALE_CAP_HP = 12;
/** The HP number's size against a 1-point change, by how many points it shows. */
export const hitScale = (amount: number) => 1 + Math.min(Math.abs(amount), SCALE_CAP_HP) * SCALE_PER_HP;

/** Floating numbers for HP changes; cleared after their animation so the DOM stays small. */
function useHpFloats(hp: number) {
  const [floats, setFloats] = useState<Float[]>([]);
  const previous = useRef(hp);
  const serial = useRef(0);
  useEffect(() => {
    const amount = hp - previous.current;
    previous.current = hp;
    if (!amount) return;
    const key = ++serial.current;
    setFloats((current) => [...current.slice(-2), { key, amount }]);
    const timer = window.setTimeout(() => setFloats((current) => current.filter((float) => float.key !== key)), 1500);
    return () => window.clearTimeout(timer);
  }, [hp]);
  return floats;
}

export function HitFeedback({ hp, impact, impactKey, still }: { hp: number; impact?: Impact | null; impactKey?: number; still: boolean }) {
  const floats = useHpFloats(hp);
  const blocked = impact ? impact.damage <= 0 : false;
  const heavy = impact ? impact.damage >= HEAVY || impact.ko : false;
  const row = impact?.zone ? ZONE_ROW[impact.zone] ?? "50%" : "50%";
  const shreds = impact && !blocked && !still ? Math.min(14, 4 + impact.damage) : 0;
  return <span className={`hit-fx${still ? " is-still" : ""}`} aria-hidden="true">
    {impact && !still && <span key={impactKey} className={`hit-fx__mark ${blocked ? "is-block" : "is-hit"}${heavy ? " is-heavy" : ""}`} style={{ "--row": row } as CSSProperties}>
      {blocked
        ? <span className="hit-fx__shield"><b>BLOCK</b>{impact.zone && <small>{impact.zone}</small>}</span>
        : <><i className="hit-fx__burst" /><i className="hit-fx__slash" /><i className="hit-fx__slash hit-fx__slash--cross" /></>}
      {Array.from({ length: shreds }, (_, bit) => <i key={bit} className="hit-fx__shred" style={{ "--a": `${(bit * 137) % 360}deg`, "--d": `${46 + ((bit * 29) % 38)}px`, "--s": `${0.7 + ((bit * 7) % 5) / 10}` } as CSSProperties} />)}
    </span>}
    {floats.map((float) => <span key={float.key} className={`hit-fx__number ${float.amount < 0 ? "is-loss" : "is-gain"}${float.amount <= -HEAVY ? " is-heavy" : ""}`} style={{ "--row": impact?.zone && float.amount < 0 ? row : "38%", "--hit-scale": hitScale(float.amount) } as CSSProperties}>
      {float.amount > 0 ? "+" : "−"}{Math.abs(float.amount)}<small>HP</small>
    </span>)}
  </span>;
}
