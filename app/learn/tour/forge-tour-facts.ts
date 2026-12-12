// The Card Forge's facts for a spotlight tour (docs/spotlight-tutorial-plan.md Part 6): what a step of the Forge's how-to
// (content/tours/forge-first-card.json) may ask about the screen, the builder step and the card being made. Read from
// what the Forge page already holds (its screen, the draft, where Finish sends the card); pure, so Node walks the whole
// tour without a browser. Prices come from the engine's one formula (costOf); nothing here names a card or an effect.
import { costOf, effectsFor, FORGE_MENU, type ForgeDesign } from "../../forge/card-forge.ts";
import { FORGE_STEPS, type Destination, type FinishPlan, type ForgeScreen, type ForgeStep } from "../../forge/forge-flow.ts";
import type { Facts } from "./tour-script.ts";

export type ForgeTourView = {
  screen: ForgeScreen;
  /** The builder's step (null off the builder). */
  step: ForgeStep | null;
  /** The builder shows all five steps on one page. */
  onePage: boolean;
  design: ForgeDesign;
  dest: Destination;
  plan: FinishPlan;
  /** Whether the Market can take this card (it is ready, and the player's matches deal forged cards). */
  marketOpen: boolean;
  /** The home's button that starts a card ("Start my first card", or "+ New card" for a returning player). */
  startLabel: string;
  /** The Finish button's words. */
  saveLabel: string;
  /** The card this visit saved last, and whether it is in the Forge Five: how a tour knows it ended in the Market. */
  made: { name: string; inMarket: boolean } | null;
};

/** Everything a Forge tour step may ask. */
export function forgeTourFacts(view: ForgeTourView): Facts {
  const { screen, design, plan } = view;
  const building = screen === "build";
  const kind = FORGE_MENU.kinds[design.kind];
  return {
    screen,
    step: !building ? null : view.onePage ? "all" : view.step,
    /** 1 to 5 on the builder's steps; 0 anywhere else (One page included), so "at least 3" means "past Power". */
    stepNumber: building && !view.onePage && view.step ? FORGE_STEPS.indexOf(view.step) + 1 : 0,
    kind: design.kind,
    zone: design.zone,
    hasZone: Boolean(kind.zone),
    hasPower: Boolean(kind.stat),
    power: design.power,
    cost: costOf(design),
    effects: design.effects.map((effect) => effect.id),
    effectCount: design.effects.length,
    /** The effects this type can take (a tour can light one only when it is on offer). */
    offered: effectsFor(design.kind).map((effect) => effect.id),
    name: view.made?.name ?? design.name,
    nameFilled: design.name.trim().length > 0,
    dest: view.dest,
    plan: plan.kind,
    marketOpen: view.marketOpen,
    needSwap: plan.kind === "swap" && !plan.out,
    startLabel: view.startLabel.replace(/^\+\s*/, ""),
    saveLabel: view.saveLabel.replace(/^★\s*/, ""),
    saved: view.made !== null,
    inMarket: view.made?.inMarket ?? false,
  };
}
