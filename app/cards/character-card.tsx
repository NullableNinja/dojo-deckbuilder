// The character (fighter) card face (docs/card-faces-plan.md, "Character cards"): the shape language for fighters.
// The type is the crest badge in the top-left corner (an octagon holding the fighter's first stat, HP in both
// printings), backed by the ID-card silhouette with its lanyard slot, a tatami spine with the word FIGHTER and, last,
// the --pf-type-character wine. Every number carries its word. Three versions chosen by the face's own width
// (container queries in app/cards/character-card.css): pip under 140 px (name, badge, stats), shelf to 209 px (adds the
// tagline and the ability in one line), read from 210 px (the ability in full). The account's card face applies:
// Every face (Case File, Standard Issue, Two Faces) wears this face; the First Printing's printed card art is retired.
// Presentation only: it reads fighter data and never changes it.
import { useState, type CSSProperties } from "react";
import { artistUrl, fighterIllustrationUrl } from "./card-art";
import { badgeMask, iconMask } from "./card-frame.ts";
import { characterModel, characterSpeech, type CharacterCardData } from "./character-card-model.ts";
import { CardNameText } from "./card-name-text";
import { useCardFace, type CardFaceStyle } from "./card-style";
import "./card-face.css";
import "./character-card.css";

export type { CharacterCardData } from "./character-card-model.ts";

type CharacterCardProps = {
  fighter: CharacterCardData;
  /** Stamps the place adds: a rank or grade, "STORY LOAN". Words, never colour alone. */
  stamps?: readonly string[];
  /** A picture to use instead of the fighter's own portrait. */
  art?: string | null;
  /** An explicit face (a preview); otherwise the account's own. */
  face?: CardFaceStyle;
  /** Image loading: a grid of fighters loads lazily, a result certificate eagerly. */
  lazy?: boolean;
  /** Inside a control that names the fighter itself (a picker button): the card is hidden from screen readers. */
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** The fighter's portrait: the drawn illustration, else a Second Printing fighter's own art. Never the printed card. */
export const characterArt = (fighter: CharacterCardData) =>
  fighterIllustrationUrl(fighter) ?? (fighter.edition === "second-printing" ? artistUrl(fighter) : undefined);

export function CharacterCard({ fighter, stamps = [], art, face: faceProp, lazy = true, decorative = false, className = "", style }: CharacterCardProps) {
  const worn = useCardFace();
  const face = faceProp ?? worn;
  const model = characterModel(fighter);
  const label = characterSpeech(fighter, model, stamps);
  const named = decorative ? { "aria-hidden": true } as const : { "aria-label": label };
  const loading = lazy ? "lazy" : undefined;
  const { frame } = model;
  const portrait = art ?? characterArt(fighter);
  const [unavailablePortrait, setUnavailablePortrait] = useState<string>();
  const shapes = { "--cf-badge": badgeMask(frame.badge), "--cf-icon": iconMask(frame.icon), ...style } as CSSProperties;
  return <article className={`pf-face ${className}`} data-face="character" data-family="fighter" data-worn={face} data-badge={frame.badge} data-silhouette={frame.silhouette} data-spine={frame.spine} data-colour={frame.colour} data-powers={model.powers.length}
    style={shapes} {...named}>
    <div className="cf-card">
      <span className="cf-edge" aria-hidden="true" />
      <div className="cf-paper">
        <span className="cf-spine" aria-hidden="true"><span>{model.typeWord}</span></span>
        <header className="cf-head">
          <span className="cf-series">{model.series}</span>
          <h3 className="cf-name" data-long={fighter.name.length > 18 || undefined}><CardNameText name={fighter.name} /></h3>
          {model.tagline && <p className="cf-tagline">{model.tagline}</p>}
        </header>
        <div className="cf-art">
          {portrait && portrait !== unavailablePortrait ? <img src={portrait} alt="" loading={loading} decoding="async" draggable={false} onError={() => setUnavailablePortrait(portrait)} /> : <i className="cf-art-none" aria-hidden="true" />}
          {stamps.length > 0 && <span className="cf-stamps" aria-hidden="true">{stamps.map((stamp) => <b key={stamp}>{stamp}</b>)}</span>}
        </div>
        {model.stats.length > 0 && <dl className="cf-stats" data-count={model.stats.length}>
          {model.stats.map((stat) => <div key={stat.label} title={stat.label}><dd>{stat.value}</dd><dt>{stat.word}</dt></div>)}
        </dl>}
        {model.summary && <p className="cf-summary">{model.summary}</p>}
        {model.powers.length > 0 && <section className="cf-ability">
          {model.powers.map((power, index) => <p key={index}>
            {(power.belt || power.name) && <b>{[power.belt && `${power.belt} belt`, power.name].filter(Boolean).join(" · ")}</b>}
            {power.text}
          </p>)}
        </section>}
        <footer className="cf-foot"><span className="cf-id">{fighter.catalogId}{fighter.edition === "second-printing" && fighter.id ? ` · ${fighter.id}` : ""}</span></footer>
      </div>
      <span className="cf-slot" aria-hidden="true" />
      {model.badge && <>
        <span className="cf-badge" aria-hidden="true"><span className="cf-badge-shape" /><b className="cf-num">{model.badge.value}</b></span>
        <span className="cf-word" aria-hidden="true">{model.badge.word}</span>
      </>}
    </div>
  </article>;
}
