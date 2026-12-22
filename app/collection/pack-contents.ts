// "What's in this pack" (case study gap "honest guarantees on packs"): a booster's odds and guarantees in plain words,
// read from the rules that deal it (content/packs.json boosterRules, a series' own boosterRules in
// content/editions/second-printing/series.json) and never typed in here. It says only what the dealer already does
// (engine/economy/packs.mjs openBooster): the cards per pack, that every card is one you do not own (each equally likely),
// that the last pack holds exactly what is left, and each card's foil chance (none for a foil already held). There are no rarities to state. Framework-free.
import packs from "../../content/packs.json" with { type: "json" };
import seriesJson from "../../content/editions/second-printing/series.json" with { type: "json" };

type BoosterRules = { cardsPerPack?: number; contents?: string; lastPack?: string; foil?: { chance?: number } };
type Series = { id: string; owned: number; total: number; complete: boolean; cardsPerPack: number };

const RULES = packs.boosterRules as BoosterRules;
const OWN = new Map((seriesJson.series as { id: string; boosterRules?: BoosterRules }[]).map((series) => [series.id, series.boosterRules ?? {}]));
const NEW_ONLY = RULES.contents === "new-cards-only";
const LAST_IS_REMAINDER = RULES.lastPack === "remaining-cards";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const percent = (chance: number) => `${Math.round(chance * 1000) / 10}%`;

/** A series' foil chance per card: its own rule, else the packs' (null when foils are not dealt in packs). */
export function foilChance(seriesId: string): number | null {
  return OWN.get(seriesId)?.foil?.chance ?? RULES.foil?.chance ?? null;
}

const foilLine = (seriesId: string, past = false) => {
  const chance = foilChance(seriesId);
  // The dealer rolls every card but never deals a foil the career already holds (a Foil Sheet can foil a card before
  // it is owned), so the chance is promised only for the rest.
  return chance ? `Each card ${past ? "had" : "has"} a ${percent(chance)} chance to come foil, unless you already ${past ? "held" : "hold"} its foil.` : null;
};

/**
 * At the Pack Counter, before a ticket is spent: what the next pack of this series holds. Null for a finished series
 * (it cannot be chosen).
 */
export function packContentsLines(series: Series): string[] | null {
  if (series.complete) return null;
  const left = series.total - series.owned;
  const count = Math.min(series.cardsPerPack, left);
  const cards = !NEW_ONLY ? `${plural(count, "card")} from this series.`
    : left <= series.cardsPerPack && LAST_IS_REMAINDER ? `The last ${plural(count, "card")} you don't own from this series: exactly what is left.`
      : `${plural(count, "card")}, every one a card you don't own yet, each equally likely from the ${left} left.`;
  return [cards, foilLine(series.id)].filter((line): line is string => line !== null);
}

/**
 * On a sealed career booster (already dealt and saved when it appears): the same promises, about the pack in hand. Null
 * for a pack these rules do not deal (Lost & Found, a loan).
 */
export function sealedPackLines(seriesId: string): string[] | null {
  if (!OWN.has(seriesId)) return null;
  return [NEW_ONLY ? "Every card inside is one you didn't own." : null, foilLine(seriesId, true)].filter((line): line is string => line !== null);
}
