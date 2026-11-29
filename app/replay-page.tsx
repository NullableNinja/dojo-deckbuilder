// Instant Replay (#replay and #replay/<code>): the Incident Archive of recent matches, and a viewer that
// replays any match in the engine one decision at a time, with a scrubber, play/pause, the commentary of each
// moment, Paper Foley, and the Incident Report underneath. Nothing here decides a rule: every frame is the
// engine's own state after that decision.
import { useEffect, useMemo, useState } from "react";
import { artistUrl, fighterIllustrationUrl } from "./card-art";
import { clashCardByCatalogId } from "./clash-engine.ts";
import { EngineSession, type EngineEvent, type SavedSession } from "./engine-session.ts";
import { commentaryFor, ANNOUNCERS, type CommentaryLine } from "./commentary.ts";
import { foleyCuesFor } from "./foley-cues.ts";
import { playFoleyCues } from "./paper-foley";
import { decodeReplay, REPLAY_PREFIX } from "./replay-code.ts";
import { useArchivedMatches } from "./replay-archive.ts";
import { incidentReport } from "./incident-report.ts";
import { IncidentFindings, replayLink } from "./incident-report-ui";
import { SenseiReviewPanel } from "./sensei-review-ui";
import { navigate } from "./routing";
import cardPlaceholderUrl from "./assets/art/card-placeholder-v2.webp";
import "./incident-report.css";

type Seat = { name: string; catalogId: string; hp: number; maxHp: number; belt: string; xp: number; focus: number; boss: boolean };
type Frame = { round: number; phase: string; active: number; seats: Seat[]; events: EngineEvent[]; calls: CommentaryLine[]; attack: EngineEvent | null; winner: number | null };

const cardName = (catalogId: unknown) => typeof catalogId === "string" ? clashCardByCatalogId(catalogId)?.name ?? "a card" : "a card";

/** Every frame of a match: the starting table, then the table after each decision. */
function buildFrames(saved: SavedSession): Frame[] | null {
  const session = EngineSession.restore({ ...saved, decisions: [] });
  if (!session) return null;
  const { game } = session;
  const belts = game.definition.progression.belts;
  let lastAttack: EngineEvent | null = null;
  const snap = (events: EngineEvent[], firstIndex: number): Frame => {
    lastAttack = [...events].reverse().find((event) => event.type === "attack") ?? lastAttack;
    const names = { fighter: (seat: unknown) => typeof seat === "number" ? game.players[seat]?.character.name ?? "A fighter" : "A fighter", card: cardName, hp: (seat: unknown) => typeof seat === "number" ? game.players[seat]?.hp ?? 0 : 0 };
    return {
      round: game.round, phase: game.phase, active: game.activePlayer, winner: game.winner, events, attack: lastAttack,
      calls: commentaryFor(events, firstIndex, names),
      seats: game.players.map((seat) => ({ name: seat.character.name, catalogId: seat.character.catalogId ?? "", hp: Math.max(0, seat.hp), maxHp: seat.maxHp, belt: belts[seat.beltIndex]?.name ?? "White", xp: seat.xp, focus: seat.focus, boss: Boolean(seat.isBoss) })),
    };
  };
  const frames = [snap(game.events.slice(), 0)];
  for (const decision of saved.decisions) {
    const before = game.events.length;
    if (!(decision.kind === "choice" ? session.choose(decision.optionId) : session.act(decision.action))) return null;
    frames.push(snap(game.events.slice(before), before));
  }
  return frames;
}

const SPEEDS = [1, 2, 4] as const;

function ReplaySeat({ seat, side, active }: { seat: Seat; side: "left" | "right"; active: boolean }) {
  const card = clashCardByCatalogId(seat.catalogId);
  const art = card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined;
  const percent = Math.round((seat.hp / Math.max(1, seat.maxHp)) * 100);
  return <section className={`replay-seat replay-seat--${side}${active ? " is-active" : ""}`} aria-label={`${seat.name}: ${seat.hp} of ${seat.maxHp} HP, ${seat.belt} Belt`}>
    <span className="replay-portrait" aria-hidden="true">{art && <img src={art} alt="" />}</span>
    <div><b>{seat.name}</b><span className="replay-hp" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span><small>{seat.hp}/{seat.maxHp} HP · {seat.belt} Belt · {seat.xp} XP</small></div>
  </section>;
}

