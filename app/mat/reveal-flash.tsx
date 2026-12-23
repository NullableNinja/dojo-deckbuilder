// "Revealed by <card>": when a card's printed text reveals cards (the engine's `cards-revealed` event), the mat shows
// them face up for a moment beside the revealing fighter, as it shows a played card arriving, and announces the Fight
// Log's own line to screen readers. The label names the cards in words ("Revealed by <card>: <cards>"), so the faces are
// only the picture. With reduced motion the flash stands still for the same time (no fade, no movement). While a sheet
// or the mat's intro holds the screen (`hold`), the flash waits and plays when the mat is back. The flash is drawn in
// document.body: as a child of the mat's grid shell it took a row and pushed the whole mat down. Presentation only.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { EngineGame } from "./engine-session.ts";
import { fightLogLine } from "./fight-log.ts";
import { sessionCard, sessionCardName } from "./session-card-name.ts";
import { CardPicture } from "./mat-parts";
import { MOST_FACES, firstLook, revealLabel, revealSince, type Reveal } from "./reveal-flash-state.ts";
import "./reveal-flash.css";

/** How long the cards stay up: long enough to read a name, short enough not to hold up play. */
const SHOW_MS = 2600;
/** The revealing fighter's standee, on the table (desktop and tablet) or the phone mat. */
const STANDEE = { you: ".fighter-column--player .fighter-panel-art img, .pm-fighter--player", them: ".fighter-column--enemy .fighter-panel-art img, .pm-fighter--ai" };

/** Where the flash centres: over the revealing fighter's standee, or null (the stylesheet's side placement). */
function standeePoint(side: keyof typeof STANDEE): CSSProperties | null {
  const box = [...document.querySelectorAll(STANDEE[side])].find((element) => element.getClientRects().length)?.getBoundingClientRect();
  return box ? { "--reveal-x": `${Math.round(box.left + box.width / 2)}px`, "--reveal-y": `${Math.round(Math.max(8, box.top))}px` } as CSSProperties : null;
}

export function RevealFlash({ game, viewer, still, hold }: { game: EngineGame; viewer: number; still: boolean; hold: boolean }) {
  const looked = useRef(firstLook(game.events));
  const [shown, setShown] = useState<Reveal | null>(null);
  // Undefined until measured, so the flash never draws a frame in the wrong place; null is the stylesheet's placement.
  const [point, setPoint] = useState<CSSProperties | null | undefined>(undefined);
  const [line, setLine] = useState("");
  const count = game.events.length;
  useEffect(() => {
    const reveal = revealSince(game.events, looked.current);
    looked.current = count;
    if (!reveal) return;
    setLine(fightLogLine(game, viewer, game.events[reveal.at]) ?? "");
    setShown(reveal);
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  // The clock starts once nothing holds the screen, and the standee is measured a frame later, so a sheet that just
  // closed has left the layout as the player sees it.
  useEffect(() => {
    if (!shown || hold) return;
    const frame = window.requestAnimationFrame(() => setPoint(standeePoint(shown.player === viewer ? "you" : "them")));
    const timer = window.setTimeout(() => { setShown(null); setPoint(undefined); }, SHOW_MS);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [shown, hold]); // eslint-disable-line react-hooks/exhaustive-deps
  const faces = shown ? shown.cards.slice(0, MOST_FACES).map((id) => sessionCard(game, id)).filter((card) => card !== null) : [];
  return <>
    <p className="sr-only" role="status" aria-live="polite">{line}</p>
    {shown && !hold && point !== undefined && faces.length > 0 && createPortal(<aside key={shown.at} className={`reveal-flash reveal-flash--${shown.player === viewer ? "you" : "them"}${point ? " is-anchored" : ""}${still ? " is-still" : ""}`} style={point ?? undefined} aria-hidden="true">
      <span className="reveal-flash__label">{revealLabel(shown.source ? sessionCardName(game, shown.source) : "a card", shown.cards.map((id) => sessionCardName(game, id)))}</span>
      <span className="reveal-flash__cards">{faces.map((card, index) => <span className="reveal-flash__card" key={`${card.catalogId}-${index}`}><CardPicture card={card} lazy={false} /></span>)}
        {shown.cards.length > MOST_FACES && <b className="reveal-flash__more">+{shown.cards.length - MOST_FACES}</b>}</span>
    </aside>, document.body)}
  </>;
}
