// Concept B, "Highlight Reel": three to five beats of the match that mattered (first blood, the biggest hit, the turn,
// a reversal or a Belt, the finish), each played on the fight's own Location with the fighters' real poses, the card
// that did it flying in, and both HP bars with their numbers. It plays once, then waits; every beat is a button, so it
// can be stepped by touch or keyboard. Reduced motion (or ?still=1) shows the same beats as a contact sheet of stills.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { posesFor } from "../../mat/bout-reel.ts";
import type { PoseId } from "../../mat/fighter-sprites";
import { Standee, SheetActions, summaryOf, youWord } from "./parts";
import type { LabMatch } from "./lab-matches.ts";
import type { Moment } from "../../replay/match-highlights.ts";
import "./highlight-reel.css";

const BEAT_MS = 2600;
const IMPACT_MS = 520;

type Frame = { key: string; label: string; round: number; text: string; moment: Moment | null };

function framesOf(match: LabMatch): Frame[] {
  const { hl, fighters } = match;
  const frames: Frame[] = hl.moments.map((moment) => ({ key: `${moment.kind}-${moment.index}`, label: moment.label, round: moment.round, text: moment.text, moment }));
  const w = hl.winner ?? 0;
  const quote = match.quotes.winner ? ` “${match.quotes.winner}”` : "";
  frames.push({ key: "final", label: "Knockout", round: hl.rounds, text: `${fighters[w].short} wins in round ${hl.rounds} with ${hl.finish.hp[w]} HP left.${quote}`, moment: null });
  return frames;
}

function Stage({ match, frame, impact, still }: { match: LabMatch; frame: Frame; impact: boolean; still: boolean }) {
  const { hl, fighters } = match;
  const beat = frame.moment?.beat ?? hl.finish;
  const hp = beat.hp;
  const named = [{ name: fighters[0].short, maxHp: fighters[0].maxHp }, { name: fighters[1].short, maxHp: fighters[1].maxHp }] as const;
  const poses: [PoseId, PoseId] = posesFor(beat, impact, hp, named);
  const strike = beat.kind === "attack" ? beat : null;
  const w = hl.winner ?? 0;
  const style = match.backdrop ? ({ "--hr-backdrop": `url("${match.backdrop}")` } as CSSProperties) : undefined;
  return <div className={`hr-stage${match.backdrop ? " has-backdrop" : ""}${impact ? " is-impact" : ""}${strike ? ` hr-stage--from-${strike.attacker === 0 ? "left" : "right"}` : ""}`} style={style}>
    <div className="hr-hp" aria-hidden="true">
      {([0, 1] as const).map((side) => <div key={side} className={`hr-hp-side hr-hp-side--${side === 0 ? "you" : "them"}`}>
        <b>{fighters[side].short}{side === match.you ? <small> · You</small> : null}</b>
        <span className="hr-hp-track"><i style={{ "--hp": Math.max(0, hp[side]) / fighters[side].maxHp } as CSSProperties} /></span>
        <span className="hr-hp-num">{Math.max(0, hp[side])}<small>/{fighters[side].maxHp} HP</small></span>
      </div>)}
    </div>
    <span className="hr-chip" aria-hidden="true">{frame.label} · Round {frame.round}</span>
    <Standee fighter={fighters[0]} pose={poses[0]} facing="right" className="hr-fighter hr-fighter--left" />
    <Standee fighter={fighters[1]} pose={poses[1]} facing="left" className="hr-fighter hr-fighter--right" />
    {strike && <span key={`card-${frame.key}`} className={`hr-card hr-card--${strike.attacker === 0 ? "left" : "right"}`} aria-hidden="true">
      {match.cardArt(strike.card) ? <img src={match.cardArt(strike.card)} alt="" /> : <i />}
      <b>{match.cardName(strike.card)}</b>
    </span>}
    {strike && (impact || still) && strike.damage > 0 && <span key={`pop-${frame.key}`} className={`hr-pop hr-pop--${strike.attacker === 0 ? "right" : "left"}${strike.damage >= 7 ? " is-heavy" : ""}`} aria-hidden="true">−{strike.damage}</span>}
    {!strike && beat.kind === "finish" && <>
      <span className="hr-ko" aria-hidden="true">K.O.</span>
      {match.quotes.winner && <span className={`hr-say hr-say--${w === 0 ? "left" : "right"}`} aria-hidden="true">{match.quotes.winner}</span>}
    </>}
    {beat.kind === "promotion" && <span className={`hr-belt hr-belt--${beat.player === 0 ? "left" : "right"}`} aria-hidden="true">{beat.belt} Belt</span>}
  </div>;
}

