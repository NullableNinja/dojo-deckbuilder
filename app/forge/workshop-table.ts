// The fairness rule for what Gold Stars bought, in one place: which matches carry the player's upgrades, and
// the table option that carries them (engine/seat-upgrades.mjs). Upgrades count only in the player's own matches
// against the computer: the Forge Five's activity list (content/card-forge.json `forgeFive`, read here, never copied).
// Never on an event launch (the Daily Bout, Orientation Day, the Fundamentals, a puzzle), never on a resumed match
// (its setup already says what it carried), never for the computer's seat, and not when the Play setup's "My upgrades"
// switch is off. Pure and framework-free, so Node walks every activity and every event kind.
import { FORGE_FIVE_POLICY, FORGE_MARKET } from "./forge-five.ts";
import { playsSecondPrintingPack } from "../play/editions.ts";
import { cardRefinement, fighterCards, fighterCommendation, REPRINTED, UPGRADE_RULES, type Workshop } from "./workshop.ts";

/** The seat the player plays in their own matches (app/mat/match-table.tsx `humanSeats: [0]`). */
const PLAYER_SEAT = 0;

/** What a match may bring: the player's workshop record (its commendations, refinements and switch). */
export type UpgradeProfile = Pick<Workshop, "commendations" | "refinements" | "upgradesOn">;
export const NO_UPGRADES: UpgradeProfile = { commendations: {}, refinements: [], upgradesOn: false };

type UpgradeTable = { printing?: unknown; customCards?: unknown[]; customCardPlacement?: string; seatUpgrades?: unknown };

/** Why upgrades sit out a match, or null when they play. */
type UpgradesSitOut = "excluded" | "off" | "none" | null;
export function upgradesSitOut(activity: string, profile: UpgradeProfile): UpgradesSitOut {
  if (!FORGE_FIVE_POLICY.activities.includes(activity) || FORGE_FIVE_POLICY.excluded.includes(activity)) return "excluded";
  if (!profile.upgradesOn) return "off";
  if (!Object.keys(profile.commendations).length && !profile.refinements.length) return "none";
  return null;
}

/**
 * How many refined cards this table's Market takes: refined cards share the five Forge slots with the Forge Five
 * already placed there, and a match carries at most `cardRefinement.maxPerMatch` of them.
 */
export function refinementRoom(table: UpgradeTable) {
  const forged = table.customCardPlacement === "market" ? table.customCards?.length ?? 0 : 0;
  return Math.max(0, Math.min(UPGRADE_RULES.cardRefinement.maxPerMatch, FORGE_MARKET.maxCards - forged));
}

/** The printing a table deals (app/play/editions.ts): refined cards are carried only to a table of the refinements' printing. */
const tablePrinting = (table: UpgradeTable, mode: string) => playsSecondPrintingPack({ table: table as { printing?: string }, mode }) ? "second-printing" : "first-printing";

/**
 * The player's seat upgrades for a table: a commendation for each fighter they opened one for (the engine applies the
 * one whose fighter the seat plays), and their refined cards in the order they were refined, as many as the Market
 * has room for. Refinements name cards of one printing (content/fighter-upgrades.json `cardRefinement.printing`, the
 * Second Printing), so a table of any other printing carries the commendations only. Null when there is nothing to carry.
 */
export function playerSeatUpgrades(profile: UpgradeProfile, table: UpgradeTable, mode = "quick-duel") {
  const workshop = { v: REPRINTED, grants: [], spends: [], ...profile };
  const commendations = fighterCards().flatMap((fighter) => {
    const option = profile.commendations[fighter.catalogId] ? fighterCommendation(workshop, fighter.catalogId) : null;
    return option ? [{ character: fighter.catalogId, effect: option.effect }] : [];
  });
  const refinements = tablePrinting(table, mode) !== UPGRADE_RULES.cardRefinement.printing ? [] : profile.refinements.flatMap((record) => {
    const refined = cardRefinement(workshop, record.catalogId);
    return refined ? [{ catalogId: refined.card.catalogId, stat: refined.option.stat, amount: refined.option.amount }] : [];
  }).slice(0, refinementRoom(table));
  return commendations.length || refinements.length ? [{ seat: PLAYER_SEAT, commendations, refinements }] : null;
}

/**
 * The table with the player's upgrades for their seat, when the activity takes them. Run it after the printing and the
 * Forge Five are decided (app/result/match-edition.ts), since refined cards share the Forge Five's slots.
 */
export function withUpgrades<T extends object>(activity: string, table: T, profile: UpgradeProfile, mode = "quick-duel"): T {
  if (upgradesSitOut(activity, profile)) return table;
  const seatUpgrades = playerSeatUpgrades(profile, table as T & UpgradeTable, mode);
  return seatUpgrades ? { ...table, seatUpgrades } : table;
}

/** The Play mat's table for a new match: the player's own match ("play") carries them; an event or a resume never does. */
export function withUpgradesOnMat<T extends object>(table: T, start: { event?: unknown; mode?: string } | "resume", profile: UpgradeProfile): T {
  if (start === "resume" || start.event) return table;
  return withUpgrades("play", table, profile, start.mode ?? "quick-duel");
}

type CarriedTable = { seatUpgrades?: { seat: number; commendations: { character: string; effect: { kind: string } }[]; refinements: { catalogId: string }[] }[] } | null | undefined;

/**
 * The Loadout dialog's Field Commendation: the option this seat's fighter carries and, when it adds max HP, where the
 * HP comes from ("Max HP 26: Fighter 25, Field Commendation · Conditioning +1"). Null when the fighter carries none.
 */
export function commendationLoadout(table: CarriedTable, seat: number, fighterId: string, maxHp: number) {
  const option = carriedUpgrades(table, seat, fighterId).commendation;
  if (!option) return null;
  const added = option.effect.kind === "maxHp" ? Number(option.effect.amount) || 0 : 0;
  const hp = added ? { total: maxHp, parts: [{ label: "Fighter", value: maxHp - added }, { label: UPGRADE_RULES.fighterCommendation.name, detail: option.label, value: added }] } : null;
  return { option, hp };
}

/** What a finished or saved table carried, for the summary and the mat: "Field Commendation: Conditioning", refined cards. */
export function carriedUpgrades(table: CarriedTable, seat: number, fighterId: string) {
  const entry = table?.seatUpgrades?.find((candidate) => candidate.seat === seat);
  const effect = entry?.commendations.find((candidate) => candidate.character === fighterId)?.effect ?? null;
  const option = effect ? UPGRADE_RULES.fighterCommendation.options.find((candidate) => JSON.stringify(candidate.effect) === JSON.stringify(effect)) ?? null : null;
  return { commendation: option, refined: entry?.refinements.map((refinement) => refinement.catalogId) ?? [] };
}
