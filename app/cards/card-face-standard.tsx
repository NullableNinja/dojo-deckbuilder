// The Standard Issue face: the shape language (docs/card-faces-plan.md, section 2). The card's type is the silhouette
// of the badge in its top-left corner, the corner a right-over-left fan never covers, backed by the card's own
// silhouette, a patterned spine with the type word and, last, the type colour. One markup in three versions chosen
// by the face's own width (container queries in app/cards/card-face-standard.css): pip under 140 px (choosing in a hand),
// shelf to 209 px (adds the one-line effect), read from 210 px (the whole card). Presentation only.
import type { CSSProperties } from "react";
import { priceTag, QUALITY_LABEL, qualityHint } from "../mat/durability";
import { useWearTable } from "../mat/durability-parts";
import { badgeMask, iconMask } from "./card-frame.ts";
import { Art, ArtMarks, RulesText } from "./card-face-parts";
import { CardNameHeading } from "./card-name-heading";
import type { FaceCard, FaceModel } from "./card-face-model.ts";
import { whyChip, type PlayState } from "../mat/why-chip.ts";
import type { CardLook, CardPrint } from "./card-style";
import "./card-face-standard.css";

type StandardProps = {
  card: FaceCard; model: FaceModel; finish: "plain" | "foil"; print: CardPrint; look: CardLook | null; label: string;
  state?: PlayState; price: boolean; tile?: boolean; className: string; style?: CSSProperties;
};

/** Rail cells the read version prints: the zone is under the badge, and the buy price is on the price tag. */
const RAIL_SKIP = new Set(["BUY", "Zone"]);

/** The badge: the family's silhouette holding the key number, or the family icon when it carries none. */
function Badge({ model }: { model: FaceModel }) {
  return <span className="sf-badge" aria-hidden="true">
    <span className="sf-badge-shape" />
    {model.key ? <b className="sf-num">{model.key.value}</b> : <i className="sf-icon" />}
  </span>;
}

/** The word that says what the badge number is, and the zone, in the strip under the badge. */
function BadgeWord({ model }: { model: FaceModel }) {
  if (!model.key && !model.zone) return null;
  return <span className="sf-word" aria-hidden="true">
    {model.key && <span className="sf-word-key">{model.key.word}</span>}
    {model.zone && <span className="sf-word-zone">{model.zone}</span>}
  </span>;
}

function PriceTag({ card }: { card: FaceCard }) {
  const price = priceTag(card, useWearTable());
  if (!price) return null;
  return <>
    <span className="sf-price" data-worn={price.worn || undefined} title={price.other ? `Cost: ${price.label}` : "Cost"}>
      <b>{price.coin}</b><small>Cost</small>
      {price.worn && <svg className="sf-crack" viewBox="0 0 12 12" aria-hidden="true"><path d="M7 .5 5 4l2.5 1.8L4.5 9l1.6 1L5 12" /></svg>}
    </span>
    {price.other && <span className="sf-price-other" data-kind={price.other.label.toLowerCase()} aria-hidden="true"><i>{price.other.label}</i>{price.other.value}</span>}
  </>;
}

function Rail({ card }: { card: FaceCard }) {
  const table = useWearTable();
  const rail = (card.rail ?? []).filter((entry) => !RAIL_SKIP.has(entry.label)).slice(0, 3);
  if (!rail.length) return null;
  return <dl className="sf-rail" data-count={rail.length}>
    {rail.map((entry, index) => {
      const quality = entry.label === QUALITY_LABEL;
      return <div key={`${index}-${entry.label}`} data-role={entry.role ?? ""} data-muted={(quality && table !== "on") || undefined} title={quality ? `Quality ${entry.value}: ${qualityHint(String(entry.value), table)}` : undefined}>
        <dd>{entry.value}{quality && <span className="sr-only">, {qualityHint(String(entry.value), table)}</span>}</dd><dt>{entry.label}</dt>
      </div>;
    })}
  </dl>;
}

export function StandardFace({ card, model, finish, print, look, label, state, price, tile = false, className, style }: StandardProps) {
  const { frame } = model;
  const off = state && !state.playable ? state.why : null;
  const shapes = { "--sf-badge": badgeMask(frame.badge), "--sf-icon": iconMask(frame.icon), ...style } as CSSProperties;
  return <article className={`pf-face ${className}`} data-face="standard" data-family={frame.family} data-badge={frame.badge} data-silhouette={frame.silhouette}
    data-spine={frame.spine} data-colour={frame.colour} data-print={print} data-finish={finish} data-off={off ? "" : undefined} data-price={price || undefined} data-tile={tile || undefined}
    style={shapes} aria-label={label}>
    <div className="sf-card">
      <span className="sf-edge" aria-hidden="true" />
      <div className="sf-paper">
        <span className="sf-spine" aria-hidden="true"><span>{model.typeWord}</span></span>
        <header className="sf-head">
          <span className="sf-series">{model.series}{finish === "foil" && " · Foil"}</span>
          <CardNameHeading name={card.name} className="sf-name" long={card.name.length > 24} />
        </header>
        <div className="sf-art"><Art card={card} /><ArtMarks card={card} look={look} foil={finish === "foil"} /></div>
        <Rail card={card} />
        <p className="sf-summary">{model.summary ?? <><b>{model.trigger ?? card.designType}</b> · Read</>}</p>
        <section className="sf-rules">
          {(model.trigger || model.limit) && <h4>{model.trigger && <span>{model.trigger}</span>}{model.limit && <small>{model.limit}</small>}</h4>}
          <p><RulesText text={card.rulesText ?? ""} /></p>
        </section>
        {card.flavorText && <p className="sf-flavor">{card.flavorText}</p>}
        <footer className="sf-foot">
          {model.focus !== null && <span className="sf-focus" title="Focus this card makes"><b>+{model.focus}</b><small>Focus</small></span>}
          <span className="sf-id">{card.catalogId}{card.id ? ` · ${card.id}` : ""}</span>
        </footer>
      </div>
      {frame.silhouette === "scroll" && <><span className="sf-rod is-top" aria-hidden="true" /><span className="sf-rod is-bottom" aria-hidden="true" /></>}
      {frame.silhouette === "belt" && <span className="sf-belt" aria-hidden="true" />}
      <Badge model={model} />
      <BadgeWord model={model} />
      {off && <span className="sf-why" aria-hidden="true">{whyChip(off)}</span>}
      {price && <PriceTag card={card} />}
    </div>
  </article>;
}
