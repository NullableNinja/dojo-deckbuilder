// Card of the Day, claimable: if today's card is one you do not own yet, you can unwrap it into your
// collection (no ticket, no wait), with the pack-opening ceremony. Owned cards, locked fighters and Open
// Dojo get a plain status line instead. Presentation over the career store; the engine decides what is claimable.
import { useRef, useState, type ReactNode } from "react";
import { economy, careerStore } from "../career/career";
import { useCareer } from "../career/use-career";
import { PackCeremony } from "../collection/pack-ceremony";
import { navigate, type SiteRoute } from "../shell/routing";
import type { CardEntry } from "../shell/search";
import type { UnlockSource } from "../collection/collection";
import { packReveal, type PackReveal } from "../collection/pack-reveal";
import { modeIsOpen } from "../play/mode-gate";

const DAILY_SOURCE = (card: CardEntry): UnlockSource => ({ id: "card-of-the-day", kind: "booster", name: "Card of the Day", tagline: "Today's special issue, filed straight into your collection.", catalogIds: [card.catalogId] });

/** `faceFor` draws a digital card in the ceremony; `openRoute` is where "Open it" goes (a First Printing card by default). */
export function DailyClaim({ card, imageUrlFor, faceFor, openRoute }: { card: CardEntry; imageUrlFor: (card: CardEntry) => string; faceFor?: (card: CardEntry) => ReactNode | null; openRoute?: SiteRoute }) {
  const career = useCareer();
  const [ceremony, setCeremony] = useState<PackReveal | null>(null);
  const [claimedNow, setClaimedNow] = useState(false);
  // The claim button is swapped for the "Filed." line as the pack opening starts, so closing hands focus to that line.
  const claimRef = useRef<HTMLDivElement>(null);
  const state = career.state;
  if (career.status !== "career" || !state) return null;
  const owned = economy.ownedCards(state).has(card.catalogId);
  const collectible = !economy.unlockEverything && economy.isCollectible(card.catalogId);

  const claim = () => {
    const claimedBefore = state.claimedSeries ?? [];
    const result = careerStore.claimCard(card.catalogId);
    const after = careerStore.get().state;
    if (result.error || !after) return;
    const source = economy.unlockSource(card.catalogId);
    setClaimedNow(true);
    setCeremony(packReveal(after, source.kind === "booster" ? source.series : null, [card.catalogId], [], claimedBefore));
  };

  let status: React.ReactNode;
  if (state.openDojo) status = <>Open Dojo is on, so every card is on loan. Switch to My Collection to keep this one.</>;
  else if (!collectible) {
    const source = economy.unlockSource(card.catalogId);
    status = source.kind === "level" ? <>A fighter or Boss card: it opens at Clearance Level {source.level}.</> : <>{owned ? "Already in your collection." : "This one is standard issue: every table already plays with it."}</>;
  }
  else if (owned && !claimedNow) status = <>Already in your collection.</>;

  return <div className="cotd-claim" ref={claimRef}>
    {collectible && !state.openDojo && (!owned || claimedNow)
      ? (claimedNow
        ? <p className="cotd-claim-status is-claimed" role="status" tabIndex={-1}><b>Filed.</b> Today's card is in your collection.{modeIsOpen("card-library") && <> <button type="button" className="cotd-claim-link" onClick={() => navigate(openRoute ?? { page: "cards", cardId: card.catalogId })}>Open it in the Card Library →</button></>}</p>
        : <button type="button" className="button primary cotd-claim-button" onClick={claim}><span aria-hidden="true">✦</span> Unwrap today's card</button>)
      : status && <p className="cotd-claim-status" role="status">{status}</p>}
    {ceremony && <PackCeremony source={DAILY_SOURCE(card)} cards={[card]} packNumber={1} remaining={0} mode="career" daily plan={ceremony.plan} completion={ceremony.completion} imageUrlFor={imageUrlFor} faceFor={faceFor} onKeepGoing={() => undefined} onDone={() => setCeremony(null)} returnFocus={() => claimRef.current?.querySelector<HTMLElement>(".cotd-claim-link, .cotd-claim-status") ?? null} />}
  </div>;
}
