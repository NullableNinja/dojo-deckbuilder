// Instant Replay (#replay and #replay/<code>): the Incident Archive and a shared decision cursor for the film room,
// Sensei's Review, and detached practice. The engine tape supplies every move, bookmark and reel beat.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import { buildReel } from "./replay-reel.ts";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { clashCardByCatalogId } from "../mat/clash-engine.ts";
import type { SavedSession } from "../mat/engine-session.ts";
import { buildFrames, replayBookmarks, replayPositions, type Seat } from "./replay-frames.ts";
import { ANNOUNCERS } from "../mat/commentary.ts";
import { foleyCuesFor } from "../mat/foley-cues.ts";
import { playFoleyCues } from "../ui/paper-foley";
import { radioArrowKeys } from "../ui/radio-keys";
import { decodeReplayOutcome, REPLAY_PREFIX } from "./replay-code.ts";
import { archivedMatches, removeArchivedMatch, useArchivedMatches, type ArchivedMatch } from "./replay-archive.ts";
import { relativeDay } from "./relative-day.ts";
import { readBinder, removeHighlight } from "../story/story-binder.ts";
import { RetiredMatchNotice } from "../play/retired-match-notice";
import { useRetiredCodes } from "../collection/use-retired-codes.ts";
import { incidentReport } from "./incident-report.ts";
import { CARE_PACKAGE_USED, carePackageUsed } from "../play/care-package.ts";
import { IncidentFindings, replayLink } from "./incident-report-ui";
import { SenseiReviewPanel } from "../learn/sensei-review-ui";
import { navigate, readPastedCode } from "../shell/routing";
import { matchLabel } from "../result/match-events.ts";
import { forgetResult, replayInitialMove, resultFor } from "../result/result-return.ts";
import { openFinishedResult } from "../mat/auto-finished-card";
import { launchRedo, useRedosOpen } from "../result/redo-launch.ts";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import "./incident-report.css";
import "./replay-page.css";
import "../ui/paste-field.css";
import { HeroIntro } from "../home/hero-intro";

const SPEEDS = [1, 2, 4] as const;
const REPLAY_CODE = new RegExp(`^${REPLAY_PREFIX}\\.[jz]\\.[A-Za-z0-9_-]+$`);

function ReplaySeat({ seat, side, active }: { seat: Seat; side: "left" | "right"; active: boolean }) {
  // A fighter's card, or a Boss seat's Profile (the Second Printing's), pictured by its name.
  const card = clashCardByCatalogId(seat.catalogId) ?? { name: seat.name, catalogId: seat.catalogId };
  const art = fighterIllustrationUrl(card) ?? artistUrl(card);
  const percent = Math.round((seat.hp / Math.max(1, seat.maxHp)) * 100);
  return <section className={`replay-seat replay-seat--${side}${active ? " is-active" : ""}`} aria-label={`${seat.name}: ${seat.hp} of ${seat.maxHp} HP, ${seat.belt} Belt, ${seat.xp} XP`}>
    <span className="replay-portrait" aria-hidden="true">{art && <img src={art} alt="" {...facingProps(art)} />}</span>
    <div><b>{seat.name}</b><span className="replay-hp" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span><small><span>{seat.hp}/{seat.maxHp}<span className="replay-seat-unit"> HP</span></span> <span>· {seat.belt}<span className="replay-seat-unit"> Belt</span></span><span className="replay-seat-xp"> · {seat.xp} XP</span></small></div>
  </section>;
}

/**
 * The step viewer's playback keys belong to its stage (UX-21): Space plays or pauses and the arrows step one move. On a
 * button, a speed radio or the scrubber those keys do that control's own job.
 */
function stageKey(event: React.KeyboardEvent, toggle: () => void, step: (delta: number) => void) {
  const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
  if (event.target !== event.currentTarget || (event.key !== " " && !delta)) return;
  event.preventDefault();
  if (delta) step(delta); else toggle();
}

/** Return keyboard focus to the reel opener when closing via Escape or the close button. */
const refocusWhenLost = (target: React.RefObject<HTMLElement | null>) => window.setTimeout(() => { if (document.activeElement === document.body) target.current?.focus({ preventScroll: true }); });

