// The Personnel Track as the rules print it (content/fighter-upgrades.json `fighterTrack`), with no player record: its
// levels in order, the picks its levels with choices play, the perks a level deals to the engine, and its ranks and
// looks. app/forge/workshop.ts reads a player's record against it; the probes read it as the app deals it.
import upgradesJson from "../../content/fighter-upgrades.json" with { type: "json" };
import type { PerkEffect, TrackChoice, TrackLevel, UpgradeRules } from "./workshop.ts";

const TRACK = (upgradesJson as unknown as UpgradeRules).fighterTrack;

/** The Personnel Track's levels, in order. */
export const trackLevels = (): TrackLevel[] => [...TRACK.levels].sort((left, right) => left.level - right.level);

/**
 * The track's levels with choices, in order, and the record each keeps its pick in: the first is the Specialty, the
 * second Cross-Training (GS-26).
 */
export const choiceLevels = () => trackLevels().filter((level) => level.choices?.length);
export const PICK_RECORDS = ["specialties", "crossTraining"] as const;
export type PickRecord = (typeof PICK_RECORDS)[number];
/** Where a level sits among the levels with choices (0 the Specialty), or -1 when it offers none. */
export const choiceIndex = (level: TrackLevel) => choiceLevels().findIndex((entry) => entry.id === level.id);
export const recordOf = (level: TrackLevel): PickRecord | null => PICK_RECORDS[choiceIndex(level)] ?? null;

/**
 * What each level with choices plays, from the stats stored for it in order: the stored stat when that level offers it
 * and (with `fighterTrack.distinctChoiceStats`, as the engine checks) no earlier level already plays it, otherwise its
 * first choice an earlier level does not play. So a Cross-Training pick that matches the Specialty plays as the first
 * choice (more max HP) instead: never the same edge twice.
 */
export function playedChoices(stored: readonly (string | null | undefined)[]): TrackChoice[] {
  const taken = new Set<string>();
  return choiceLevels().map((level, index) => {
    const open = (level.choices ?? []).filter((choice) => !TRACK.distinctChoiceStats || !taken.has(choice.stat));
    const choice = open.find((entry) => entry.stat === stored[index]) ?? open[0];
    taken.add(choice.stat);
    return choice;
  });
}

/** The Specialty stats a player can pick. */
export const specialtyStats = () => choiceLevels()[0]?.choices?.map((choice) => choice.stat) ?? [];

/**
 * The perks a fighter at `level` plays with this Specialty and Cross-Training, as the engine takes them
 * (engine/seat-upgrades.mjs `track`): each filed level's effect, a level with choices by its pick, and a level a later
 * filed level `upgrades` dropped for the stronger one.
 */
export function trackPerks(level: number, specialty: string | null, crossTraining: string | null = null): PerkEffect[] {
  const filed = trackLevels().filter((entry) => entry.level <= level);
  const replaced = new Set(filed.flatMap((entry) => (entry.upgrades ? [entry.upgrades] : [])));
  const picks = playedChoices([specialty, crossTraining]);
  return filed.filter((entry) => !replaced.has(entry.id)).flatMap((entry) => {
    const effect = entry.choices ? picks[choiceIndex(entry)]?.effect : entry.effect;
    return effect ? [effect] : [];
  });
}

// ---------- Ranks: the track's levels two by two under office titles ----------

/** The ranks in order, each with its levels (read from `level.rank`) and the level that completes it. */
export function trackRanks() {
  return TRACK.ranks.map((rank) => {
    const levels = trackLevels().filter((level) => level.rank === rank.id);
    return { ...rank, levels, top: Math.max(...levels.map((level) => level.level)), seal: levels.find((level) => level.needs)?.needs ?? null };
  });
}
export type RankInfo = ReturnType<typeof trackRanks>[number];
/** The title before any rank: New Hire. */
const UNRANKED = { id: "unranked", title: TRACK.unranked.title, line: TRACK.unranked.line };

/** The rank a fighter at track `level` holds: the last rank whose levels are all filed, else New Hire. */
export function rankAt(level: number): { id: string; title: string; line: string } {
  return [...trackRanks()].reverse().find((rank) => rank.top <= level) ?? UNRANKED;
}
/** The rank a fighter at track `level` works toward, or null at the top. */
export const nextRankAt = (level: number) => trackRanks().find((rank) => rank.top > level) ?? null;
/** Whether filing track level `level` completes a rank (the rank-up moment). */
export const completesRank = (level: number) => trackRanks().some((rank) => rank.top === level);
/** The cosmetics a fighter at `level` has earned (uniforms, files), latest last. */
export const trackCosmetics = (level: number) => trackLevels().filter((entry) => entry.level <= level && entry.cosmetic).map((entry) => ({ level: entry.level, ...entry.cosmetic! }));
