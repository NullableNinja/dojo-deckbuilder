// The small pieces that show the Durability house rule (app/mat/durability.ts): the crack glyph, the mat stamp, and the
// price explainer for the card dossier. Presentation only; colours come from the Paper-Fu tokens in both themes.
import { createContext, useContext } from "react";
import { hasTwoPrices, permanentPrice, typicalUses, wearPrice, wearsOut, type PricedCard, type WearTable } from "./durability";
import "./durability.css";

/** The wear table the cards inside it are shown at: a match provides "off" or "on"; everywhere else is "catalog". */
export const WearTableContext = createContext<WearTable>("catalog");
export const useWearTable = () => useContext(WearTableContext);

/** The crack that marks a Wear price. Decorative: the words around it carry the meaning. */
export function WearGlyph({ className = "" }: { className?: string }) {
  return <svg className={`wear-glyph ${className}`} viewBox="0 0 12 16" aria-hidden="true" focusable="false"><path d="M7.5 1 5 5l3 2-3.5 4 2 1.5L5 15M6.3 9.3 9 10.5" /></svg>;
}

const STAMP_HINT = "House rule: Durability. Weapons and Armor wear out with use, can break, and cost their Wear price.";

/** The ember rubber stamp a match with Durability on wears by its round counter, and in its summary. */
export function DurabilityStamp({ size = "md" }: { size?: "sm" | "md" }) {
  return <span className="durability-stamp" data-size={size} role="note" aria-label={STAMP_HINT} title={STAMP_HINT}><WearGlyph />Durability</span>;
}

type DossierCard = PricedCard & { stats?: Record<string, unknown> | null; rail?: { label: string }[] | null };

/**
 * The dossier's price section for an item that wears: what each printed price buys, and what its Quality means.
 * Cards that never wear (Gear, Attacks, Katas...) have one price and no section.
 */
export function PriceExplainer({ card }: { card: DossierCard }) {
  const permanent = permanentPrice(card);
  if (permanent === null || !wearsOut(card)) return null;
  const wear = wearPrice(card) ?? permanent;
  const quality = String(card.stats?.Quality ?? "");
  const uses = quality ? typicalUses(quality) : null;
  return <section className="price-explainer" aria-labelledby="price-explainer-title">
    <span className="eyebrow">Two prices · Durability house rule</span>
    <h3 id="price-explainer-title">{hasTwoPrices(card) ? <>{permanent} Focus · <WearGlyph />{wear} with Durability</> : <>{permanent} Focus, with or without Durability</>}</h3>
    <dl>
      <div><dt>{permanent} Focus</dt><dd><b>Normal price.</b> The standard game: this item lasts the whole match, so its price counts every use it gets in a typical match.</dd></div>
      <div><dt><WearGlyph />{wear} Focus</dt><dd><b>Wear price.</b> With the Durability house rule on (Play → Rules &amp; difficulty → House rules), the item wears out with each use and can break, so it costs {hasTwoPrices(card) ? "less" : "the same"}. In that match the cost coin shows this price.</dd></div>
      {quality && <div><dt>{quality}</dt><dd><b>Quality.</b> It only matters with Durability on: {/^[AEIOU]/i.test(quality) ? "an" : "a"} {quality} item {uses ? `usually lasts about ${uses} ${uses === 1 ? "use" : "uses"} before it breaks` : "wears with each use"}. Without Durability it never breaks.</dd></div>}
    </dl>
  </section>;
}