/**
 * The transport: Play is the viewer's one ember control (B1). Watching as a reel is a ghost beside it, "Reel" on phones,
 * after the scrubber in reading order.
 */
function ReplayTransport({ index, last, playing, nextBeat, step, toggle, seek, watch, watchButton }: { index: number; last: number; playing: boolean; nextBeat: number; step: (delta: number) => void; toggle: () => void; seek: (at: number) => void; watch: (() => void) | null; watchButton: React.RefObject<HTMLButtonElement | null> }) {
  return <div className="replay-transport" role="group" aria-label="Replay controls">
    <button type="button" disabled={index === 0} onClick={() => step(-1)} aria-label="Back one move">◀</button>
    <button type="button" className="is-play" onClick={toggle} aria-label={index >= last ? "Play again" : undefined} aria-pressed={playing}>{playing ? "Pause" : "Play"}</button>
    <button type="button" disabled={index >= last} onClick={() => step(1)} aria-label="Forward one move">▶</button>
    <button type="button" disabled={index >= last} onClick={() => seek(nextBeat < 0 ? last : nextBeat)}>{nextBeat < 0 ? "Finish" : "Next exchange"}</button>
    <label className="replay-scrub"><span className="sr-only">Replay move</span><input type="range" min={0} max={last} value={index} aria-valuetext={`Move ${index} of ${last}`} onChange={(event) => seek(Number(event.target.value))} /></label>
    <span className="replay-count" aria-hidden="true">{index}/{last}</span>
    {watch && <button type="button" ref={watchButton} className="replay-reel-button" aria-label={index === 0 ? "Watch as a reel" : "Watch as a reel from this move"} onClick={watch}><span className="replay-reel-long" aria-hidden="true">Watch as a reel</span><span className="replay-reel-short" aria-hidden="true">Reel</span></button>}
  </div>;
}

