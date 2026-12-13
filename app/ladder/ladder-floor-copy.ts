// The Ladder's floor copy (content/ladder-floors.json, Overhaul v2): each floor's briefing, its boss dossier and
// cleared line, and the tile names the floor's map gives its stops; with the floor boss portraits and the four run
// badges (app/assets/ladder). Presentation only: the floor plan, its opponents and its prize stay in content/field-test.json.
import floors from "../../content/ladder-floors.json";
import type { StopKind } from "./ladder-run";

type TileKey = "fight" | "elite" | "event" | "rest" | "shop" | "boss";
export type FloorCopy = { floor: number; name: string; briefing: string; bossTitle: string; bossDossier: string; clearedLine: string; tileNames: Record<TileKey | "corridor", string> };

const FLOOR_COPY = floors as FloorCopy[];
const BOSS_ART = import.meta.glob<string>("../assets/ladder/bosses/*.webp", { eager: true, query: "?url&no-inline", import: "default" });
const BADGE_ART = import.meta.glob<string>("../assets/ladder/badges/*.webp", { eager: true, query: "?url&no-inline", import: "default" });

/** Which tile name a stop kind takes on the floor map: the data's six tiles cover the floor's kinds. */
const TILE_FOR: Partial<Record<StopKind, TileKey>> = { bout: "fight", elite: "elite", event: "event", boon: "event", vending: "shop", supply: "shop", shop: "shop", infirmary: "rest", boss: "boss" };

/** A floor's copy by its zero-based index, or null past the top. */
export const floorCopy = (floorIndex: number): FloorCopy | null => FLOOR_COPY[floorIndex] ?? null;

/** The floor's own name for a stop on its map ("Sorting Bench Bout"), or null to keep the plain label. */
export function tileName(floorIndex: number, kind: StopKind): string | null {
  const tile = TILE_FOR[kind];
  return tile ? floorCopy(floorIndex)?.tileNames[tile] ?? null : null;
}

/** The floor boss's portrait (a 1200px master, shipped at 480px), by the floor's zero-based index. */
export const bossPortrait = (floorIndex: number): string | undefined =>
  Object.entries(BOSS_ART).find(([path]) => path.includes(`/floor-${floorIndex + 1}-`))?.[1];

export type BadgeId = "temporary-badge" | "hired-stamp" | "floor-cleared-stamp" | "probation-passed-seal";
export const BADGE_WORDS: Record<BadgeId, string> = { "temporary-badge": "Temporary", "hired-stamp": "Hired", "floor-cleared-stamp": "Floor cleared", "probation-passed-seal": "Probation passed" };
export const badgeArt = (id: BadgeId): string | undefined => BADGE_ART[`../assets/ladder/badges/${id}.webp`];
