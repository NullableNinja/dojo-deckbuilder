// The Face-off: before the first bell, both fighters step onto the stage and say their piece, chosen by the Living
// Dojo banter (app/mat/banter.ts): an authored conversation for this exact pair, played turn by turn with each line on
// its own speaker's side, or a line each (reactive, rivalry, aimed at this opponent, first meeting or rematch, or
// general). Tap FIGHT, press Enter or Escape, or wait. Presentation only.
import { useEffect, useRef, useState } from "react";
import { artistUrl, facingProps, fighterIllustrationUrl } from "../cards/card-art";
import { deliveryNote, useFaceOffBanter } from "./banter-runtime";
import type { Said } from "./banter";
import { playFoley } from "../ui/paper-foley";
import { trapTab } from "../ui/focus-trap";
import { useFighterRank } from "../forge/fighter-rank";
import type { EngineSeat, EventContext } from "./engine-session.ts";
import "./face-off.css";
import { useShellHold } from "../shell/shell-busy-hooks";

const HOLD_MS = 5200;
const TURN_MS = 1900;

function Bubble({ said }: { said: Said }) {
  const note = deliveryNote(said.delivery);
  return <blockquote className={`face-off-bubble${note ? ` is-${note}` : ""}`} key={`${said.id}:${said.text}`}>{note === "writes" ? <><small>writes</small> {said.text}</> : note === "captioned" ? <em>[{said.text}]</em> : `“${said.text}”`}</blockquote>;
}

/** A fighter's name; a ranked fighter of the player's wears the title over it (docs/design/fighter-ranks-study.md). */
function Caption({ seat }: { seat: EngineSeat }) {
  const rank = useFighterRank(seat.id, seat.character.catalogId ?? "");
  return <figcaption>{rank && <small className="face-off-rank">{rank}</small>}{seat.character.name}</figcaption>;
}

export function FaceOff({ left, right, matchId, mode, still, briefing, onDone }: { left: EngineSeat; right: EngineSeat; matchId: string; mode: string; still: boolean; briefing?: EventContext; onDone: () => void }) {
  useShellHold("reveal");
  const leftId = left.character.catalogId ?? "", rightId = right.character.catalogId ?? "";
  const talk = useFaceOffBanter({ matchId, mode, left: leftId, right: rightId, rightIsBoss: Boolean(right.isBoss) });
  const turns = talk?.kind === "conversation" ? talk.turns : [];
  const [shown, setShown] = useState(1);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true });
    playFoley("slide");
    // A modal over the mat: Tab stays on its controls (Fight!), never reaching the hidden mat behind it.
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") done.current(); else trapTab(event, dialogRef.current); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // A conversation reveals one turn at a time; the bell waits until the last line has been read.
  useEffect(() => {
    if (turns.length > 1 && shown < turns.length) { const timer = window.setTimeout(() => setShown((value) => value + 1), still ? TURN_MS + 600 : TURN_MS); return () => window.clearTimeout(timer); }
  }, [turns.length, shown, still]);
  useEffect(() => {
    if (!talk) return;
    const hold = Math.max(HOLD_MS, turns.length * TURN_MS + 2400) + (still ? 1500 : 0);
    const timer = window.setTimeout(() => done.current(), hold);
    return () => window.clearTimeout(timer);
  }, [talk, still]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each side shows the latest line its own speaker has said, so speakers keep their identity whichever seat they sit in.
  const latest = (side: "left" | "right"): Said | null => {
    if (!talk || talk.kind === "silence") return null;
    if (talk.kind === "lines") return talk.lines[side === "left" ? 0 : 1];
    const id = side === "left" ? leftId : rightId;
    return [...turns.slice(0, shown)].reverse().find((turn) => turn.speakerId === id) ?? null;
  };
  const current = turns[Math.min(shown, turns.length) - 1];
  const art = (seat: EngineSeat) => fighterIllustrationUrl(seat.character) ?? artistUrl(seat.character);
  const rivalry = talk && talk.kind !== "silence" ? talk.rivalry ?? null : null;
  const leftLine = latest("left"), rightLine = latest("right");
  return <div className={`face-off${still ? " is-still" : ""}${talk?.kind === "conversation" ? " is-conversation" : ""}`} role="dialog" aria-modal="true" aria-labelledby="face-off-title" ref={dialogRef}>
    <span className="face-off-rays" aria-hidden="true" />
    <h2 id="face-off-title" className="sr-only">{left.character.name} versus {right.character.name}{briefing ? `. ${briefing.title}` : rivalry ? `: ${rivalry}` : ""}</h2>
    {briefing && <p className="face-off-rivalry"><span>{briefing.title}</span><b>{briefing.facts[0]?.value}</b></p>}
    {!briefing && rivalry && <p className="face-off-rivalry"><span>Rivalry on file</span><b>{rivalry}</b></p>}
    {talk?.kind === "conversation" && !rivalry && !briefing && <p className="face-off-rivalry is-banter"><span>Overheard at the mat</span><b>{turns.length > 1 ? `${Math.min(shown, turns.length)} of ${turns.length}` : "Banter"}</b></p>}
    <div className="face-off-ring">
      <figure className={`face-off-fighter face-off-fighter--left${current && current.speakerId !== leftId ? " is-listening" : ""}`}>
        {leftLine && <Bubble said={leftLine} />}
        <img src={art(left)} alt="" {...facingProps(art(left))} />
        <Caption seat={left} />
      </figure>
      <b className="face-off-vs" aria-hidden="true">VS</b>
      <figure className={`face-off-fighter face-off-fighter--right${right.isBoss ? " is-boss" : ""}${current && current.speakerId !== rightId ? " is-listening" : ""}`}>
        {rightLine && <Bubble said={rightLine} />}
        <img src={art(right)} alt="" {...facingProps(art(right))} />
        <Caption seat={right} />
      </figure>
    </div>
    <p className="sr-only" aria-live="polite">{current ? `${current.speakerId === leftId ? left.character.name : right.character.name}: ${current.text}` : [leftLine, rightLine].filter(Boolean).map((line) => `${line!.speakerId === leftId ? left.character.name : right.character.name}: ${line!.text}`).join(". ")}</p>
    <button type="button" ref={buttonRef} className="bout-fight face-off-go" onClick={() => { playFoley("bell"); onDone(); }}>Fight! <span aria-hidden="true">→</span></button>
  </div>;
}
