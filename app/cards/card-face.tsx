// The digital card face for Second Printing and forged cards (docs/card-faces-plan.md). A thin dispatcher: it reads
// how this player draws the card (the face they wear and the card's print, app/cards/card-style.ts), builds the one model
// every face reads (app/cards/card-face-model.ts) and hands both to the Standard Issue face (the shape language), the Case
// File face or the Two Faces face. HTML and CSS only, so it is crisp at any size, translatable and readable by screen
// readers. `finish="foil"` adds the collectible foil. Presentation only.
import type { CSSProperties } from "react";
import { useCardFace, useCardLook, useDefaultPrint, type CardFaceStyle, type CardPrint } from "./card-style";
import { faceModel, faceSpeech, refinedFace, type FaceCard } from "./card-face-model.ts";
import { useCardProgram } from "./card-programs";
import type { PlayState } from "../mat/why-chip.ts";
import { CaseFileFace } from "./card-face-case-file";
import { StandardFace } from "./card-face-standard";
import { TwoFacesFace } from "./card-face-two-faces";
import { CharacterCard } from "./character-card";
import { familyOf } from "./card-frame.ts";
import "../collection/foil.css";
import "./card-face.css";

export type { FaceCard } from "./card-face-model.ts";
export { familyOf } from "./card-frame.ts";
export { hasFinishedArt, RulesText } from "./card-face-parts";

type CardFaceProps = {
  card: FaceCard;
  finish?: "plain" | "foil";
  /** The Case File face's size hint; the Standard and Two Faces faces pick their version from their own width. */
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: CSSProperties;
  /** An explicit face or print (the style previews in Settings); otherwise the player's own. */
  face?: CardFaceStyle;
  print?: CardPrint;
  /** A card stamp key (engine/economy/card-stamps.mjs): prints the card as this player has earned it (stamp, print, foil). */
  stampKey?: string;
  /** Show the buy price: only where buying is the question (the Market, the Card Library, the inspector). */
  price?: boolean;
  /** In a match: whether it can be played now, and why not. Read out, and shown as a why-chip. */
  state?: PlayState;
  /** The card is the item itself (a Library or binder tile, the card of the day), not a card in a hand: its words keep
   *  the 12 px floor (app/cards/card-face-standard.css). */
  tile?: boolean;
};

/** A fighter wears the character face (app/cards/character-card.tsx) in the face this account picked; every other card, the faces below. */
export function CardFace(props: CardFaceProps) {
  const { card, face, className, style } = props;
  return familyOf(card.designType) === "fighter"
    ? <CharacterCard fighter={card as never} face={face} className={className} style={style} />
    : <PlayingCardFace {...props} />;
}

function PlayingCardFace({ card: printed, finish: finishProp, size = "md", className = "", style, face: faceProp, print: printProp, stampKey, price = false, state, tile = false }: CardFaceProps) {
  const worn = useCardFace();
  const defaultPrint = useDefaultPrint();
  const look = useCardLook(stampKey);
  // A refined copy shows its raised number on the badge and rail, and a Gold Star mark on its art.
  const card = refinedFace(printed);
  const program = useCardProgram(card.program ? undefined : card.catalogId);
  const face = faceProp ?? worn;
  const print = printProp ?? look?.print ?? defaultPrint;
  const finish = finishProp ?? (look?.foil ? "foil" : "plain");
  const model = faceModel(card, program);
  const marks = `${finish === "foil" ? " Foil." : ""}${look?.stamp ? ` ${look.stamp.name} stamp.` : ""}`;
  const label = `${faceSpeech(card, model, state)}${marks}`;
  if (face === "case-file") return <CaseFileFace card={card} finish={finish} print={print} look={look} label={label} size={size} className={className} style={style} />;
  const props = { card, model, finish, print, look, label, state, price, tile, className, style };
  return face === "two-faces" ? <TwoFacesFace {...props} /> : <StandardFace {...props} />;
}
