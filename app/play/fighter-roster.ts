// A fighter as the run pages name and show them: the short name ("Ink Fist", not "Ink Fist, of the Night Shift"),
// the portrait, and the Characters the player owns (their collection, read the way every page reads it). One copy for
// Story Mode, the Corporate Ladder, the Job Board and the Quarterly Review. Presentation only.
import { FIGHTER_CARDS, SECOND_PRINTING_RUNTIME_CARDS } from "../cards/card-index";
import { fighterIllustrationUrl } from "../cards/card-art";
import { careerStore } from "../career/career";
import { readCollection } from "../collection/collection";

// The cards a run names: the fighters, then the cards the Second Printing deals (its Boss Profiles, and the cards a bout
// played). A fighter's ID is never taken by a dealt card's.
const BY_ID = new Map<string, { catalogId: string; name: string }>([...SECOND_PRINTING_RUNTIME_CARDS, ...FIGHTER_CARDS].map((card) => [card.catalogId, card]));
const CHARACTER_IDS = FIGHTER_CARDS.map((card) => card.catalogId);

/** A card's name up to its first comma: the fighter's short name (the ID itself when there is no such card). */
export const fighterShortName = (id: string) => (BY_ID.get(id)?.name ?? id).split(",")[0];

/** A fighter's portrait illustration, if the card has one. */
export const fighterPortrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) : undefined; };

/** A fighter's or dealt card's full name, if there is such a card. */
export const catalogCardName = (id: string): string | undefined => BY_ID.get(id)?.name;

/** The Characters in the player's collection, in catalog order. */
export function ownedFighters(): string[] {
  const { owns } = readCollection("career", careerStore.get());
  return CHARACTER_IDS.filter((id) => owns(id));
}