function Viewer({ saved, code }: { saved: SavedSession; code: string | null }) {
  const frames = useMemo(() => buildFrames(saved), [saved]);
  const human = saved.setup.humanSeats[0] ?? 0;
  const report = useMemo(() => incidentReport(saved, human), [saved, human]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const [copied, setCopied] = useState("");
  const last = (frames?.length ?? 1) - 1;
  useEffect(() => {
    if (!playing || !frames) return;
    if (index >= last) { setPlaying(false); return; }
    // Frames with something to watch hold longer than quiet ones (a pass, a draw).
    const busy = frames[index + 1].events.some((event) => ["attack", "knockout", "promotion", "purchase", "scene-change", "combo-completed", "victory"].includes(event.type));
    const timer = window.setTimeout(() => setIndex((value) => value + 1), (busy ? 1100 : 260) / speed);
    return () => window.clearTimeout(timer);
  }, [playing, index, speed, frames, last]);
  useEffect(() => { if (playing && frames?.[index]) playFoleyCues(foleyCuesFor(frames[index].events, human)); }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!frames) return <p className="replay-error">This replay no longer matches the current rules, so it cannot be played back.</p>;
  const frame = frames[index];
  // The latest calls up to this frame, so the desk is never empty while scrubbing.
  const calls = frames.slice(0, index + 1).flatMap((entry) => entry.calls).slice(-3);
  const attack = frame.attack;
  const attackCard = attack ? clashCardByCatalogId(String(attack.card)) : undefined;
  const labels = frame.seats.map((seat) => seat.name);
  const step = (delta: number) => { setPlaying(false); setIndex((value) => Math.max(0, Math.min(last, value + delta))); };
  const onKey = (event: React.KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement && event.target.type === "range") return;
    if (event.key === " ") { event.preventDefault(); setPlaying((value) => !value); }
    if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
  };
  const nextBeat = () => { const target = frames.findIndex((entry, at) => at > index && entry.events.some((event) => event.type === "attack" || event.type === "knockout")); setPlaying(false); setIndex(target === -1 ? last : target); };
  return <div className="replay-viewer" onKeyDown={onKey}>
    <div className="replay-stage">
      <ReplaySeat seat={frame.seats[human]} side="left" active={frame.active === human && frame.winner === null} />
      <div className="replay-center">
        <span className="replay-round">{frame.winner !== null ? "Final" : `Round ${frame.round} · ${frame.phase}`}</span>
        {attack ? <figure className={`replay-exchange is-${Number(attack.damage) > 0 ? "hit" : "block"}`} key={String(attack.round) + String(attack.card) + index}>
          <img src={attackCard ? artistUrl(attackCard) ?? cardPlaceholderUrl : cardPlaceholderUrl} alt="" />
          <figcaption><b>{attackCard?.name ?? "Attack"}</b><span>{Number(attack.damage) > 0 ? `${attack.damage} damage` : "Blocked"}{attack.zone ? ` · ${attack.zone}` : ""}</span></figcaption>
          <i className="replay-stamp" aria-hidden="true">{Number(attack.damage) > 0 ? `−${attack.damage}` : "BLOCK"}</i>
        </figure> : <p className="replay-quiet">The bell is about to ring.</p>}
        {frame.winner !== null && <strong className="replay-final">{frame.seats[frame.winner]?.name} wins</strong>}
      </div>
      <ReplaySeat seat={frame.seats[1 - human]} side="right" active={frame.active !== human && frame.winner === null} />
    </div>
    <div className="replay-desk" aria-live="off">{calls.map((call) => <p key={call.id} className={`is-${call.voice}`}><b>{ANNOUNCERS[call.voice].name}</b> {call.text}</p>)}</div>
    <div className="replay-transport" role="group" aria-label="Replay controls">
      <button type="button" onClick={() => step(-index)} aria-label="Back to the start">⏮</button>
      <button type="button" onClick={() => step(-1)} aria-label="Back one move">◀</button>
      <button type="button" className="is-play" onClick={() => { if (index >= last) setIndex(0); setPlaying((value) => !value); }} aria-pressed={playing}>{playing ? "Pause" : index >= last ? "Play again" : "Play"}</button>
      <button type="button" onClick={() => step(1)} aria-label="Forward one move">▶</button>
      <button type="button" onClick={nextBeat}>Next exchange</button>
      <label className="replay-scrub"><span className="sr-only">Move {index} of {last}</span><input type="range" min={0} max={last} value={index} onChange={(event) => { setPlaying(false); setIndex(Number(event.target.value)); }} /></label>
      <span className="replay-count">{index}/{last}</span>
      <div className="replay-speed" role="radiogroup" aria-label="Playback speed">{SPEEDS.map((value) => <button key={value} type="button" role="radio" aria-checked={speed === value} onClick={() => setSpeed(value)}>{value}×</button>)}</div>
    </div>
    {code && <div className="incident-actions"><button type="button" className="button ghost" onClick={async () => { try { await navigator.clipboard.writeText(replayLink(code)); setCopied("Replay link copied."); } catch { setCopied("Copying was blocked by the browser."); } }}>Copy replay link</button><span role="status" aria-live="polite">{copied}</span></div>}
    {saved.setup.humanSeats.length === 1 && <SenseiReviewPanel saved={saved} onJump={(at) => { setPlaying(false); setIndex(Math.min(last, at)); window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }} />}
    {report && report.seats.length === 2 && <section className="incident-report" aria-labelledby="replay-report-title"><header><span className="eyebrow">Form IR-7</span><h2 id="replay-report-title">Incident Report</h2></header><IncidentFindings report={report} labels={labels} human={human} /></section>}
  </div>;
}

