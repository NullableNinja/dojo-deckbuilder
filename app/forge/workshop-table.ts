// The fairness rule for what Gold Stars bought, in one place: which matches carry the player's upgrades, and
// the table option that carries them (engine/seat-upgrades.mjs). Upgrades count only in the player's own matches
// against the computer: the Forge Five's activity list (content/card-forge.json `forgeFive`, read here, never copied).
// Never on an event launch (the Daily Bout, Orientation Day, the Fundamentals, a puzzle), never on a resumed match
// (its setup already says what it carried), never for the computer's seat, and not when the Play setup's "My upgrades"
// switch is off. Pure and framework-free, so Node walks every activity and every event kind.
import { FORGE_FIVE_POLICY, FORGE_MARKET } from "./forge-five.ts";
import { playsSecondPrintingPack } from "../play/editions.ts";
import { cardRefinement, filedLabel, REPRINTED, trackLevels, trackPerks, UPGRADE_RULES, type PaidUpgrades, type PerkEffect, type Workshop } from "./workshop.ts";

/** The seat the player plays in their own matches (app/mat/match-table.tsx `humanSeats: [0]`). */
const PLAYER_SEAT = 0;

/** What a match may bring: each fighter's paid track level, Specialty and Cross-Training, the refinements and the switch. */
export type UpgradeProfile = PaidUpgrades;
export const NO_UPGRADES: UpgradeProfile = { tracks: {}, refinements: [], upgradesOn: false };

type UpgradeTable = { printing?: unknown; customCards?: unknown[]; customCardPlacement?: string; seatUpgrades?: unknown };

/** Why upgrades sit out a match, or null when they play. */
type UpgradesSitOut = "excluded" | "off" | "none" | null;
export function upgradesSitOut(activity: string, profile: UpgradeProfile): UpgradesSitOut {
  if (!FORGE_FIVE_POLICY.activities.includes(activity) || FORGE_FIVE_POLICY.excluded.includes(activity)) return "excluded";
  if (!profile.upgradesOn) return "off";
  if (!Object.keys(profile.tracks).length && !profile.refinements.length) return "none";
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
 * The player's seat upgrades for a table: the Personnel Track perks of each fighter with a filed level (the engine
 * applies the ones whose fighter the seat plays), and their refined cards in the order they were refined, as many as
 * the Market has room for. Refinements name cards of one printing (content/fighter-upgrades.json
 * `cardRefinement.printing`, the Second Printing), so a table of any other printing carries the tracks only. Null when
 * there is nothing to carry.
 */
export function playerSeatUpgrades(profile: UpgradeProfile, table: UpgradeTable, mode = "quick-duel") {
  const workshop = { v: REPRINTED, grants: [], spends: [], returned: [], specialties: {}, crossTraining: {}, refinements: profile.refinements, upgradesOn: profile.upgradesOn };
  const track = Object.entries(profile.tracks).flatMap(([character, { level, specialty, crossTraining = null }]) => {
    const effects = trackPerks(level, specialty, crossTraining);
    return effects.length ? [{ character, effects }] : [];
  });
  const refinements = tablePrinting(table, mode) !== UPGRADE_RULES.cardRefinement.printing ? [] : profile.refinements.flatMap((record) => {
    const refined = cardRefinement(workshop, record.catalogId);
    return refined ? [{ catalogId: refined.card.catalogId, stat: refined.option.stat, amount: refined.option.amount }] : [];
  }).slice(0, refinementRoom(table));
  return track.length || refinements.length ? [{ seat: PLAYER_SEAT, track, refinements }] : null;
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

type CarriedTable = { seatUpgrades?: { seat: number; track?: { character: string; effects: PerkEffect[] }[]; refinements: { catalogId: string }[] }[] } | null | undefined;

/** A carried perk, named: the track level (and Specialty pick) that prints this exact effect. */
export type CarriedPerk = { level: number; label: string; line: string; effect: PerkEffect };
const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

/** Name carried perks in level order, each level once (two levels may print the same effect, as both Conditionings do). */
function namedPerks(effects: PerkEffect[]): CarriedPerk[] {
  const used = new Set<number>();
  return effects.flatMap((effect) => {
    for (const level of trackLevels()) {
      if (used.has(level.level)) continue;
      const choice = level.choices?.find((candidate) => same(candidate.effect, effect));
      if (!choice && !(level.effect && same(level.effect, effect))) continue;
      used.add(level.level);
      return [choice ? { level: level.level, label: `${level.label}: ${choice.label}`, line: choice.line, effect } : { level: level.level, label: level.label, line: level.line, effect }];
    }
    return [];
  });
}

/** What a finished or saved table carried for a seat's fighter, for the summary and the mat: its named perks and refined cards. */
export function carriedUpgrades(table: CarriedTable, seat: number, fighterId: string) {
  const entry = table?.seatUpgrades?.find((candidate) => candidate.seat === seat);
  const effects = entry?.track?.find((candidate) => candidate.character === fighterId)?.effects ?? [];
  return { perks: namedPerks(effects), refined: entry?.refinements.map((refinement) => refinement.catalogId) ?? [] };
}

/**
 * The Loadout dialog's Personnel Track: the perks this seat's fighter carries and, when they add max HP, where the HP
 * comes from ("Max HP 27: Fighter 25, Personnel Track · Conditioning +1, Conditioning II +1"). Null when it carries none.
 */
export function trackLoadout(table: CarriedTable, seat: number, fighterId: string, maxHp: number) {
  const { perks } = carriedUpgrades(table, seat, fighterId);
  if (!perks.length) return null;
  const hpParts = perks.filter((perk) => perk.effect.kind === "maxHp").map((perk) => ({ label: UPGRADE_RULES.fighterTrack.name, detail: perk.label, value: Number(perk.effect.amount) || 0 }));
  const added = hpParts.reduce((sum, part) => sum + part.value, 0);
  const hp = added ? { total: maxHp, parts: [{ label: "Fighter", value: maxHp - added }, ...hpParts] } : null;
  return { perks, hp };
}

/** "Level 3 · Promotion" for a fighter's filed level, or null at level 0 (used where one line names the track). */
export function trackHeadline(workshop: Workshop, fighterId: string, level: number) {
  const top = trackLevels().find((entry) => entry.level === level);
  return top ? `Level ${level} · ${filedLabel(workshop, fighterId, top)}` : null;
}
