// The Bosses V3 header on the mat (docs/bosses-v3.md §6), read from app/mat/boss-v3-header.ts. Phone first: at most two
// memo lines show (one on a compact phone header), each with its answer; the rest and every card's rules wait behind a 44px "more" toggle. Composure is
// a row of pips, a Flustered Boss gets a brass stamp, a wind-up gets an interrupt meter. A screen reader hears one
// sentence per new plan. Art comes from app/assets/bosses/ by the file names the ChatGPT art queue uses; until a file
// exists, a labelled placeholder drawn in CSS stands in, so a dropped-in file shows with no code change. With reduced
// motion the stamp appears without its press.
import { useEffect, useRef, useState } from "react";
import { bossAimOf, setBossAim } from "./boss-telegraph-state";
import { bossV3Header, memoAnnouncement, memoAnnouncementKey, stageHealBeat, type BossV3Header, type V3Line, type V3LineKind } from "./boss-v3-header";
import { AimPicker } from "./boss-aim-picker";
import { healthTier } from "../ui/hp-words.ts";
import "./boss-v3.css";

/** Every image in app/assets/bosses/, by file name without its extension. */
const ART: Record<string, string> = Object.fromEntries(Object.entries(import.meta.glob("../assets/bosses/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>)
  .map(([path, url]) => [path.split("/").pop()!.replace(/\.webp$/, ""), url]));
const art = (name: string) => ART[name] ?? null;

/** Each line's icon (the art queue's names first, then the existing set). */
const ICON: Record<V3LineKind, string[]> = {
  strike: ["icon-strike"], windup: ["icon-windup", "icon-strike"], guard: ["icon-guard"], status: ["icon-status"],
  deadline: ["icon-deadline"], part: ["icon-part"], flustered: ["stamp-flustered"],
};
function Icon({ kind }: { kind: V3LineKind }) {
  const src = ICON[kind].map(art).find(Boolean);
  return src ? <img className="boss-v3-icon" src={src} alt="" width={28} height={28} /> : <span className={`boss-v3-icon boss-v3-placeholder is-${kind}`} aria-hidden="true">{kind === "flustered" ? "!" : kind[0].toUpperCase()}</span>;
}

function Pips({ composure }: { composure: BossV3Header["composure"] }) {
  const filled = art("composure-pip-filled"); const empty = art("composure-pip-empty");
  // One image with one name ("Composure 2 of 3"): its pips are spans, not list items, since an image has no list inside.
  return <span className="boss-v3-pips" role="img" aria-label={`Composure ${composure.left} of ${composure.max}`}>
    {Array.from({ length: composure.max }, (_, index) => {
      const on = index < composure.left; const src = on ? filled : empty;
      return <span key={index} className={`boss-v3-pip${on ? " is-on" : ""}`}>{src ? <img src={src} alt="" width={18} height={18} /> : null}</span>;
    })}
  </span>;
}

function FlusteredStamp({ still }: { still: boolean }) {
  const src = art("stamp-flustered");
  return <span className={`boss-v3-stamp${still ? " is-still" : ""}`} role="img" aria-label="Flustered">{src ? <img src={src} alt="" width={64} height={64} /> : "Flustered"}</span>;
}

const Line = ({ line }: { line: V3Line }) => <li className={`boss-v3-line is-${line.kind} is-${line.state}`}>
  <Icon kind={line.kind} />
  <p><b>{line.rule}</b>{line.answer && <span className="boss-v3-answer">{line.state === "answered" ? "Answered" : line.answer}</span>}</p>
</li>;

function WindupMeter({ windup }: { windup: NonNullable<BossV3Header["windup"]> }) {
  const share = windup.interrupt ? Math.min(100, (windup.dealt / windup.interrupt) * 100) : 0;
  const cap = art("meter-endcap");
  return <div className="boss-v3-windup">
    <span><b>{windup.name}</b> {windup.landing ? "lands this turn" : "lands next turn"}</span>
    <div className="boss-v3-meter" role="meter" aria-label={`Interrupt ${windup.name}`} aria-valuemin={0} aria-valuemax={windup.interrupt} aria-valuenow={windup.dealt}>
      <span className="boss-v3-meter-fill" style={{ width: `${share}%` }} />
      {cap ? <img className="boss-v3-meter-cap" src={cap} alt="" width={24} height={24} /> : <i className="boss-v3-meter-cap is-placeholder" aria-hidden="true" />}
      <b>{windup.dealt} / {windup.interrupt}</b>
    </div>
  </div>;
}

function PartChip({ part }: { part: BossV3Header["parts"][number] }) {
  const src = art(`${part.id}-${part.state}`); // the art queue names part art `<part id>-<intact|cracked|broken>`
  return <span className={`boss-v3-part is-${part.state}`}>
    {src ? <img src={src} alt="" width={36} height={36} /> : <i className="boss-v3-placeholder is-part" aria-hidden="true">{part.name.split(" ").map((word) => word[0]).join("")}</i>}
    <span><b>{part.name}</b> {part.broken ? "Broken" : `${part.hp} / ${part.maxHp}`}</span>
  </span>;
}

const BEAT_MS = 2600;
/** The between-stage heal as a card over the header, for its moment: each heal once, and none replayed when a saved
 * fight opens (the heal already in the log when the strip mounts counts as seen). */
function StageHealCard({ game }: { game: unknown }) {
  const beat = stageHealBeat(game);
  const seen = useRef(beat?.key ?? null);
  const [shown, setShown] = useState<{ key: number; line: string } | null>(null);
  useEffect(() => {
    if (!beat || beat.key === seen.current) return;
    seen.current = beat.key;
    setShown(beat);
    const timer = window.setTimeout(() => setShown((current) => (current?.key === beat.key ? null : current)), BEAT_MS);
    return () => window.clearTimeout(timer);
  }, [beat?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown ? <p className="boss-v3-heal-card" key={shown.key} role="status">{shown.line}</p> : null;
}

/** The lines that matter most now (two, or one on a compact phone header): open plan lines first, then standing ones. */
const visibleLines = (header: BossV3Header, count: number) => [...header.memo.filter((line) => line.state === "open"), ...header.standing].slice(0, count);

export function BossV3Strip({ game, still, compact }: { game: unknown; tick: number; still: boolean; compact: boolean }) {
  const header = bossV3Header(game);
  const [aim, setAim] = useState<string | null>(() => bossAimOf(game));
  useEffect(() => { setAim(bossAimOf(game)); }, [game]);
  if (!header) return null;
  const hpShare = header.maxHp ? Math.max(0, Math.min(100, (header.hp / header.maxHp) * 100)) : 0;
  const shown = visibleLines(header, compact ? 1 : 2);
  const rest = [...header.memo, ...header.standing].filter((line) => !shown.includes(line));
  const cards = header.memo.filter((line) => line.card);
  const more = rest.length > 0 || cards.length > 0;
  const onAim = (part: string | null) => { setBossAim(game, part); setAim(part); };
  return <section className={`boss-telegraph boss-v3${still ? " is-still" : ""}${compact ? " is-compact" : ""}`} aria-label={`Boss: ${header.fullName}`}>
    <StageHealCard game={game} />
    <header className="boss-v3-head">
      <div className="boss-v3-title">
        <span className="boss-v3-eyebrow">Phase {header.phase.index + 1}/{header.phase.count} · {header.phase.name}</span>
        <strong>{header.name}</strong>
      </div>
      <div className={`boss-v3-hp hp-tier-${healthTier(header.hp, header.maxHp)}`} role="meter" aria-label="Boss HP" aria-valuemin={0} aria-valuemax={header.maxHp} aria-valuenow={header.hp}>
        <span className="boss-v3-hp-fill" style={{ width: `${hpShare}%` }} />
        <b>{header.hp} / {header.maxHp}</b>
      </div>
      <Pips composure={header.composure} />
      {header.composure.flustered && <FlusteredStamp still={still} />}
    </header>
    <div className="boss-v3-memo">
      {!compact && <h3>Next turn</h3>}
      <ol>{shown.map((line, index) => <Line key={`${index}:${line.rule}`} line={line} />)}</ol>
      {header.windup && <WindupMeter windup={header.windup} />}
      {header.parts.length > 0 && <div className="boss-v3-parts">{header.parts.map((part) => <PartChip key={part.id} part={part} />)}</div>}
      <details className={`boss-v3-more${more ? "" : " is-landscape-only"}`}>
        <summary>{rest.length ? `+${rest.length} more` : cards.length ? "Card rules" : "Boss status"}</summary>
        {rest.length > 0 && <ol>{rest.map((line, index) => <Line key={`rest:${index}:${line.rule}`} line={line} />)}</ol>}
        <div className="boss-v3-landscape-extras">
          <p className="boss-v3-eyebrow">Phase {header.phase.index + 1}/{header.phase.count} · {header.phase.name}</p>
          <Pips composure={header.composure} />
          {header.windup && <WindupMeter windup={header.windup} />}
          {header.parts.length > 0 && <div className="boss-v3-parts">{header.parts.map((part) => <PartChip key={part.id} part={part} />)}</div>}
        </div>
        {cards.map((line, index) => <p key={`card:${index}`} className="boss-v3-card"><i>{line.card!.name}</i> {line.card!.rules}</p>)}
      </details>
    </div>
    <AimPicker parts={header.parts.filter((part) => !part.broken)} aim={aim} onAim={onAim} />
  </section>;
}

/**
 * The polite live region of a V3 fight. It stays mounted for the whole fight, between stages too, and starts empty, so
 * each Boss's first plan is heard; it then speaks once per plan (memoAnnouncementKey), never on a step or a crack.
 */
export function BossV3Announcer({ game }: { game: unknown }) {
  const header = bossV3Header(game);
  const key = header ? memoAnnouncementKey(header) : null;
  const sentence = header ? memoAnnouncement(header) : null;
  const [said, setSaid] = useState("");
  // A trailing no-break space alternates, so a new plan that reads like the last one still changes the text and is heard.
  useEffect(() => { if (sentence) setSaid((previous) => `${sentence}${previous.endsWith("\u00a0") ? "" : "\u00a0"}`); }, [key, sentence]);
  return <span className="boss-v3-sr" role="status" aria-live="polite">{said}</span>;
}