function Archive() {
  const matches = useArchivedMatches();
  const [paste, setPaste] = useState("");
  const pasted = paste.trim();
  const codeFromPaste = pasted.includes("#replay/") ? decodeURIComponent(pasted.split("#replay/")[1] ?? "") : pasted;
  return <>
    <section className="replay-archive" aria-labelledby="archive-title">
      <h2 id="archive-title">Incident Archive</h2>
      <p>{matches.length === 1 ? "Your last finished match on this device." : `Your last ${matches.length || "few"} finished matches on this device.`} Watch any of them again, or share its link.</p>
      {matches.length ? <ol>{matches.map((match) => {
        const names = match.fighters.map((id) => clashCardByCatalogId(id)?.name ?? "A fighter");
        const won = match.winner === match.human;
        return <li key={match.id}><button type="button" onClick={() => navigate({ page: "replay", code: match.code })}>
          <span className={`replay-result ${won ? "is-won" : "is-lost"}`}>{won ? "WON" : "LOST"}</span>
          <b>{names[match.human]} vs {names.filter((_, seat) => seat !== match.human).join(", ")}</b>
          <small>{match.event === "daily" ? "Daily Bout · " : match.event === "orientation" ? "Orientation Day · " : ""}{match.mode.replace("-", " ")} · {match.rounds} rounds · {new Date(match.at).toLocaleDateString()}</small>
        </button></li>;
      })}</ol> : <p className="replay-empty">Nothing filed yet. Finish a match on the engine mat and it lands here.</p>}
    </section>
    <form className="replay-paste" onSubmit={(event) => { event.preventDefault(); if (codeFromPaste.startsWith(REPLAY_PREFIX)) navigate({ page: "replay", code: codeFromPaste }); }}>
      <label htmlFor="replay-paste-input">Watch a shared replay</label>
      <div><input id="replay-paste-input" value={paste} onChange={(event) => setPaste(event.target.value)} placeholder="Paste a replay link or a PFR1 code" /><button type="submit" className="button primary" disabled={!codeFromPaste.startsWith(REPLAY_PREFIX)}>Watch</button></div>
    </form>
  </>;
}

export default function ReplayPage({ code }: { code?: string }) {
  const [saved, setSaved] = useState<SavedSession | null | "loading" | "invalid">(code ? "loading" : null);
  useEffect(() => {
    if (!code) { setSaved(null); return; }
    let live = true;
    setSaved("loading");
    void decodeReplay(code).then((result) => { if (live) setSaved(result ?? "invalid"); });
    return () => { live = false; };
  }, [code]);
  return <main className="page-shell shell replay-page" aria-labelledby="replay-title">
    <header className="replay-hero"><div><span className="eyebrow">Department film room</span><h1 id="replay-title">Instant Replay</h1><p>Every match is its setup plus its moves, so the engine can play any of them back exactly. Scrub, step, or let it run with the commentary.</p></div>{code && <button type="button" className="button ghost" onClick={() => navigate({ page: "replay" })}>All replays</button>}</header>
    {saved === "loading" && <p className="replay-quiet">Unsealing the evidence…</p>}
    {saved === "invalid" && <p className="replay-error">That replay code could not be read. It may be cut short, or from a different version of the rules.</p>}
    {saved && typeof saved === "object" && <Viewer saved={saved} code={code ?? null} />}
    {!code && <Archive />}
  </main>;
}
