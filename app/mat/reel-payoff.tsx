// The reel's payoff beat (docs/decisions/gold-stars/reel-payoff.md): on a watched bout's finished frame, what that bout
// did for its fighter, played in about a second: the seal ticks, a Gold Star stamps in, the Clearance Level bar runs. It
// draws a Payoff (app/career/reel-payoff-model.ts) and adds no time: the host's end beat goes on around it. A tap jumps to
// the end; with motion off it is drawn finished. The host says it to a screen reader (payoffSentence), so it is hidden here.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { cardMotionDisabled } from "../cards/card-motion";
import { levelWords, sealWords, type Payoff } from "../career/reel-payoff-model.ts";
import "./reel-payoff.css";

// Built from a filing (or the Ladder's forecast of one) by app/career/reel-payoff.ts. The reels import the builders from
// here, beside the strip they feed, so both ride in the reel's shared chunk rather than a chunk of their own that every
// lazy route's preload list in the shell would have to name.
export { filedPayoff, forecastPayoff, previewSealStep } from "../career/reel-payoff.ts";

/** The beat's clock: the seal ticks at once, the star lands at 300 ms, the bar runs 300-1100 ms (a level-up fills to the
 * end by 800 ms, then the new level's bar grows from empty). */
const PAYOFF_MS = { tick: 60, levelUp: 820, regrow: 860, done: 1100 } as const;

type Phase = "start" | "run" | "levelled" | "regrow" | "done";

/** Where the beat is: it walks itself on timers from when it stops `waiting`, and `finish` (a tap) jumps to the end. */
function usePayoffPhase(levelUp: boolean, waiting: boolean) {
  const [phase, setPhase] = useState<Phase>(() => (cardMotionDisabled() ? "done" : "start"));
  useEffect(() => {
    if (waiting || phase === "done") return;
    const steps: [number, Phase][] = levelUp ? [[PAYOFF_MS.tick, "run"], [PAYOFF_MS.levelUp, "levelled"], [PAYOFF_MS.regrow, "regrow"], [PAYOFF_MS.done, "done"]] : [[PAYOFF_MS.tick, "run"], [PAYOFF_MS.done, "done"]];
    const timers = steps.map(([ms, next]) => window.setTimeout(() => setPhase((now) => (now === "done" ? now : next)), ms));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  return { phase, finish: () => { if (!waiting) setPhase("done"); } };
}

/** The bar's width in each phase: where it was, where it runs to, and on a level-up full, then empty, then the new level's. */
function barPct(payoff: Payoff, phase: Phase) {
  const run = payoff.level;
  if (!run) return 0;
  const levelUp = run.to.level > run.from.level;
  if (phase === "start") return run.from.pct;
  if (levelUp && phase === "run") return 100;
  if (phase === "levelled") return 0;
  return run.to.pct;
}

/**
 * The strip's height, held from the first frame it is laid out: drawn finished (its tallest) while it waits, so the beat
 * that follows never moves the reel's stage or its buttons.
 */
function useHeldHeight(waiting: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<number | null>(null);
  // Measured before the first paint, so the strip is never seen at another height.
  useLayoutEffect(() => { if (held === null && box.current) setHeld(box.current.offsetHeight); }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  return { box, measuring: held === null, style: held === null ? undefined : { minHeight: held } };
}

/**
 * `waiting`: laid out but not shown yet. The reel passes it from its finish beat until the stamp lands, so the strip's
 * room is there before the K.O. hold ends and nothing moves when it plays.
 */
export function ReelPayoff({ payoff, waiting = false }: { payoff: Payoff; waiting?: boolean }) {
  const levelUp = Boolean(payoff.level && payoff.level.to.level > payoff.level.from.level);
  const played = usePayoffPhase(levelUp, waiting);
  const held = useHeldHeight(waiting);
  const phase = waiting || held.measuring ? "done" : played.phase;
  const finish = played.finish;
  const ticked = phase !== "start";
  const seal = payoff.seal;
  const shownLevel = payoff.level && (ticked && phase !== "run" ? payoff.level.to.level : payoff.level.from.level);
  return <div ref={held.box} style={held.style} className="reel-payoff" data-phase={phase} data-waiting={waiting || undefined} data-level-up={levelUp || undefined} aria-hidden="true" onPointerDown={finish}>
    {seal && <p className="reel-payoff__seal" data-earned={(ticked && seal.earned) || undefined}>
      <span className="reel-payoff__mark">✪</span>
      <span>{sealWords(seal, ticked)}</span>
      {ticked && seal.earned && <b className="reel-payoff__earned">Earned</b>}
      {ticked && seal.needs && <span className="reel-payoff__needs">Needs {seal.needs}</span>}
    </p>}
    {payoff.stars > 0 && <p className="reel-payoff__star"><span className="reel-payoff__stamp">★</span> +{payoff.stars} Gold {payoff.stars === 1 ? "Star" : "Stars"}</p>}
    {payoff.level && <div className="reel-payoff__level">
      <span className="reel-payoff__label">{levelWords(payoff.level, phase === "done" ? payoff.level.to.level : shownLevel ?? payoff.level.from.level)}</span>
      <span className="reel-payoff__bar"><i data-reset={phase === "levelled" || undefined} style={{ "--payoff-pct": `${barPct(payoff, phase)}%` } as CSSProperties} /></span>
    </div>}
  </div>;
}
