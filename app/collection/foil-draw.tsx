// Foils (owner, Dec 11): one pool, one currency. A Foil Sheet draws one foil from every collectible card the
// player does not hold in foil yet: seeded, never a repeat, more likely a card they own or have played
// (content/packs.json boosterRules.foil.draw; engine/economy/collection.mjs drawFoil). Sheets come from Clearance Level
// milestones, level-ups, finished series, events and the Supply Cabinet (content/shop.json); Booster Tickets never buy foils. A card's Gold Seal still files its foil, and a
// booster card can still arrive foil now and then.
//
// Two pieces: the Collection's one "Draw a foil" desk (FoilDrawDesk, with its short reveal) and the line on a card's
// dossier (FoilStatus). Presentation only: the economy decides.
import { useEffect, useRef, useState } from "react";
import { careerStore, currencyName, economy, walletOf } from "../career/career";
import { CardFace } from "../cards/card-face";
import { cardName, cardId, imageFor, useCollectionFaces } from "./collection-shelf";
import { useModalDialog } from "../ui/modal-dialog";
import { playFoley } from "../ui/paper-foley";
import { usePaperToast } from "../ui/paper-toast-context";
import { navigate } from "../shell/routing";
import { useCareer } from "../career/use-career";
import "./foil.css";
import "./foil-draw.css";

const SHEET = economy.foilCurrency ?? "foil-sheet";
const sheetsLabel = (count: number) => `${count} ${currencyName(SHEET, count)}`;

const DRAW_REFUSALS: Record<string, string> = {
  "no-sheet": `You have no ${currencyName(SHEET, 2)} right now. Each Clearance Level pays some on the way.`,
  "all-foil": "Every card is already yours in foil.",
  "no-career": "This browser is not keeping your Dojo Record.",
  "no-foils": "Foils are not part of this build.",
};

/** The Collection's foil desk: how many sheets you hold, how many foils are left to find, and one button. */
export function FoilDrawDesk() {
  const career = useCareer();
  const toast = usePaperToast();
  const [drawn, setDrawn] = useState<{ key: string; serial: number } | null>(null);
  // The reveal is unmounted, not closed, so it cannot hand focus back itself: closing returns it to the desk's action
  // (Draw a foil, or Earn sheets once they run out) instead of dropping it on the page (mobile audit collection-8).
  const actions = useRef<HTMLDivElement>(null);
  const closeReveal = () => {
    setDrawn(null);
    window.requestAnimationFrame(() => actions.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true }));
  };
  const state = career.state;
  if (!state || !economy.foilRules?.draw) return null;
  const { sheets } = walletOf(state);
  const tally = economy.foilTally(state);
  const left = economy.foilPool(state).length;
  const blocker = career.status === "career" && !state.openDojo ? economy.foilDrawBlocker(state) : "no-career";
  const draw = () => {
    const result = careerStore.drawFoil();
    if (result.error || !result.foils[0]) {
      toast({ kind: "note", eyebrow: "Foils", title: "No foil drawn", message: DRAW_REFUSALS[result.error ?? ""] ?? "Try again in a moment.", duration: 3600 });
      return;
    }
    setDrawn({ key: result.foils[0], serial: careerStore.get().state?.packSerial ?? 0 });
  };
  return <section className="foil-desk" aria-labelledby="foil-desk-title">
    <div className="foil-desk-sheet" aria-hidden="true"><span className="foil-sheen" /><b>{sheets}</b></div>
    <div className="foil-desk-copy">
      <span className="eyebrow">Foils · {tally.held.toLocaleString()} held · {left.toLocaleString()} still to find</span>
      <h2 id="foil-desk-title">{sheetsLabel(sheets)}</h2>
      <p>One sheet draws one foil from every card you do not hold in foil yet. Cards you own or have played come up more often. Sheets come from your Clearance Level (a quarter of the way to each level and every level-up), finished series, events and the Supply Cabinet.</p>
    </div>
    <div ref={actions} className="foil-desk-actions">
      {blocker === "no-sheet"
        ? <button type="button" className="button ghost" onClick={() => navigate({ page: "playtest" })}>Earn sheets: play a match <span aria-hidden="true">→</span></button>
        : <button type="button" className="button primary" disabled={Boolean(blocker)} onClick={draw}>Draw a foil <span aria-hidden="true">→</span></button>}
    </div>
    {drawn && <FoilReveal key={drawn.serial} cardKey={drawn.key} sheetsLeft={walletOf(careerStore.get().state).sheets} onAgain={draw} onClose={closeReveal} />}
  </section>;
}

/** The reveal: the drawn card flips from its back and shines (a fade under reduced motion), then names itself. */
function FoilReveal({ cardKey, sheetsLeft, onAgain, onClose }: { cardKey: string; sheetsLeft: number; onAgain: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const faces = useCollectionFaces();
  const face = faces?.get(cardId(cardKey));
  const [turned, setTurned] = useState(false);
  useModalDialog(ref, true);
  useEffect(() => {
    playFoley("register", 0.6);
    const timer = window.setTimeout(() => { setTurned(true); playFoley("fanfare", 0.5); }, 650);
    return () => window.clearTimeout(timer);
  }, []);
  const name = cardName(cardKey);
  return <dialog ref={ref} className="foil-reveal" aria-labelledby="foil-reveal-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="foil-reveal-paper">
      <span className="eyebrow">Foil collected</span>
      <div className={`foil-reveal-card${turned ? " is-turned" : ""}`} aria-hidden="true">
        <span className="foil-reveal-back pack-card-back"><b>Dojo</b></span>
        <span className="foil-reveal-front">{face ? <CardFace card={face} finish="foil" stampKey={cardKey} /> : <><img src={imageFor(cardKey)} alt="" decoding="async" /><span className="foil-sheen" /></>}</span>
      </div>
      <h2 id="foil-reveal-title">{name}</h2>
      <p role="status">Now in foil everywhere you see it.</p>
      <div className="foil-reveal-actions">
        {sheetsLeft > 0 && <button type="button" className="button primary" onClick={onAgain}>Draw another · {sheetsLabel(sheetsLeft)} left</button>}
        <button type="button" className={`button ${sheetsLeft > 0 ? "ghost" : "primary"}`} autoFocus={sheetsLeft === 0} onClick={onClose}>Done</button>
      </div>
    </div>
  </dialog>;
}

/** A card dossier's foil line: held, or how foils are earned now. `cardKey` is the collection key ("SP:" for the Second Printing). */
export function FoilStatus({ cardKey }: { cardKey: string }) {
  const career = useCareer();
  const state = career.state;
  if (!state || !economy.foilRules?.draw || !economy.isCollectible(cardKey)) return null;
  if (economy.ownedFoils(state).has(cardKey)) return <div className="foil-status is-held"><b className="foil-badge" aria-hidden="true">Foil</b><p>The foil is on file.</p></div>;
  const gold = economy.stampLadder.at(-1);
  return <div className="foil-status">
    <p>Not in foil yet. A {currencyName(SHEET)} draws a foil from every card you do not hold in foil, more often one you own or have played{gold ? `; ${gold.name} (${gold.plays} plays and ${gold.wins} wins with this card) files this one for free` : ""}.</p>
    <button type="button" className="button ghost" onClick={() => navigate({ page: "collection" })}>Foils in the Collection <span aria-hidden="true">→</span></button>
  </div>;
}
