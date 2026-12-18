// A Second Printing card in the shared Dossier (app/cards/card-inspector.tsx): the card's full proof record, its effect
// programs (loaded when a Dossier opens) and the First Printing dossier shape it is shown in. The Card Library's Second
// Printing tab and the pack opening (app/collection/pack-card-dossier.tsx) both read a Second Printing card this way.
import { useEffect, useState } from "react";
import type { FaceCard } from "./card-face";
import { hasTwoPrices, priceLine } from "../mat/durability";
import type { ProgramOp } from "./program-entry";

export type ProofCard = FaceCard & { rarity?: string | null; cardType?: string; subtype?: string; timing?: string | null; stats?: Record<string, string | number>; decision?: string | null; weakness?: string | null; ruling?: string | null; example?: string | null; reminder?: string | null; archetypes?: string[]; triggerLabel?: string | null; limitLabel?: string | null };
type Program = ProgramOp;

/** The Second Printing's effect programs (content/editions/second-printing/effects.json), loaded with the dossier. */
export function usePrograms(wanted: boolean) {
  const [programs, setPrograms] = useState<Record<string, Program[]> | null>(null);
  useEffect(() => {
    if (!wanted || programs) return;
    let live = true;
    import("../../content/editions/second-printing/effects.json").then((module) => { if (live) setPrograms((module.default as unknown as { programs: Record<string, Program[]> }).programs); });
    return () => { live = false; };
  }, [wanted, programs]);
  return programs;
}

/** A Second Printing card in the First Printing dossier's shape: the same specs grid, rules, tags and notes. */
export function dossierEntry(card: ProofCard, runs: boolean | null, series: string | undefined) {
  return {
    id: `sp-${card.catalogId}`, name: card.name, cardType: card.cardType ?? card.designType, subtype: card.subtype ?? card.designType, category: card.designType,
    catalogId: card.catalogId, catalogOrder: 0, deck: "Dojo Deckbuilder", lineage: series ? `${series} series` : null,
    availability: runs === null ? null : runs ? "Runs on the engine" : "Not in play yet",
    fpCost: hasTwoPrices(card) ? priceLine(card) : card.fpCost ?? null, focusValue: card.focusValue ?? null, zone: card.zone ?? null, timing: card.timing ?? null,
    rulesText: card.rulesText ?? null, flavorText: card.flavorText ?? null, tags: card.tags ?? [], buildPaths: card.archetypes ?? [],
    stats: (card.stats ?? {}) as Record<string, string | number>, image: null, sourceSheet: "Card proofs", sourceRulesVersion: card.limitLabel ? `${card.triggerLabel ?? ""} · ${card.limitLabel}`.replace(/^ · /, "") : null,
    details: { ...(card.decision ? { "Design Purpose": card.decision } : {}), ...(card.weakness ? { "Playtest Focus": card.weakness } : {}) },
  };
}