function Viewer({ saved, code, redosOpen }: { saved: SavedSession; code: string | null; redosOpen: boolean }) {
  const built = useMemo(() => buildFrames(saved), [saved]);
  const frames = built?.frames ?? null;
  const reel = useMemo(() => buildReel(saved), [saved]);
  const positions = useMemo(() => frames && reel ? replayPositions(frames, reel.beats) : null, [frames, reel]);
  const bookmarks = useMemo(() => frames ? replayBookmarks(frames) : [], [frames]);
  const [watchingBeat, setWatchingBeat] = useState<number | null>(null);
  const human = saved.setup.humanSeats[0] ?? 0;
  const report = useMemo(() => incidentReport(saved, human), [saved, human]);
  const [index, setIndex] = useState(() => Math.min(replayInitialMove(code), (frames?.length ?? 1) - 1));
  const [playing, setPlaying] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const [copied, setCopied] = useState("");
  const watchButton = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const reviewPanel = useRef<HTMLDivElement>(null);
  const last = (frames?.length ?? 1) - 1;
  const followReel = useCallback((beat: number) => {
    if (beat !== watchingBeat && positions) setIndex(Math.max(0, positions.moveAt(beat)));
  }, [watchingBeat, positions]);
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
  const attackCard = attack ? built?.card(String(attack.card)) ?? undefined : undefined;
  const labels = frame.seats.map((seat) => seat.name);
  const seek = (at: number) => { setPlaying(false); setIndex(Math.max(0, Math.min(last, at))); };
  const step = (delta: number) => seek(index + delta);
  const toggle = () => { if (index >= last && !playing) setIndex(0); setPlaying(!playing); };
  const onKey = (event: React.KeyboardEvent) => stageKey(event, toggle, step);
  const nextBeat = frames.findIndex((entry, at) => at > index && entry.events.some((event) => event.type === "attack" || event.type === "knockout"));
  const match = matchLabel(saved.setup.mode, saved.setup.event?.kind);
  const title = saved.setup.event?.context?.title;
  const replayMatch = title?.startsWith(`${match} · `) ? title : match;
  // Any one-person match can be taken over at a move before its end (never a match between friends), once Kata is open.
  const redoable = redosOpen && saved.setup.humanSeats.length <= 1;
  const practice = (at: number) => launchRedo(saved, at, frames[at]?.round ?? 1, code ?? undefined);
  const watch = () => {
    setPlaying(false);
    setWatchingBeat(positions?.beatAt(index) ?? -1);
  };
  const closeReel = () => { setWatchingBeat(null); refocusWhenLost(watchButton); };
  const jumpFromReview = (at: number) => { seek(at); stage.current?.focus(); stage.current?.scrollIntoView({ block: "start" }); };
  const openReview = () => {
    setPlaying(false);
    setReviewing(true);
    requestAnimationFrame(() => { reviewPanel.current?.focus(); reviewPanel.current?.scrollIntoView({ block: "start" }); });
  };
  return <div className="replay-viewer">
    <div className="replay-workspace">
      <h2 className="replay-match">{replayMatch}{carePackageUsed(saved.setup) && <small>{CARE_PACKAGE_USED}</small>}</h2>
      <nav className="replay-bookmarks" aria-label="Exchange bookmarks">
        {bookmarks.map(({ at, label }) => <button key={at} type="button" className="button ghost" aria-current={at === index ? "step" : undefined} title={`Move ${at}`} onClick={() => seek(at)}>{label}</button>)}
      </nav>
      {reel && watchingBeat !== null && <BoutReelDialog beats={reel.beats} start={reel.start} fighters={reel.fighters} place="Instant Replay" eyebrow={`${replayMatch} · Move ${index}`}
        cardName={reel.cardName} opening={reel.opening} closing={reel.closing} calls={reel.calls} initialBeat={watchingBeat} onBeat={followReel}
        speed={speed} onSpeed={(value) => { if (value !== 0) setSpeed(value); }} onClose={closeReel} onDismiss={closeReel} finishLabel="Back to the moves" />}
      <div ref={stage} className="replay-stage" tabIndex={0} role="group" aria-label="Replay stage: Space plays or pauses, the arrow keys step one move" aria-keyshortcuts="Space ArrowLeft ArrowRight" onKeyDown={onKey}>
        <div className="replay-seats">
          {frame.seats.map((seat, at) => <ReplaySeat key={at} seat={seat} side={at === human ? "left" : "right"} active={frame.active === at && frame.winner === null} />)}
        </div>
        <div className="replay-center">
          <span className="replay-round">{frame.winner !== null ? "Final" : `Round ${frame.round} · ${frame.phase}`}</span>
          {attack ? <figure className={`replay-exchange is-${Number(attack.damage) > 0 ? "hit" : "block"}`} key={String(attack.round) + String(attack.card) + index}>
            <img src={attackCard ? artistUrl(attackCard) ?? cardPlaceholderUrl : cardPlaceholderUrl} alt="" />
            <figcaption><b>{attackCard?.name ?? "Attack"}</b><span>{Number(attack.damage) > 0 ? `${attack.damage} damage` : "Blocked"}{attack.zone ? ` · ${attack.zone}` : ""}</span></figcaption>
            <i className="replay-stamp" aria-hidden="true">{Number(attack.damage) > 0 ? `−${attack.damage}` : "BLOCK"}</i>
          </figure> : <p className="replay-quiet">{index === 0 ? "The bell is about to ring." : "Waiting for the first exchange."}</p>}
          {frame.winner !== null && <strong className="replay-final">{frame.seats[frame.winner]?.name} wins</strong>}
        </div>
      </div>
      <div className="replay-desk" aria-live="off">{calls.map((call) => <p key={call.id} className={`is-${call.voice}`}><b>{ANNOUNCERS[call.voice].name}</b> {call.text}</p>)}</div>
      <div className="replay-actions" role="group" aria-label={`Actions for move ${index}`}>
        {saved.setup.humanSeats.length === 1 && <button type="button" className="button ghost" aria-expanded={reviewing} aria-controls="replay-review" onClick={openReview}>Review the match</button>}
        {redoable && <button type="button" className="button ghost" disabled={index >= last} onClick={() => practice(index)}>Practice from here</button>}
        {redoable && <small className="replay-practice-note">{index >= last ? "Choose an earlier move to practice." : "Practice pays no Merit."}</small>}
      </div>
      <div className="replay-speed" role="radiogroup" aria-label="Playback speed" onKeyDown={radioArrowKeys}><span>Speed</span>{SPEEDS.map((value) => <button key={value} type="button" role="radio" aria-checked={speed === value} tabIndex={speed === value ? 0 : -1} onClick={() => setSpeed(value)}>{value}×</button>)}</div>
      <ReplayTransport index={index} last={last} playing={playing} nextBeat={nextBeat} step={step} toggle={toggle} seek={seek} watch={reel ? watch : null} watchButton={watchButton} />
    </div>
    {code && <div className="incident-actions"><button type="button" className="button ghost" onClick={async () => { try { await navigator.clipboard.writeText(replayLink(code)); setCopied("Replay link copied."); } catch { setCopied("Copying was blocked by the browser."); } }}>Copy replay link</button><span role="status" aria-live="polite">{copied}</span></div>}
    {saved.setup.humanSeats.length === 1 && <div id="replay-review" ref={reviewPanel} tabIndex={-1} hidden={!reviewing}>
      {reviewing && <SenseiReviewPanel saved={saved} onRedo={redoable ? practice : undefined} onJump={jumpFromReview} move={index} />}
    </div>}
    {report && report.seats.length === 2 && <section className="incident-report" aria-labelledby="replay-report-title"><header><span className="eyebrow">Form IR-7</span><h2 id="replay-report-title">Incident Report</h2></header><IncidentFindings report={report} labels={labels} human={human} /></section>}
  </div>;
}

