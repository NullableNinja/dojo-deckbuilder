// The Two Faces face: the card study's recommended hybrid ("two faces, one spine", docs/card-faces-plan.md section
// 4), an unlockable card face. A type-coloured spine down the left edge carries the badge, the labelled number, the
// zone and the type word; a compact face (under 210 px) is built for choosing, the full face for reading. Both
// read the same model as the Standard face (app/cards/card-face-model.ts). Presentation only.
import type { CSSProperties } from "react";
import { priceTag } from "../mat/durability";
import { useWearTable } from "../mat/durability-parts";
import { badgeMask, iconMask } from "./card-frame.ts";
import { Art, ArtMarks, RulesText } from "./card-face-parts";
import { CardNameHeading } from "./card-name-heading";
import type { FaceCard, FaceModel } from "./card-face-model.ts";
import { whyChip, type PlayState } from "../mat/why-chip.ts";
import type { CardLook, CardPrint } from "./card-style";
import "./card-face-two-faces.css";

type TwoFacesProps = {
  card: FaceCard; model: FaceModel; finish: "plain" | "foil"; print: CardPrint; look: CardLook | null; label: string;
  state?: PlayState; price: boolean; className: string; style?: CSSProperties;
};

/** Facts the full face lists beside Focus: the rail cells the spine does not already carry. */
const SPINE_CELLS = new Set(["BUY", "Zone"]);

function Spine({ model }: { model: FaceModel }) {
  return <div className="tf-spine" aria-hidden="true">
    <span className="tf-badge"><span className="tf-badge-shape" />{model.key ? <b>{model.key.value}</b> : <i className="tf-icon" />}</span>
    {model.key && <span className="tf-label">{model.key.word}</span>}
    {model.zone && <span className="tf-zone">{model.zone}</span>}
    <span className="tf-word">{model.typeWord}</span>
  </div>;
}

function CostTag({ card }: { card: FaceCard }) {
  const price = priceTag(card, useWearTable());
  return price ? <span className="tf-cost" data-worn={price.worn || undefined} title={price.other ? `Cost: ${price.label}` : "Cost"}><small>Cost</small>{price.coin}</span> : null;
}

export function TwoFacesFace({ card, model, finish, print, look, label, state, price, className, style }: TwoFacesProps) {
  const { frame } = model;
  const off = state && !state.playable ? state.why : null;
  const facts = (card.rail ?? []).filter((cell) => !SPINE_CELLS.has(cell.label) && cell.role !== "power");
  const shapes = { "--tf-badge": badgeMask(frame.badge), "--tf-icon": iconMask(frame.icon), ...style } as CSSProperties;
  return <article className={`pf-face ${className}`} data-face="two-faces" data-family={frame.family} data-badge={frame.badge} data-spine={frame.spine}
    data-colour={frame.colour} data-print={print} data-finish={finish} data-off={off ? "" : undefined} data-price={price || undefined} style={shapes} aria-label={label}>
    <div className="tf-card">
      <Spine model={model} />
      <div className="tf-main">
        <header className="tf-head"><p className="tf-kind">{model.series}{finish === "foil" && " · Foil"}</p><CardNameHeading name={card.name} className="tf-name" long={false} /></header>
        <div className="tf-art"><Art card={card} /><ArtMarks card={card} look={look} foil={finish === "foil"} />{off && <span className="tf-why" aria-hidden="true">{whyChip(off)}</span>}</div>
        {model.focus !== null && <span className="tf-focus"><b>+{model.focus}</b>Focus</span>}
        <p className="tf-sum">{model.summary ?? <><b>{model.trigger ?? card.designType}</b> · Read</>}</p>
        <ul className="tf-facts">
          {model.focus !== null && <li className="is-focus">Focus <b>+{model.focus}</b></li>}
          {facts.map((cell, index) => <li key={`${index}-${cell.label}`}>{cell.label} <b>{cell.value}</b></li>)}
        </ul>
        <section className="tf-rules">
          {(model.trigger || model.limit) && <h4><span>{model.trigger}</span>{model.limit && <small>{model.limit}</small>}</h4>}
          <p><RulesText text={card.rulesText ?? ""} /></p>
        </section>
        {card.flavorText && <p className="tf-flavor">{card.flavorText}</p>}
        <footer className="tf-foot"><span>{card.catalogId}{card.id ? ` · ${card.id}` : ""}</span><span className="tf-stamp">{model.typeWord}</span></footer>
      </div>
      {price && <CostTag card={card} />}
    </div>
  </article>;
}
