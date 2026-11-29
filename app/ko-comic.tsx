// The K.O. Comic Strip: when a match ends on a knockout, the mat folds into three panels of the final
// exchange (the setup, the impact, the paperwork) before the result. Fighters with sprites strike and fall in
// their own poses; the rest get the comic treatment on their portrait. Presentation only.
import { useEffect, useRef } from "react";
import { artistUrl } from "./card-art";
import { resolveSprite, type PoseId } from "./fighter-sprites";
import { clashCardByCatalogId } from "./clash-engine.ts";
import { playFoley } from "./paper-foley";
import type { EngineEvent, EngineGame } from "./engine-session.ts";
import cardPlaceholderUrl from "./assets/art/card-placeholder-v2.webp";
import "./ko-comic.css";

export type KoStory = { attacker: number; defender: number; card: string; damage: number; zone: string | null; round: number };

/** The last strike before the knockout, or null when the K.O. did not come from an Attack. */
export function koStory(game: EngineGame): KoStory | null {
  const events = game.events as EngineEvent[];
  const ko = [...events].reverse().find((event) => event.type === "knockout");
  if (!ko) return null;
  const koIndex = events.lastIndexOf(ko);
  const strike = [...events.slice(0, koIndex)].reverse().find((event) => event.type === "attack");
  if (!strike || strike.defender !== ko.player || Number(strike.damage) <= 0) return null;
  return { attacker: Number(strike.attacker), defender: Number(strike.defender), card: String(strike.card), damage: Number(strike.damage), zone: typeof strike.zone === "string" ? strike.zone : null, round: Number(strike.round) || game.round };
}

const WORDS = [{ min: 7, words: ["KA-BLAM!", "OVERTIME!", "HIYAH!!"] }, { min: 4, words: ["WHAM!", "KRAK!", "STAMPED!"] }, { min: 0, words: ["POW!", "BONK!", "FILED!"] }];
const HOLD_MS = 5600;

function Figure({ game, seat, pose, className }: { game: EngineGame; seat: number; pose: PoseId; className: string }) {
  const card = game.players[seat].character;
  const sprite = resolveSprite(card, pose);
  return <span className={`ko-figure ${className}${sprite.source === "portrait" ? " is-portrait" : ""}`} aria-hidden="true">{sprite.url && <img src={sprite.url} alt="" />}</span>;
}

export function KoComic({ game, story, still, onDone }: { game: EngineGame; story: KoStory; still: boolean; onDone: () => void }) {
  const attacker = game.players[story.attacker].character;
  const defender = game.players[story.defender].character;
  const card = clashCardByCatalogId(story.card);
  const word = (WORDS.find((tier) => story.damage >= tier.min) ?? WORDS[2]).words[story.round % 3];
  const strikePose = (`strike-${(story.zone ?? "mid").toLowerCase()}` as PoseId);
  const done = useRef(onDone);
  done.current = onDone;
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    buttonRef.current?.focus();
    if (!still) { playFoley("whoosh", 1, 200); playFoley("tear-heavy", 1.3, 1500); playFoley("knockout", 1, 2900); }
    const timer = window.setTimeout(() => done.current(), still ? HOLD_MS + 2000 : HOLD_MS);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") done.current(); };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, [still]);
  const summary = `Round ${story.round}: ${attacker.name} lands ${card?.name ?? "an Attack"} for ${story.damage}. ${defender.name} is knocked out.`;
  return <div className={`ko-comic${still ? " is-still" : ""}`} role="dialog" aria-modal="true" aria-label="Knockout comic" aria-describedby="ko-comic-summary">
    <p id="ko-comic-summary" className="sr-only">{summary}</p>
    <div className="ko-strip" aria-hidden="true">
      <section className="ko-panel ko-panel--1">
        <span className="ko-caption">Round {story.round}. {attacker.name} files a {story.zone ? story.zone.toLowerCase() : ""} {card?.name ?? "strike"}.</span>
        <Figure game={game} seat={story.attacker} pose={strikePose} className="ko-figure--attacker" />
        <img className="ko-card" src={card ? artistUrl(card) ?? cardPlaceholderUrl : cardPlaceholderUrl} alt="" />
        <span className="ko-lines" />
      </section>
      <section className="ko-panel ko-panel--2">
        <span className="ko-burst" />
        <b className="ko-word">{word}</b>
        <span className="ko-damage">−{story.damage}</span>
        <Figure game={game} seat={story.defender} pose={story.damage >= 7 ? "heavy-hit" : "hit-reel"} className="ko-figure--reel" />
      </section>
      <section className="ko-panel ko-panel--3">
        <Figure game={game} seat={story.defender} pose="ko-flat" className="ko-figure--down" />
        <span className="ko-stamp">CASE<br />CLOSED</span>
        <span className="ko-caption ko-caption--bottom">{defender.name} is filed under defeated.</span>
      </section>
    </div>
    <button type="button" ref={buttonRef} className="bout-fight ko-continue" onClick={onDone}>See the result <span aria-hidden="true">→</span></button>
  </div>;
}
