// A saved card's screen (#forge/card/<uid>), where making a card ends ("Slippery Sweep is in your Market", with Play a
// Quick Duel with it) and where My cards opens a card: the card itself, where it plays, and what to do next (play it,
// try it on the practice mat, edit it, share it, make another), with its sparring report folded away.
import { useRef, type ReactNode } from "react";
import { CardFace } from "../cards/card-face";
import { costOf, faceFor } from "./card-forge";
import { serialLabel, type BinderEntry } from "./forge-binder";
import { FORGE_MARKET } from "./forge-five";
import { ForgeTerm } from "./forge-words";
import { useLandFocus } from "../ui/focus-landing";

type Fighter = { catalogId: string; name: string };
export type ShareActions = { onShare: () => void; onCopyLink: () => void; onPostcard: () => void };

type CardScreenProps = {
  entry: BinderEntry;
  pictures: Record<string, string>;
  /** Its Forge Five slot (1-based), or null when it is only in My cards. */
  slot: number | null;
  /** How many cards fill the Forge Five now. */
  filled: number;
  /** Why it would not reach a match even in the Forge Five (Play switch off, a printing, not ready), or null. */
  sitsOut: string | null;
  /** Just saved: the stamp lands and the headline says where it went. */
  fresh: boolean;
  roster: Fighter[];
  fighterId: string;
  onFighter: (catalogId: string) => void;
  repeatOpponent?: { name: string; enabled: boolean; onChange: (enabled: boolean) => void };
  onPlay: () => void;
  onAddToMarket: () => void;
  onTest: () => void;
  onEdit: () => void;
  onNew: () => void;
  onCards: () => void;
  share: ShareActions;
  sparring: ReactNode;
};

export function ForgeCardScreen({ entry, pictures, slot, filled, sitsOut, fresh, roster, fighterId, onFighter, repeatOpponent, onPlay, onAddToMarket, onTest, onEdit, onNew, onCards, share, sparring }: CardScreenProps) {
  const { design } = entry;
  const cost = costOf(design);
  const title = useRef<HTMLHeadingElement>(null);
  // Save (or a card tapped in My cards) took the focused button away: the headline gets it, so it is read out.
  useLandFocus(title, [entry.uid]);
  const opening = filled <= FORGE_MARKET.openingRow ? "it is always in the opening Market row, so you can buy it on your first turn" : `${FORGE_MARKET.openingRow === 1 ? "one of them is" : `${FORGE_MARKET.openingRow} of them are`} always in the opening Market row`;
  return <article className="forge-card-screen" aria-labelledby="forge-card-title">
    <button type="button" className="text-link forge-back" onClick={onCards}><span aria-hidden="true">‹ </span>My cards</button>
    <div className="forge-card-layout">
      <div className="forge-card-show">
        <div className="forge-card-frame" data-fresh={fresh || undefined}>
          <CardFace card={faceFor(design, pictures)} finish={design.foil ? "foil" : "plain"} size="lg" />
          {slot !== null && <span className="forge-market-stamp" aria-hidden="true">In your Market</span>}
        </div>
        <span className="forge-serial">Filed · {serialLabel(entry.serial)}</span>
      </div>
      <div className="forge-card-copy">
        <h1 id="forge-card-title" ref={title} tabIndex={-1}>{slot !== null ? <>{design.name} is in your Market</> : <>{design.name} is in My cards</>}</h1>
        {slot !== null ? <p className="forge-next-match"><b>Next match:</b> one copy joins the <ForgeTerm word="Market" /> of your next Quick Duel. {filled === 1 ? `With one Forge Five card, ${opening}.` : `With ${filled} Forge Five cards, ${opening}.`} It costs {cost} <ForgeTerm word="Focus" /> to buy. The computer can buy it too.</p>
          : <p className="forge-next-match">It is saved, but it won't be in any match until you add it to your <ForgeTerm word="Market" />.</p>}
        {sitsOut && <p className="forge-heads-up">{sitsOut}</p>}
        <div className="forge-card-actions">
          {slot !== null ? <button type="button" className="button primary" data-tour="forge-play" onClick={onPlay}><span aria-hidden="true">▷ </span>Play a Quick Duel with it</button>
            : <button type="button" className="button primary" onClick={onAddToMarket}><span aria-hidden="true">★ </span>Add to my Market</button>}
          <button type="button" className="button ghost" onClick={onTest}>Practice · no Merit</button>
          <label className="forge-fighter-pick"><span>Practice as</span><select value={fighterId} onChange={(event) => onFighter(event.target.value)}>{roster.map((card) => <option key={card.catalogId} value={card.catalogId}>{card.name}</option>)}</select></label>
          {repeatOpponent && <label className="forge-fighter-pick"><span>Opponent</span><select value={repeatOpponent.enabled ? "repeat" : "random"} onChange={(event) => repeatOpponent.onChange(event.target.value === "repeat")}><option value="random">Random opponent</option><option value="repeat">Same opponent · {repeatOpponent.name}</option></select></label>}
          <p className="forge-note">Practice deals three copies into your deck.</p>
        </div>
        <div className="forge-card-more">
          <button type="button" className="button ghost" onClick={onEdit}>Edit this card</button>
          <button type="button" className="button ghost" onClick={onNew}>Make another card</button>
        </div>
        <details className="forge-share">
          <summary>Share it</summary>
          <p className="forge-hint">Anyone with the link sees this card and can keep it with one tap. The postcard is a picture of the card to post anywhere.</p>
          <div className="forge-share-actions">
            <button type="button" className="button ghost" onClick={share.onShare}>Share this card</button>
            <button type="button" className="button ghost" onClick={share.onCopyLink}>Copy the link</button>
            <button type="button" className="button ghost" onClick={share.onPostcard}>Download card image · PNG</button>
          </div>
        </details>
        {sparring}
      </div>
    </div>
  </article>;
}
