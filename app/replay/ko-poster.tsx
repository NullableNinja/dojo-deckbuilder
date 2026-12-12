// The K.O. poster on screen (decision 305; docs/design/ko-comic-v2/audit.md, "Fight Card"): the winner standing
// over the loser on the fight's own Location, the finishing card on tape, the final HP of both, a headline the match
// earned, the winner's line, three stat callouts and the winner's Character card taped in the corner. It prints the
// PosterModel (app/replay/ko-poster-model.ts), the same data the shared picture is drawn from. Presentation only.
import { forwardRef, type CSSProperties } from "react";
import { facingProps, type ArtCard } from "../cards/card-art";
import { resolveSprite, type PoseId } from "../mat/fighter-sprites";
import { CharacterCard } from "../cards/character-card";
import type { CharacterCardData } from "../cards/character-card-model.ts";
import type { PosterModel } from "./ko-poster-model.ts";

/**
 * A fighter cut out of paper in one pose. A fighter with no drawn fall (only a portrait, or a standing stand-in) is
 * folded flat on the floor like a knocked-over standee, with a DOWN stamp, instead of being spun on its side.
 */
function standeeArt(card: ArtCard, pose: PoseId) {
  const sprite = resolveSprite(card, pose);
  const down = pose === "defeat" || pose === "ko-flat";
  const folded = down && (sprite.source === "portrait" || !["defeat", "ko-flat", "knockdown", "winded"].includes(sprite.pose ?? ""));
  return { sprite, folded };
}

/** The picture for the shared image: the sprite, whether it is drawn mirrored (facing left on the poster), and folded. */
export function posterSprite(card: ArtCard, pose: PoseId, facing: "left" | "right") {
  const { sprite, folded } = standeeArt(card, pose);
  if (!sprite.url) return null;
  const drawnLeft = Boolean(facingProps(sprite.url)["data-faces"]);
  return { url: sprite.url, mirror: (facing === "left") !== drawnLeft, folded };
}

export function KoStandee({ card, pose, facing, className = "" }: { card: ArtCard; pose: PoseId; facing: "left" | "right"; className?: string }) {
  const { sprite, folded } = standeeArt(card, pose);
  return <span className={`ko-standee ko-standee--${facing}${folded ? " is-folded" : ""} ${className}`} data-pose={sprite.pose ?? pose} aria-hidden="true">
    {sprite.url && <img src={sprite.url} alt="" draggable={false} {...facingProps(sprite.url)} />}
    {folded && <b className="ko-down">Down</b>}
  </span>;
}

type KoPosterProps = {
  model: PosterModel;
  fighters: readonly [ArtCard, ArtCard];
  backdrop: string | null;
  still: boolean;
};

export const KoPoster = forwardRef<HTMLElement, KoPosterProps>(function KoPoster({ model, fighters, backdrop, still }, ref) {
  const { winner, loser, winnerSide } = model;
  const loserSide = winnerSide === "left" ? "right" : "left";
  // The left-hand fighter faces right, the right-hand one faces left, as on the mat.
  const faces = (side: "left" | "right") => (side === "left" ? "right" : "left");
  const youWon = model.you === winner;
  const stage = backdrop ? ({ "--ko-backdrop": `url("${backdrop}")` } as CSSProperties) : undefined;
  return <article ref={ref} className={`ko-poster ko-poster--${winnerSide}${still ? " is-still" : ""}`} aria-labelledby="ko-headline">
    <header className="ko-band">
      <span>{model.band.mode}</span>
      <span className="ko-band-place">{model.band.place}</span>
      <span>{model.band.round}</span>
    </header>
    <div className={`ko-stage${backdrop ? " has-backdrop" : ""}`} style={stage} aria-hidden="true">
      <span className="ko-burst" />
      <KoStandee card={fighters[loser]} pose="defeat" facing={faces(loserSide)} className="ko-loser" />
      <KoStandee card={fighters[winner]} pose="victory" facing={faces(winnerSide)} className="ko-winner" />
      {model.move && <span className="ko-move"><small>Finished with</small><b>{model.move.name}</b><i>−{model.move.damage}</i></span>}
      {model.you !== null && <span className={`ko-you ko-you--${youWon ? "winner" : "loser"}`}>You</span>}
    </div>
    <div className="ko-hp" role="list" aria-label="HP at the end">
      {model.hp.map((side, seat) => <div key={seat} role="listitem" className={`ko-hp-side ko-hp-side--${seat === 0 ? "left" : "right"}`}>
        <span className="ko-hp-name">{side.name}{side.you && <small> · You</small>}</span>
        <span className="ko-hp-num"><b>{side.hp}</b> of {side.maxHp} HP</span>
        <span className="ko-hp-track" aria-hidden="true"><i style={{ "--hp": side.hp / Math.max(1, side.maxHp) } as CSSProperties} /></span>
      </div>)}
    </div>
    <div className="ko-copy">
      <p className={`ko-verdict${youWon ? " is-win" : ""}`}>{model.verdict.text}</p>
      <h2 id="ko-headline" className="ko-headline">{model.headline}</h2>
      <p className="ko-deck">{model.deck}</p>
      {model.quote && <blockquote className="ko-quote"><p>{model.quote.text}</p><footer>{model.quote.by}</footer></blockquote>}
    </div>
    <div className="ko-card" aria-hidden="true"><span className="ko-tape" /><CharacterCard fighter={fighters[winner] as unknown as CharacterCardData} stamps={["Winner"]} decorative lazy={false} /></div>
    <dl className="ko-stats">
      {model.stats.map((stat) => <div key={stat.word}><dt>{stat.word}</dt><dd><b>{stat.big}</b><span>{stat.note}</span></dd></div>)}
    </dl>
    <footer className="ko-foot"><span>{model.footer[0]}</span><span>{model.footer[1]}</span></footer>
  </article>;
});
