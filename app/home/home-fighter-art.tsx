// Fighter cut-outs on Home (the lead card, the Today's work medallions and the mode tiles), each with a paper silhouette
// that holds its place until the picture arrives on a slow connection (W2-04), and the image each one would show.
import { useState } from "react";
import { facingProps, fighterIllustrationUrl, fighterPortraitUrl } from "../mat/fighter-art";
import { PLACES, placeById } from "../shell/site-navigation";
import { fighterById } from "../today/daily-roster";

/** A cut-out picture; a plain paper silhouette holds its place until the art arrives. */
export function CutoutArt({ image, eager = false }: { image: string | undefined; eager?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  if (!image) return null;
  return <span className="home-fighter-art" data-loaded={loaded || undefined}>
    <img key={image} src={image} alt="" {...facingProps(image)} loading={eager ? "eager" : "lazy"} decoding="async" onLoad={() => setLoaded(true)} />
  </span>;
}

/** A catalog fighter's cut-out image, by catalog ID. */
export const fighterArtUrl = (fighterId: string | null | undefined): string | undefined => {
  const fighter = fighterId ? fighterById.get(fighterId) : undefined;
  return fighter && fighterIllustrationUrl(fighter);
};

/** A catalog fighter's cut-out, by catalog ID. */
export function FighterArt({ fighterId, eager = false }: { fighterId: string; eager?: boolean }) {
  return <CutoutArt image={fighterArtUrl(fighterId)} eager={eager} />;
}

/** A place's Desk portrait (app/shell/site-navigation.ts), as Home's tiles and medallions show it. */
export const deskFace = (placeId: string): string | undefined => { const art = placeById(placeId)?.art; return art ? fighterPortraitUrl(art) : undefined; };

/** Every place's Desk portrait, in the place list's order: the faces a Home picture falls back to (app/home/home-faces.ts). */
export const DESK_FACES: readonly string[] = [...new Set(PLACES.map((place) => place.art && fighterPortraitUrl(place.art)).filter((face): face is string => Boolean(face)))];
