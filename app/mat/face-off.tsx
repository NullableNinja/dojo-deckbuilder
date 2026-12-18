// The Face-off: before the first bell, both fighters step onto the stage and say their piece, chosen by the Living
// Dojo banter (app/mat/banter.ts): an authored conversation for this exact pair, played turn by turn with each line on
// its own speaker's side, or a line each (reactive, rivalry, aimed at this opponent, first meeting or rematch, or
// general). Tap FIGHT, press Enter or Escape, or wait. Presentation only. A special match's Fight waits until its
// verdict has loaded (app/result/match-verdicts.tsx), so nothing can be filed before the code that files it is here.
import { useEffect, useRef, useState } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { deliveryNote, useFaceOffBanter } from "./banter-runtime";
import type { Said } from "./banter";
import { playFoley } from "../ui/paper-foley";
import { trapTab } from "../ui/focus-trap";
import { useFighterRank } from "../forge/fighter-rank";
import type { EngineSeat, EventContext, EngineSession } from "./engine-session.ts";
import { useVerdictsReady } from "../result/match-verdicts";
import "./face-off.css";
import { useShellHold } from "../shell/shell-busy-hooks";

const HOLD_MS = 5200;
const TURN_MS = 1900;

function Bubble({ said }: { said: Said }) {
  const note = deliveryNote(said.delivery);
  return <blockquote className={`face-off-bubble${note ? ` is-${note}` : ""}`} key={`${said.id}:${said.text}`}>{note === "writes" ? <><small>writes</small> {said.text}</> : note === "captioned" ? <em>[{said.text}]</em> : `“${said.text}”`}</blockquote>;
}

const fighterArtOf = (seat: EngineSeat) => fighterIllustrationUrl(seat.character) ?? artistUrl(seat.character);

/** One side of the ring: the fighter's art and name, with the last line they said; a Boss on the right is marked. */
function FaceOffFighter({ seat, side, line, listening }: { seat: EngineSeat; side: "left" | "right"; line: Said | null; listening: boolean }) {
  const art = fighterArtOf(seat);
  return <figure className={`face-off-fighter face-off-fighter--${side}${side === "right" && seat.isBoss ? " is-boss" : ""}${listening ? " is-listening" : ""}`}>
        {line && <Bubble said={line} />}
        <img src={art} alt="" {...facingProps(art)} />
        <Caption seat={seat} />
      </figure>;
}

/** How many conversation turns are showing. A conversation reveals one turn at a time; the bell waits until the last
 *  line has been read, then rings by itself (longer when motion is still). */
function useConversationPacing(talk: unknown, turnCount: number, still: boolean, done: { current: () => void }) {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    if (turnCount > 1 && shown < turnCount) { const timer = window.setTimeout(() => setShown((value) => value + 1), still ? TURN_MS + 600 : TURN_MS); return () => window.clearTimeout(timer); }
  }, [turnCount, shown, still]);
  useEffect(() => {
    if (!talk) return;
    const hold = Math.max(HOLD_MS, turnCount * TURN_MS + 2400) + (still ? 1500 : 0);
    const timer = window.setTimeout(() => done.current(), hold);
    return () => window.clearTimeout(timer);
  }, [talk, still]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}

/** A fighter's name; a ranked fighter of the player's wears the title over it (docs/design/fighter-ranks-study.md). */
function Caption({ seat }: { seat: EngineSeat }) {
  const rank = useFighterRank(seat.id, seat.character.catalogId ?? "");
  return <figcaption>{rank && <small className="face-off-rank">{rank}</small>}{seat.character.name}</figcaption>;
}

/** Whether a bout opens with the Face-off: a new two-fighter bout, not yet begun (a Classic Story chapter has its own). */
export const opensWithFaceOff = ({ game, decisions, setup }: Pick<EngineSession, "game" | "decisions" | "setup">) =>
  game.players.length === 2 && decisions.length === 0 && game.round === 1 && game.winner === null && setup.event?.kind !== "story";

