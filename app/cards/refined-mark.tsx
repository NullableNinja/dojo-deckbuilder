// The mark a refined card wears on the mat (docs/card-forge-v5-plan.md B2): the owner's copy of a Market card their
// Gold Star refined. A card drawn from a printed image still shows the printed number, so the brass mark says what
// changed; a Second Printing card's digital face raises the number and wears its own mark (app/cards/card-face-parts.tsx). Decoration for sighted players: the card's own label carries the same
// words (refinedCardWords). The engine marks the copy (engine/seat-upgrades.mjs refineInstance); nothing here knows a
// card by its ID or name.
import "./refined-mark.css";

type Refined = { stat: string; amount: number };
const refinementOf = (card: object): Refined | null => (card as { refined?: Refined }).refined ?? null;

/** ", refined: +1 Attack Power" for a refined copy, else "", for the card's accessible label. */
export function refinedCardWords(card: object) {
  const refined = refinementOf(card);
  return refined ? `, improved with a Gold Star: +${refined.amount} ${refined.stat}` : "";
}

/** Whether the card is drawn as a digital face (app/mat/mat-parts.tsx isDigitalCard): that face prints its own Gold Star mark. */
const drawsOwnMark = (card: object) => (card as { edition?: string }).edition === "second-printing" && Boolean((card as { designType?: string }).designType);

export function RefinedMark({ card }: { card: object }) {
  const refined = refinementOf(card);
  if (!refined || drawsOwnMark(card)) return null;
  return <span className="refined-mark" aria-hidden="true" title={`Refined: +${refined.amount} ${refined.stat}`}>Ref +{refined.amount}</span>;
}
