// The Case File face: the original digital card (docs/second-printing-plan.md section 6), kept as an unlockable card
// face (docs/card-faces-plan.md, section 4). Tinted frame, cost coin, title, art, stat rail, trigger and limit labels,
// rules with status chips, flavor and the identity footer, in four prints (app/cards/card-face.css: [data-layout]). Its
// markup and CSS are today's, moved without visual change, small hand text and all: a player who picks it knows.
import type { CSSProperties } from "react";
import { priceTag, QUALITY_LABEL, qualityHint, type PriceTag } from "../mat/durability";
import { useWearTable } from "../mat/durability-parts";
import { Art, ArtMarks, RulesText } from "./card-face-parts";
import { familyOf } from "./card-frame.ts";
import type { FaceCard } from "./card-face-model.ts";
import type { CardLook, CardPrint } from "./card-style";

const RAIL_SKIP = new Set(["BUY"]);
/** The Case File markup still names its prints by the one-tier setting's values. */
const LAYOUT: Record<CardPrint, string> = { plain: "proof", index: "index", comic: "comic", poster: "poster" };

/**
 * The cost coin. Outside a match a Weapon or Armor also prints its Wear price on a paper chip owned by the coin; in a
 * match with Durability on the coin shows the Wear price with a crack notch, and the chip names the normal price.
 */
function CostCoin({ price }: { price: PriceTag }) {
  return <>
    <span className="pf-face-coin" data-worn={price.worn || undefined} title={price.other ? `Cost: ${price.label}` : "Cost"}>
      <small>Cost</small>{price.coin}
      {price.worn && <svg className="pf-face-crack" viewBox="0 0 12 12" aria-hidden="true"><path d="M7 .5 5 4l2.5 1.8L4.5 9l1.6 1L5 12" /></svg>}
    </span>
    {price.other && <span className="pf-face-price-chip" data-kind={price.other.label.toLowerCase()} aria-hidden="true"><i>{price.other.label}</i>{price.other.value}</span>}
  </>;
}

type FaceProps = { card: FaceCard; finish: "plain" | "foil"; print: CardPrint; look: CardLook | null; label: string; size: "sm" | "md" | "lg"; className: string; style?: CSSProperties };

export function CaseFileFace({ card, finish, print, look, label, size, className, style }: FaceProps) {
  const rail = (card.rail ?? []).filter((entry) => !RAIL_SKIP.has(entry.label)).slice(0, 3);
  const table = useWearTable();
  const price = priceTag(card, table);
  return <article className={`pf-face ${className}`} data-face="case-file" data-family={familyOf(card.designType)} data-finish={finish} data-size={size} data-layout={LAYOUT[print]} style={style} aria-label={label}>
    <div className="pf-face-sheet">
      <header className="pf-face-head">
        <span className="pf-face-series">{card.series ?? "Dojo Deckbuilder"} · {card.designType}</span>
        <h3 className="pf-face-name">{card.name}</h3>
        {price && <CostCoin price={price} />}
      </header>
      <span className="pf-face-tab" aria-hidden="true">{card.designType}</span>
      <div className="pf-face-art"><Art card={card} /><ArtMarks card={card} look={look} foil={finish === "foil"} /></div>
      {rail.length > 0 && <dl className="pf-face-rail" data-count={rail.length}>
        {rail.map((entry, index) => { const quality = entry.label === QUALITY_LABEL; return <div key={`${index}-${entry.label}`} data-role={entry.role ?? ""} data-muted={(quality && table !== "on") || undefined} title={quality ? `Quality ${entry.value}: ${qualityHint(String(entry.value), table)}` : undefined}><dt>{entry.label}</dt><dd data-long={String(entry.value).length > 4 || undefined}>{entry.value}{quality && <span className="sr-only">, {qualityHint(String(entry.value), table)}</span>}</dd></div>; })}
      </dl>}
      <section className="pf-face-rules">
        {(card.triggerLabel || card.limitLabel) && <h4>{card.triggerLabel && <span>{card.triggerLabel}</span>}{card.limitLabel && <small>{card.limitLabel}</small>}</h4>}
        <p><RulesText text={card.rulesText ?? ""} /></p>
      </section>
      {card.flavorText && <p className="pf-face-flavor">{card.flavorText}</p>}
      <footer className="pf-face-foot">
        <span>{card.catalogId}{card.id ? ` · ${card.id}` : ""}</span>
        {card.focusValue !== null && card.focusValue !== undefined && <span className="pf-face-focus"><small>Focus</small>+{card.focusValue}</span>}
      </footer>
    </div>
  </article>;
}

