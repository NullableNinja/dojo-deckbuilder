// The player's refined cards, for the screens that show their own copies (the Card Library, the Collection's binder
// pages, the Forge): catalog ID -> the refinement those copies carry, counting only refinements the career's Gold Stars
// paid for (app/forge/workshop.ts paidUpgrades), the same ones a match carries. A card face given one raises its number and
// wears the Gold Star mark (app/cards/card-face-model.ts refinedFace). Presentation only.
import { useMemo } from "react";
import { useCareer } from "../career/use-career";
import { useWorkshop } from "../forge/workshop-store";
import { cardRefinement, paidUpgrades, refinableCard, type RefinableCard, type Workshop } from "../forge/workshop";
import type { Refined } from "./card-face-model.ts";

export type RefinedCards = Map<string, Refined>;

export function useRefinedCards(): RefinedCards {
  const workshop = useWorkshop();
  const career = useCareer();
  return useMemo(() => {
    const paid = paidUpgrades(workshop, career.state);
    const refined = new Map<string, Refined>();
    for (const record of paid.refinements) {
      const entry = cardRefinement(workshop, record.catalogId);
      if (entry) refined.set(entry.card.catalogId, { stat: entry.option.stat, amount: entry.option.amount });
    }
    return refined;
  }, [workshop, career]);
}

/** What the Gold Star can do for this card: improved already (`refined`), or improvable, or nothing. */
type GoldStarStatus = { kind: "refined"; entry: RefinableCard } | { kind: "refinable"; entry: RefinableCard } | null;
export function goldStarStatus(workshop: Workshop, refined: RefinedCards, catalogId: string): GoldStarStatus {
  const entry = refinableCard(catalogId);
  if (!entry) return null;
  if (refined.has(catalogId)) return { kind: "refined", entry };
  return workshop.refinements.some((record) => record.catalogId === catalogId) ? null : { kind: "refinable", entry };
}
