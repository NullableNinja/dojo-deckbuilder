// The Face-off: before the first bell, both fighters step onto the stage and say their piece (a taunt each,
// or their rivalry's exchange). Tap FIGHT, press Enter or Escape, or wait a few seconds. Presentation only.
import { useEffect, useRef } from "react";
import { artistUrl, fighterIllustrationUrl } from "./card-art";
import { faceOff } from "./fighter-voices.ts";
import { playFoley } from "./paper-foley";
import type { EngineSeat } from "./engine-session.ts";
import "./face-off.css";

const HOLD_MS = 5200;

export function FaceOff({ left, right, seed, still, onDone }: { left: EngineSeat; right: EngineSeat; seed: number; still: boolean; onDone: () => void }) {
  const talk = faceOff(left.character.catalogId ?? "", right.character.catalogId ?? "", seed);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    buttonRef.current?.focus();
    playFoley("slide");
    const timer = window.setTimeout(() => done.current(), still ? HOLD_MS + 1500 : HOLD_MS);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") done.current(); };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, [still]);
  const art = (seat: EngineSeat) => fighterIllustrationUrl(seat.character) ?? artistUrl(seat.character);
  return <div className={`face-off${still ? " is-still" : ""}`} role="dialog" aria-modal="true" aria-labelledby="face-off-title">
    <span className="face-off-rays" aria-hidden="true" />
    <h2 id="face-off-title" className="sr-only">{left.character.name} versus {right.character.name}{talk.rivalry ? `: ${talk.rivalry.name}` : ""}</h2>
    {talk.rivalry && <p className="face-off-rivalry"><span>Rivalry on file</span><b>{talk.rivalry.name}</b></p>}
    <div className="face-off-ring">
      <figure className="face-off-fighter face-off-fighter--left">
        {talk.left && <blockquote className="face-off-bubble">“{talk.left}”</blockquote>}
        <img src={art(left)} alt="" />
        <figcaption>{left.character.name}</figcaption>
      </figure>
      <b className="face-off-vs" aria-hidden="true">VS</b>
      <figure className={`face-off-fighter face-off-fighter--right${right.isBoss ? " is-boss" : ""}`}>
        {talk.right && <blockquote className="face-off-bubble">“{talk.right}”</blockquote>}
        <img src={art(right)} alt="" />
        <figcaption>{right.character.name}</figcaption>
      </figure>
    </div>
    <button type="button" ref={buttonRef} className="bout-fight face-off-go" onClick={() => { playFoley("bell"); onDone(); }}>Fight! <span aria-hidden="true">→</span></button>
  </div>;
}