export function FaceOff({ left, right, matchId, mode, still, briefing, eventKind, onDone }: { left: EngineSeat; right: EngineSeat; matchId: string; mode: string; still: boolean; briefing?: EventContext; eventKind?: string; onDone: () => void }) {
  useShellHold("reveal");
  const ready = useVerdictsReady(eventKind);
  const leftId = left.character.catalogId ?? "", rightId = right.character.catalogId ?? "";
  const talk = useFaceOffBanter({ matchId, mode, left: leftId, right: rightId, rightIsBoss: Boolean(right.isBoss) });
  const turns = talk?.kind === "conversation" ? talk.turns : [];
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  // Fight, Escape and the end of the banter all start the bout; while the verdict loads, they wait for it.
  const go = useRef(onDone);
  go.current = onDone;
  const waiting = useRef(false);
  const readyNow = useRef(ready);
  readyNow.current = ready;
  const done = useRef(() => { if (readyNow.current) go.current(); else waiting.current = true; });
  useEffect(() => { if (ready && waiting.current) { waiting.current = false; go.current(); } }, [ready]);
  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true });
    playFoley("slide");
    // A modal over the mat: Tab stays on its controls (Fight!), never reaching the hidden mat behind it.
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") done.current(); else trapTab(event, dialogRef.current); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const shown = useConversationPacing(talk, turns.length, still, done);
  // Each side shows the latest line its own speaker has said, so speakers keep their identity whichever seat they sit in.
  const latest = (side: "left" | "right"): Said | null => {
    if (!talk || talk.kind === "silence") return null;
    if (talk.kind === "lines") return talk.lines[side === "left" ? 0 : 1];
    const id = side === "left" ? leftId : rightId;
    return [...turns.slice(0, shown)].reverse().find((turn) => turn.speakerId === id) ?? null;
  };
  const current = turns[Math.min(shown, turns.length) - 1];
  const rivalry = talk && talk.kind !== "silence" ? talk.rivalry ?? null : null;
  const leftLine = latest("left"), rightLine = latest("right");
  return <div className={`face-off${still ? " is-still" : ""}${talk?.kind === "conversation" ? " is-conversation" : ""}`} role="dialog" aria-modal="true" aria-labelledby="face-off-title" ref={dialogRef}>
    <span className="face-off-rays" aria-hidden="true" />
    <h2 id="face-off-title" className="sr-only">{left.character.name} versus {right.character.name}{briefing ? `. ${briefing.title}` : rivalry ? `: ${rivalry}` : ""}</h2>
    {briefing && <p className="face-off-rivalry"><span>{briefing.title}</span><b>{briefing.facts[0]?.value}</b></p>}
    {!briefing && rivalry && <p className="face-off-rivalry"><span>Rivalry on file</span><b>{rivalry}</b></p>}
    {talk?.kind === "conversation" && !rivalry && !briefing && <p className="face-off-rivalry is-banter"><span>Overheard at the mat</span><b>{turns.length > 1 ? `${Math.min(shown, turns.length)} of ${turns.length}` : "Banter"}</b></p>}
    <div className="face-off-ring">
      <FaceOffFighter seat={left} side="left" line={leftLine} listening={Boolean(current && current.speakerId !== leftId)} />
      <b className="face-off-vs" aria-hidden="true">VS</b>
      <FaceOffFighter seat={right} side="right" line={rightLine} listening={Boolean(current && current.speakerId !== rightId)} />
    </div>
    <p className="sr-only" aria-live="polite">{current ? `${current.speakerId === leftId ? left.character.name : right.character.name}: ${current.text}` : [leftLine, rightLine].filter(Boolean).map((line) => `${line!.speakerId === leftId ? left.character.name : right.character.name}: ${line!.text}`).join(". ")}</p>
    <button type="button" ref={buttonRef} className="bout-fight face-off-go" aria-disabled={!ready || undefined} aria-busy={!ready || undefined} onClick={() => { if (!ready) return; playFoley("bell"); onDone(); }}>{ready ? <>Fight! <span aria-hidden="true">→</span></> : "Loading…"}</button>
  </div>;
}
