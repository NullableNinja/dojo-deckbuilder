// Fighter cut-outs on Home (the lead card and the Today's work medallions), each with a paper silhouette that holds its
// place until the picture arrives on a slow connection (W2-04).
import { useState } from "react";
import { facingProps, fighterIllustrationUrl } from "../mat/fighter-art";
import { fighterById } from "../today/daily-roster";

/** A cut-out picture; a plain paper silhouette holds its place until the art arrives. */
export function CutoutArt({ image, eager = false }: { image: string | undefined; eager?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  if (!image) return null;
  return <span className="home-fighter-art" data-loaded={loaded || undefined}>
    <img key={image} src={image} alt="" {...facingProps(image)} loading={eager ? "eager" : "lazy"} decoding="async" onLoad={() => setLoaded(true)} />
  </span>;
}

/** A catalog fighter's cut-out, by catalog ID. */
export function FighterArt({ fighterId, eager = false }: { fighterId: string; eager?: boolean }) {
  const fighter = fighterById.get(fighterId);
  return <CutoutArt image={fighter && fighterIllustrationUrl(fighter)} eager={eager} />;
}
