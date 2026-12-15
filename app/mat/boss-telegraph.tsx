// The Boss's telegraph on the mat (docs/story-mode-build-plan.md §5.2; docs/boss-encounter-contract.md "Events the mat
// can show"): an intent strip naming the Attack the Boss has announced, and a phase card when it enters a new phase.
// Shown for every encounter (Story Mode's act elites and the finale); absent in any other match. Presentation only,
// read from the engine (app/mat/boss-telegraph-state.ts); with reduced motion the card appears without its slide.
//
// Boss rules revision 2 (docs/boss-encounter-v2.md) shows the Boss header instead: HP bar, phase pips, part HP and the
// deadline clock, the Intent memo for the next Boss turn (rule first, joke after), and, while an armor part holds, a
// radio group that aims the player's Attacks at the core or the part (keyboard: arrow keys; touch: 44px buttons).
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { aimableParts, bossAimOf, bossTelegraph, bossV2Header, setBossAim, type BossV2Header, type MemoLine, type MemoVerb, type PartView } from "./boss-telegraph-state";
import strikeIcon from "../assets/bosses/icon-strike.webp";
import guardIcon from "../assets/bosses/icon-guard.webp";
import statusIcon from "../assets/bosses/icon-status.webp";
import deadlineIcon from "../assets/bosses/icon-deadline.webp";
import partIcon from "../assets/bosses/icon-part.webp";
import clockFace from "../assets/bosses/deadline-clock-face.webp";
import platingIntact from "../assets/bosses/warranty-plating-intact.webp";
import platingCracked from "../assets/bosses/warranty-plating-cracked.webp";
import platingBroken from "../assets/bosses/warranty-plating-broken.webp";
import lockIntact from "../assets/bosses/acting-lock-intact.webp";
import lockCracked from "../assets/bosses/acting-lock-cracked.webp";
import lockBroken from "../assets/bosses/acting-lock-broken.webp";
import "./boss-telegraph.css";

/** The mat's act() sends each play-attack aimed where this header says. */
export { aimedAction } from "./boss-telegraph-state";

const PHASE_CARD_MS = 2600;
const ICONS: Record<MemoVerb, string> = { strike: strikeIcon, guardUp: guardIcon, status: statusIcon, deadline: deadlineIcon, armorPart: partIcon };
/** Each part's art by its data id (content/bosses/encounters.json); a part without art of its own uses the plating's. */
const PART_ART: Record<string, Record<PartView["state"], string>> = {
  plating: { intact: platingIntact, cracked: platingCracked, broken: platingBroken },
  lock: { intact: lockIntact, cracked: lockCracked, broken: lockBroken },
};

type PhaseCard = { key: string; name: string; index: number; count: number; transition: string | null };

