// The K.O. beat (docs/design/result-page/plan.md M6; owner, Dec 12: "Keep the 1.4s K.O."): one short moment under the
// stage lights between the knockout and the result. The winner in their victory pose, the loser down, a big K.O.! and
// a manila tape with the finishing move. It holds for KO_BEAT_MS; a tap anywhere, Skip, Enter or Escape ends it at
// once. It never plays under reduced motion or after the player already saw the ending (the Auto pop-up's card): the
// mat skips it (app/result/result-flow.ts). Visual only; the result's live region says the outcome in words.
import { useEffect, useRef } from "react";
import { facingProps } from "../cards/card-art";
import { resolveSprite } from "./fighter-sprites";
import type { EngineGame } from "./engine-session.ts";
import type { KoStory } from "../replay/ko-story.ts";
import { KO_BEAT_MS } from "../result/result-flow.ts";
import { sessionCard, type CardNameSource } from "./session-card-name.ts";
import { LAYER, TopLayer } from "../shell/top-layer";
import { pressThenRun } from "./press-then-run.ts";
import "./ko-beat.css";

export function KoBeat({ game, story, onDone }: { game: EngineGame; story: KoStory; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  const skipRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    skipRef.current?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => done.current(), KO_BEAT_MS);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); done.current(); } };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, []);
  // The result is a whole page to build: Skip shows it was pressed first, and the result follows the paint.
  const skip = () => { if (skipRef.current) pressThenRun(skipRef.current, () => done.current()); else done.current(); };
  const winner = resolveSprite(game.players[story.attacker].character, "victory");
  const loser = resolveSprite(game.players[story.defender].character, "ko-flat");
  const move = sessionCard(game as unknown as CardNameSource, story.card)?.name ?? "The finishing move";
  const tape = [`Round ${story.round}`, move, story.zone, `${story.damage} damage`].filter(Boolean).join(" · ");
  return <TopLayer rank={LAYER.page}>
    <section className="ko-beat" aria-label="Knockout">
      <button type="button" ref={skipRef} className="ko-beat-skip" onClick={skip}>Skip <span aria-hidden="true">»</span></button>
      <div className="ko-beat-stage" onClick={skip} aria-hidden="true">
        <span className="ko-beat-floor" />
        {winner.url && <img className="ko-beat-winner" src={winner.url} alt="" draggable={false} {...facingProps(winner.url)} />}
        {loser.url && <span className={`ko-beat-loser${loser.source === "portrait" ? " is-portrait" : ""}`}><img src={loser.url} alt="" draggable={false} {...facingProps(loser.url)} /></span>}
        <b className="ko-beat-word">K.O.!</b>
        <span className="ko-beat-tape">{tape}</span>
        <span className="ko-beat-hint">Tap to see the result</span>
      </div>
    </section>
  </TopLayer>;
}
