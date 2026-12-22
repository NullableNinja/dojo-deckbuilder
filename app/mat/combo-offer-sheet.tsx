// One sheet for a Combo offer (Second Printing): a Belt promotion's draft or a quiet Breakthrough the player opened.
// The player picks the Combo to learn and, when they already know the most they may, the Combo it replaces, on this
// one sheet, then confirms. Built on the mat's decision sheet (app/mat/choice-dialog.css), so it reads like every other
// decision in both themes.
import { useEffect, useRef, useState } from "react";
import type { EngineCard } from "./clash-engine.ts";
import type { ComboOfferSheet as Sheet } from "./mat-view.ts";
import { CardPicture } from "./mat-parts";
import "./combo-offer-sheet.css";
import { useShellHold } from "../shell/shell-busy-hooks";

type Props<Answer> = {
  sheet: Sheet<Answer>; eyebrow: string; title: string; prompt: string;
  onAnswer: (answer: Answer) => void;
  /** Close without answering (a standing offer keeps waiting); a promotion's draft has none and must be answered. */
  onLater?: () => void;
  /** Hand the seat to Auto, which answers this draft with the engine's default (the sheet covers the AUTO button). */
  onAuto?: () => void;
};

export function ComboOfferSheet<Answer>({ sheet, eyebrow, title, prompt, onAnswer, onLater, onAuto }: Props<Answer>) {
  useShellHold("modal");
  const sheetRef = useRef<HTMLElement>(null);
  const [offerId, setOfferId] = useState<string | null>(sheet.offers.length === 1 ? sheet.offers[0].instanceId ?? null : null);
  const [forgetId, setForgetId] = useState<string | null>(null);
  const offer = sheet.offers.find((card) => card.instanceId === offerId) ?? null;
  const answer = offerId && (sheet.forget.length === 0 || forgetId) ? sheet.answer(offerId, forgetId) : null;
  useTrappedFocus(sheetRef, onLater);
  return <div className="qd-choice" role="presentation">
    <section ref={sheetRef} className="qd-choice__sheet tone-brass combo-offer-sheet" role="dialog" aria-modal="true" aria-labelledby="combo-offer-title" aria-describedby="combo-offer-prompt">
      <header className="qd-choice__head"><div><span className="qd-choice__eyebrow">{eyebrow}</span><h2 id="combo-offer-title">{title}</h2><p id="combo-offer-prompt">{prompt}</p></div></header>
      <CardPicks label="Combo to learn" cards={sheet.offers} picked={offerId} onPick={setOfferId} />
      {sheet.forget.length > 0 && <>
        <h3 className="combo-offer-sheet__step">You know {sheet.forget.length}, the most you may. Forget one:</h3>
        <CardPicks label="Combo to forget" cards={sheet.forget} picked={forgetId} onPick={setForgetId} forgetting />
      </>}
      <footer className="qd-choice__secondary combo-offer-sheet__actions">
        {onAuto && <button type="button" className="qd-choice__auto" onClick={onAuto}>Let Auto play<small>Auto answers this with the default</small></button>}
        {onLater && <button type="button" onClick={onLater}>Later</button>}
        {sheet.decline && <button type="button" onClick={() => onAnswer(sheet.decline!.answer)}>{sheet.decline.label}</button>}
        <button type="button" className="combo-offer-sheet__learn" disabled={answer === null} onClick={() => answer !== null && onAnswer(answer)}>
          {offer ? `Learn ${offer.name}` : "Pick a Combo"}
        </button>
      </footer>
    </section>
  </div>;
}

function CardPicks({ label, cards, picked, onPick, forgetting = false }: { label: string; cards: EngineCard[]; picked: string | null; onPick: (id: string) => void; forgetting?: boolean }) {
  return <div className="qd-choice__options has-cards" role="group" aria-label={label}>
    {cards.map((card) => <button type="button" key={card.instanceId} className={`is-card${picked === card.instanceId ? " is-picked" : ""}${forgetting ? " is-forget" : ""}`} aria-pressed={picked === card.instanceId} onClick={() => onPick(card.instanceId!)}>
      <span className="qd-choice__art"><CardPicture card={card} lazy={false} /></span>
      <span className="qd-choice__text"><span className="qd-choice__kind">{forgetting ? "Forget" : "Learned Combo"}</span><b>{card.name}</b>{card.rulesText && <small>{card.rulesText}</small>}</span>
    </button>)}
  </div>;
}

/** Focus starts on the sheet's first button and Tab stays inside; Escape closes it when it can be closed. */
function useTrappedFocus(sheetRef: React.RefObject<HTMLElement | null>, onEscape?: () => void) {
  useEffect(() => {
    const sheet = sheetRef.current;
    const restore = document.activeElement as HTMLElement | null;
    sheet?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && onEscape) { event.preventDefault(); onEscape(); return; }
      if (event.key !== "Tab" || !sheet) return;
      const buttons = [...sheet.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (!buttons.length) return;
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); if (restore?.isConnected) restore.focus(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