/** A phase card for each new phase after the first, taken down after its moment on a timer of its own. */
function usePhaseCard(phaseKey: string | null, phase: Omit<PhaseCard, "key"> | null, tick: number) {
  const seen = useRef<string | null>(phaseKey);
  const [card, setCard] = useState<PhaseCard | null>(null);
  useEffect(() => {
    if (!phase || !phaseKey || phaseKey === seen.current) return;
    seen.current = phaseKey;
    if (phase.index === 0) return;
    setCard({ key: phaseKey, ...phase });
  }, [tick, phaseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardKey = card?.key ?? null;
  useEffect(() => {
    if (!cardKey) return;
    const timer = window.setTimeout(() => setCard((current) => (current?.key === cardKey ? null : current)), PHASE_CARD_MS);
    return () => window.clearTimeout(timer);
  }, [cardKey]);
  return card;
}

const PhaseCardView = ({ card }: { card: PhaseCard }) => <div className="boss-phase-card" key={card.key} aria-hidden="true">
  <span>Phase {card.index + 1} of {card.count}</span>
  <strong>{card.name}</strong>
  {card.transition && <small>{card.transition}</small>}
</div>;

type AimProps = { aim: string | null; onAim: (part: string | null) => void };

/** The player's aim for this game (kept with the game, so the mat's act() reads it: app/mat/boss-telegraph-state.ts). */
function useBossAim(game: unknown): AimProps {
  const [aim, setAim] = useState<string | null>(() => bossAimOf(game));
  useEffect(() => { setAim(bossAimOf(game)); }, [game]);
  return { aim, onAim: (part) => { setBossAim(game, part); setAim(part); } };
}

export function BossTelegraphStrip({ game, tick, still, compact = false }: { game: unknown; tick: number; still: boolean; compact?: boolean }) {
  const { aim, onAim } = useBossAim(game);
  const header = bossV2Header(game);
  const telegraph = header ? null : bossTelegraph(game);
  const phaseKey = header ? `${header.encounter}:${header.phase.index}` : telegraph ? `${telegraph.encounter}:${telegraph.phase.index}` : null;
  const phase = header ? { ...header.phase, transition: header.phase.line } : telegraph?.phase ?? null;
  const card = usePhaseCard(phaseKey, phase, tick);
  if (header) return <BossHeader header={header} still={still} compact={compact} aim={aim} onAim={onAim} card={card} />;
  if (!telegraph) return null;
  const { intent } = telegraph;
  return <div className={`boss-telegraph${still ? " is-still" : ""}`}>
    <p className="boss-intent" role="status" aria-live="polite">
      <span className="boss-intent-phase">Phase {telegraph.phase.index + 1} of {telegraph.phase.count} · {telegraph.phase.name}</span>
      {intent ? <span className="boss-intent-next"><b>Next: {intent.name}</b>{intent.zone ? <i>{intent.zone}</i> : null}<small>{intent.telegraph}</small></span>
        : <span className="boss-intent-next is-quiet"><small>Nothing announced</small></span>}
    </p>
    {card && <PhaseCardView card={card} />}
  </div>;
}

const Memo = ({ line }: { line: MemoLine }) => <li className={`boss-memo-line is-${line.verb}${line.done ? " is-done" : ""}`}>
  <img src={ICONS[line.verb]} alt="" width={32} height={32} />
  <p><b>{line.done && <span className="boss-memo-done">Done · </span>}{line.rule}</b>{line.joke && <small>{line.joke}</small>}
    {line.card && <span className="boss-memo-card"><i>{line.card.name}</i>{line.card.rules ? ` ${line.card.rules}` : ""}</span>}</p>
</li>;

function BossHeader({ header, still, compact, aim, onAim, card }: { header: BossV2Header; still: boolean; compact: boolean; card: PhaseCard | null } & AimProps) {
  const hpShare = header.maxHp ? Math.max(0, Math.min(100, (header.hp / header.maxHp) * 100)) : 0;
  const incoming = header.memo.find((line) => !line.done && line.verb === "strike") ?? header.memo.find((line) => !line.done);
  const memo = <>
    <h3>Intent memo · next Boss turn <span>Power is the Boss’s base. Card effects and defenses can change it.</span></h3>
    <ol>{header.memo.map((line, index) => <Memo key={`${index}:${line.verb}:${line.rule}`} line={line} />)}</ol>
    {header.standing.length > 0 && <ol className="boss-v2-standing">{header.standing.map((line) => <Memo key={`${line.verb}:${line.rule}`} line={line} />)}</ol>}
  </>;
  return <section className={`boss-telegraph boss-v2${still ? " is-still" : ""}`} aria-label={`Boss: ${header.fullName}`}>
    <header className="boss-v2-head">
      <div className="boss-v2-title">
        <span className="boss-v2-eyebrow">Phase {header.phase.index + 1} of {header.phase.count} · {header.phase.name}</span>
        <strong>{header.name}</strong>
      </div>
      <div className="boss-v2-hp" role="meter" aria-label="Boss HP" aria-valuemin={0} aria-valuemax={header.maxHp} aria-valuenow={header.hp}>
        <span className="boss-v2-hp-fill" style={{ width: `${hpShare}%` }} />
        <b>{header.hp} / {header.maxHp} HP</b>
      </div>
      <ol className="boss-v2-pips" aria-hidden="true">
        {Array.from({ length: header.phase.count }, (_, index) => <li key={index} className={index < header.phase.index ? "is-done" : index === header.phase.index ? "is-now" : ""} />)}
      </ol>
      {header.parts.map((part) => <div className={`boss-v2-part is-${part.state}`} key={part.id}>
        <img src={(PART_ART[part.id] ?? PART_ART.plating)[part.state]} alt="" width={40} height={40} />
        <span><b>{part.name}</b> {part.broken ? "Broken" : `${part.hp} / ${part.maxHp} HP`}</span>
      </div>)}
      {header.clocks.map((clock) => <div className="boss-v2-clock" key={clock.id}>
        <span className="boss-v2-clock-face" style={{ backgroundImage: `url(${clockFace})` }} aria-hidden="true"><b>{clock.left}</b></span>
        <span><b>{clock.name}</b> {clock.left} Boss turn{clock.left === 1 ? "" : "s"}{clock.toPostpone ? ` · ${clock.toPostpone} to postpone` : " · no postponement left"}</span>
      </div>)}
    </header>
    {compact ? <details className="boss-v2-memo boss-v2-memo--compact">
      <summary><span role="status" aria-live="polite">{incoming?.rule ?? "No action announced"}</span><small>Full Boss memo</small></summary>
      {memo}
    </details> : <div className="boss-v2-memo" role="status" aria-live="polite">{memo}</div>}
    <AimPicker parts={aimableParts(header)} aim={aim} onAim={onAim} />
    {card && <PhaseCardView card={card} />}
  </section>;
}

/** Aim your Attacks: the core or an intact part. A radio group (arrow keys move and choose; Home/End). */
function AimPicker({ parts, aim, onAim }: { parts: PartView[]; aim: string | null; onAim: (part: string | null) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const options = [{ id: null, label: "Core" }, ...parts.map((part) => ({ id: part.id, label: `${part.name} · ${part.hp} HP` }))];
  const current = options.some((option) => option.id === aim) ? aim : null;
  useEffect(() => { if (aim !== current) onAim(current); }, [aim, current, onAim]);
  if (options.length < 2) return null;
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = options.findIndex((option) => option.id === current);
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : (index + step + options.length) % options.length;
    onAim(options[next].id);
    group.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };
  return <div className="boss-v2-aim" role="radiogroup" aria-label="Aim your Attacks at" ref={group} onKeyDown={move}>
    <span aria-hidden="true">Aim</span>
    {options.map((option) => <button type="button" role="radio" key={option.id ?? "core"} aria-checked={option.id === current} tabIndex={option.id === current ? 0 : -1} onClick={() => onAim(option.id)}>{option.label}</button>)}
  </div>;
}
