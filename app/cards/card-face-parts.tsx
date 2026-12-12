// Parts every digital card face shares (app/cards/card-face.tsx dispatches to the Standard, Case File and Two Faces
// faces): the card's art, its rules text with status chips and the marks a card earns (stamp, foil sheen,
// "Forged · Unofficial"). Presentation only.
import type { ReactNode } from "react";
import { ForgeScene } from "../forge/forge-scene-view";
import type { FaceCard } from "./card-face-model.ts";
import type { CardLook } from "./card-style";

const artModules = import.meta.glob<string>("../assets/editions/second-printing/*.webp", { eager: true, query: "?url", import: "default" });
const ART = new Map(Object.entries(artModules).map(([path, url]) => [path.split("/").at(-1)!.replace(".webp", "").toUpperCase(), url]));
const castModules = import.meta.glob<string>("../assets/editions/cast/*.webp", { eager: true, query: "?url", import: "default" });
const CAST = new Map(Object.entries(castModules).map(([path, url]) => [path.split("/").at(-1)!.replace(".webp", ""), url]));
const CAST_FILE: Record<string, string> = { "ILL-ALICE": "alice", "ILL-BOB": "bob", "ILL-DUMMY": "dummy", "ILL-FORM": "form" };

export const hasFinishedArt = (card: Pick<FaceCard, "catalogId">) => ART.has(card.catalogId);

const STATUSES = ["Ink Blot", "Scorch", "Laminate", "Stapled", "Denied", "Paper Cut", "Wet Floor", "Barrier", "Rush Order", "Crumpled"];
const STATUS_PATTERN = new RegExp(`\\b(${STATUSES.map((name) => name.replace(" ", "\\s")).join("|")})\\b`, "g");

/** Rules text with each status name as a chip. */
export function RulesText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(STATUS_PATTERN)) {
    if (match.index! > last) parts.push(text.slice(last, match.index));
    parts.push(<span key={match.index} className="pf-face-status" data-status={match[1].toLowerCase().replace(/\s/g, "-")}>{match[1]}</span>);
    last = match.index! + match[1].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

/** The card's illustration: finished art, a forged card's picture or scene, or the cast with an "Art in progress" stamp. */
export function Art({ card }: { card: FaceCard }) {
  const url = card.artUrl ?? ART.get(card.catalogId);
  if (url) return <img src={url} alt="" loading="lazy" decoding="async" />;
  if (card.art?.scene?.layers.length || card.art?.scene?.backdrop) return <ForgeScene scene={card.art.scene} />;
  const cast = (card.art?.castIds ?? []).map((id) => CAST.get(CAST_FILE[id])).filter(Boolean).slice(0, 2) as string[];
  return <div className="pf-face-cast" data-count={cast.length} data-chosen={card.series ? "" : undefined}>
    {cast.map((src, index) => <img key={index} src={src} alt="" loading="lazy" decoding="async" />)}
    {!card.series && <span className="pf-face-wip">Art in progress</span>}
  </div>;
}

/** The marks a card carries on its art: its card stamp, the foil sheen, the Card Forge's "unofficial" tag and a Gold Star refinement. */
export function ArtMarks({ card, look, foil }: { card: FaceCard; look: CardLook | null; foil: boolean }) {
  return <>
    {look?.stamp && <span className={`pf-face-stamp is-${look.stamp.id}`} title={`${look.stamp.name} stamp`}>{look.stamp.name}</span>}
    {foil && <span className="foil-sheen pf-face-art-sheen" aria-hidden="true" />}
    {card.series === "Card Forge" && <span className="pf-face-forged" title="Made in the Card Forge: unofficial, for fun">Forged · Unofficial</span>}
    {card.refined && <span className="pf-face-refined" title={`Improved with a Gold Star: +${card.refined.amount} ${card.refined.stat}`}><span aria-hidden="true">★</span> +{card.refined.amount}</span>}
  </>;
}