export function HighlightReel({ match, still, startBeat = -1 }: { match: LabMatch; still: boolean; startBeat?: number }) {
  const frames = framesOf(match);
  const [at, setAt] = useState(startBeat >= 0 ? Math.min(startBeat, frames.length - 1) : 0);
  const [playing, setPlaying] = useState(!still && startBeat < 0);
  const [impact, setImpact] = useState(startBeat >= 0);
  const stepped = useRef(false);

  useEffect(() => {
    if (still) return;
    setImpact(false);
    const hit = window.setTimeout(() => setImpact(true), IMPACT_MS);
    const next = playing ? window.setTimeout(() => { if (at < frames.length - 1) setAt(at + 1); else setPlaying(false); }, BEAT_MS) : 0;
    return () => { window.clearTimeout(hit); window.clearTimeout(next); };
  }, [at, playing, still, frames.length]);

  const go = (index: number) => { stepped.current = true; setPlaying(false); setAt(Math.max(0, Math.min(frames.length - 1, index))); };
  const onKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowRight") { event.preventDefault(); go(at + 1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); go(at - 1); }
  };

  if (still) {
    return <section className="hr is-still" aria-labelledby="hr-title">
      <p className="sr-only">{summaryOf(match)}</p>
      <header className="hr-head"><p className="hr-verdict">{youWord(match)} · {match.mode}</p><h2 id="hr-title" className="hr-title">{match.hl.headline}</h2></header>
      <ol className="hr-sheet">
        {frames.map((frame, index) => <li key={frame.key} className="hr-still">
          <Stage match={match} frame={frame} impact still />
          <p className="hr-still-caption"><b>{index + 1}. {frame.label}</b> <span>Round {frame.round}.</span> {frame.text}</p>
        </li>)}
      </ol>
      <SheetActions match={match} shareLabel="Share the reel" />
    </section>;
  }

  const frame = frames[at];
  return <section className="hr" aria-labelledby="hr-title" onKeyDown={onKey}>
    <p className="sr-only">{summaryOf(match)}</p>
    <header className="hr-head"><p className="hr-verdict">{youWord(match)} · {match.mode}</p><h2 id="hr-title" className="hr-title">{match.hl.headline}</h2></header>
    <div className="hr-screen">
      <Stage key={frame.key} match={match} frame={frame} impact={impact} still={false} />
      <p className="hr-caption" aria-live={stepped.current ? "polite" : "off"}><b>{frame.label}.</b> {frame.text}</p>
    </div>
    <div className="hr-controls">
      <button type="button" className="kl-btn hr-step" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous highlight">‹</button>
      <button type="button" className="kl-btn hr-play" onClick={() => { stepped.current = true; if (!playing && at === frames.length - 1) setAt(0); setPlaying(!playing); }} aria-pressed={playing}>{playing ? "Pause" : at === frames.length - 1 ? "Play again" : "Play"}</button>
      <button type="button" className="kl-btn hr-step" onClick={() => go(at + 1)} disabled={at === frames.length - 1} aria-label="Next highlight">›</button>
      <ol className="hr-chapters" aria-label="Highlights">
        {frames.map((entry, index) => <li key={entry.key}><button type="button" aria-current={index === at ? "step" : undefined} onClick={() => go(index)} className={index < at ? "is-seen" : ""}>
          <span className="hr-chapter-num">{index + 1}</span><span className="hr-chapter-label">{entry.label}</span>
        </button></li>)}
      </ol>
    </div>
    <SheetActions match={match} shareLabel="Share the reel" />
  </section>;
}