/** A face for an archived seat: the fighter's art, or nothing (the row's names still say who fought). */
function SeatFace({ catalogId }: { catalogId: string }) {
  const card = clashCardByCatalogId(catalogId);
  const art = card ? fighterIllustrationUrl(card) ?? artistUrl(card) : null;
  return <span className="replay-face">{art && <img src={art} alt="" loading="lazy" {...facingProps(art)} />}</span>;
}

/** One filed match: the verdict stamp, both fighters' faces, who fought, and when (B1). */
function ArchiveRow({ match }: { match: ArchivedMatch }) {
  const names = match.fighters.map((id) => clashCardByCatalogId(id)?.name ?? "A fighter");
  const won = match.winner === match.human;
  const rival = match.fighters.findIndex((_, seat) => seat !== match.human);
  return <button type="button" onClick={() => navigate({ page: "replay", code: match.code })}>
    <span className={`replay-result ${won ? "is-won" : "is-lost"}`}>{won ? "WON" : "LOST"}</span>
    <span className="replay-faces" aria-hidden="true"><SeatFace catalogId={match.fighters[match.human]} />{rival >= 0 && <SeatFace catalogId={match.fighters[rival]} />}</span>
    <b>{names[match.human]} vs {names.filter((_, seat) => seat !== match.human).join(", ")}</b>
    <small>{matchLabel(match.mode, match.event)} · {match.rounds} rounds{match.carePackage ? ` · ${CARE_PACKAGE_USED}` : ""} · <time dateTime={match.at}>{relativeDay(match.at)}</time></small>
  </button>;
}

