// The Card Forge's price, explained: the price slip (the cost part by part, as a receipt, each part in plain words)
// and the printed cards at the same price, each a link into the Card Library. Every number comes from the engine's one
// cost formula (app/forge/forge-pricing.ts), so the slip always adds up to the card's cost. Shown on the Power step and
// behind "Why this price?".
import { useMemo } from "react";
import { costOf, FORGE_MENU, type ForgeDesign } from "./card-forge";
import { costPartsOf, formatFocus, pricedLike } from "./forge-pricing";
import { ForgeTerm } from "./forge-words";
import { serializeRoute } from "../shell/routing";

/** A cost part as the slip says it: the type's own part reads "Every Attack adds". */
const partLabel = (design: ForgeDesign, label: string) => (label === design.kind ? `Every ${design.kind} adds` : label);

export function PriceSlip({ design }: { design: ForgeDesign }) {
  const parts = costPartsOf(design);
  const cost = costOf(design);
  const alike = useMemo(() => pricedLike(design).filter((card) => card.fpCost === cost), [design, cost]);
  return <figure className="forge-slip" aria-label={`Price to buy: ${cost} Focus, part by part`}>
    <figcaption className="forge-slip-head"><span>Price to buy: {cost} Focus</span><span className="forge-fair">Fair price</span></figcaption>
    <ol className="forge-slip-lines">{parts.map((part, index) => <li key={part.label}>
      <span>{partLabel(design, part.label)}</span><b>{formatFocus(part.value, index > 0)}</b>
    </li>)}</ol>
    <p className="forge-slip-total"><span>Total</span><b>{cost}</b></p>
    <p className="forge-slip-note">You pay this in <ForgeTerm word="Focus" /> to buy it from the <ForgeTerm word="Market" /> in a match. Halves add up, and the total rounds up{cost >= FORGE_MENU.maxCost ? `; no card costs more than ${FORGE_MENU.maxCost}` : ""}.{alike.length ? <> Printed cards at {cost}: {alike.map((card, index) => <span key={card.catalogId}>{index ? ", " : ""}<a href={serializeRoute({ page: "cards", cardId: card.catalogId })}>{card.name}</a></span>)}.</> : null}</p>
  </figure>;
}