function Archive() {
  const matches = useArchivedMatches();
  const retired = useRetiredCodes(matches.map((match) => match.code));
  const [paste, setPaste] = useState("");
  const [checkPaste, setCheckPaste] = useState(false);
  const codeFromPaste = readPastedCode(paste, "replay");
  const validCode = Boolean(codeFromPaste && REPLAY_CODE.test(codeFromPaste));
  const invalidPaste = checkPaste && Boolean(paste.trim()) && !validCode;
  return <>
    <section className="replay-archive" aria-labelledby="archive-title">
      <h2 id="archive-title">Incident Archive</h2>
      {matches.length > 0 && <p>{matches.length === 1 ? "Your last finished match on this device." : `Your last ${matches.length} finished matches on this device.`} Watch any of them again, or share its link.</p>}
      {matches.length ? <ol>{matches.map((match) => {
        if (retired.has(match.code)) return <li key={match.id}><RetiredMatchNotice action={{ label: "Remove", onClick: () => removeArchivedMatch(match.id), ariaLabel: "Remove this match from the Incident Archive" }} /></li>;
        return <li key={match.id}><ArchiveRow match={match} /></li>;
      })}</ol> : <div className="replay-empty-state">
        <p className="replay-empty">No replays yet. Every match you finish on this device is saved here, so you can watch it again, step through the big moments, or send it to a friend.</p>
        <button type="button" className="button primary" onClick={() => navigate({ page: "playtest" })}>Play a Quick Duel <span aria-hidden="true">→</span></button>
      </div>}
    </section>
    <form className="replay-paste" onSubmit={(event) => { event.preventDefault(); setCheckPaste(true); if (validCode && codeFromPaste) navigate({ page: "replay", code: codeFromPaste }); }}>
      <label htmlFor="replay-paste-input">Watch a shared replay</label>
      <div><input id="replay-paste-input" value={paste} onBlur={() => setCheckPaste(true)} onChange={(event) => setPaste(event.target.value)} placeholder="Replay link or code" aria-invalid={invalidPaste || undefined} aria-describedby={invalidPaste ? "replay-paste-error" : undefined} /><button type="submit" className="button primary" disabled={!paste.trim()}>Watch</button></div>
      {invalidPaste && <p id="replay-paste-error" className="paste-field-error" role="status">Paste the whole replay link or code.</p>}
    </form>
  </>;
}

/**
 * A retired First Printing replay (app/play/retired-match.ts): the one message, and Remove where this device files the code
 * (the Incident Archive, the Highlight Binder), which takes it out of both and goes back to the archive.
 */
function RetiredReplay({ code }: { code: string }) {
  const filed = archivedMatches().filter((match) => match.code === code);
  const kept = readBinder().filter((entry) => entry.code === code);
  const remove = () => {
    for (const match of filed) removeArchivedMatch(match.id);
    for (const entry of kept) removeHighlight(entry.id);
    navigate({ page: "replay" });
  };
  const label = filed.length ? "Remove" : "Take out";
  return <RetiredMatchNotice action={filed.length || kept.length ? { label, onClick: remove, ariaLabel: filed.length ? "Remove this match from this device" : "Take this match out of the Highlight Binder" } : undefined} />;
}

export default function ReplayPage({ code }: { code?: string }) {
  // Opened from a match result: the way back reopens that result (app/result/result-return.ts).
  const backTo = useMemo(() => resultFor(code), [code]);
  const [saved, setSaved] = useState<SavedSession | null | "loading" | "invalid" | "retired">(code ? "loading" : null);
  const redosOpen = useRedosOpen();
  useEffect(() => {
    if (!code) { setSaved(null); return; }
    let live = true;
    setSaved("loading");
    void decodeReplayOutcome(code).then((result) => { if (live) setSaved(result ?? "invalid"); });
    return () => { live = false; };
  }, [code]);
  return <main className="page-shell shell replay-page" aria-labelledby="replay-title">
    <header className="page-hero"><div><span className="eyebrow">Department film room</span><h1 id="replay-title">Instant Replay</h1>{!code && <HeroIntro>Browse recent bouts, jump to a key exchange, or practice a move again.</HeroIntro>}</div>{code && <div className="replay-hero-actions">{backTo && <button type="button" className="button primary" onClick={() => { forgetResult(); openFinishedResult(backTo); }}><span aria-hidden="true">‹</span> Back to the result</button>}<button type="button" className="button ghost" onClick={() => navigate({ page: "replay" })}>All replays</button></div>}</header>
    {saved === "loading" && <p className="replay-quiet">Unsealing the evidence…</p>}
    {saved === "retired" && code && <RetiredReplay code={code} />}
    {saved === "invalid" && <p className="replay-error">That replay code could not be read. It may be cut short, or from a different version of the rules.</p>}
    {saved && typeof saved === "object" && <Viewer key={code} saved={saved} code={code ?? null} redosOpen={redosOpen} />}
    {!code && <Archive />}
  </main>;
}
