// Which modes a player may open (docs/progression.md, owner decisions of Dec 11). Framework-free, so Node tests it.
//
//   - The Clearance Level that opens each mode is an `unlock-mode` reward on the level track (content/packs.json);
//     the modes themselves, their pages and what shows a player already played one are content/modes.json.
//   - A mode the player has played stays open for good (`modesUsed` on the career, grandfathered once from the saves
//     an older career left behind: modesEvidenced below).
//   - Reference never locks (rules, glossary, rulings, search, settings, saves, one card's own page), and a link that
//     carries a code from a friend (a duel, a replay, a forged card) always opens, even for a brand-new player.
//   - With no career in use (Open Dojo, storage blocked, everything unlocked) every mode is open.
import modesJson from "../../content/modes.json" with { type: "json" };
import type { SiteRoute } from "../shell/routing.ts";

type ModeEvidence = { records?: string[]; career?: string[] };
export type ModeInfo = { id: string; name: string; pitch: string; pages: string[]; play: string[]; invite?: boolean; evidence: ModeEvidence };
export const MODES: readonly ModeInfo[] = (modesJson as { modes: ModeInfo[] }).modes;
const BY_ID = new Map(MODES.map((mode) => [mode.id, mode]));
const BY_PAGE = new Map(MODES.flatMap((mode) => mode.pages.map((page) => [page, mode] as const)));
const BY_PLAY = new Map(MODES.flatMap((mode) => mode.play.map((id) => [id, mode] as const)));

export const modeById = (id: string) => BY_ID.get(id) ?? null;
/** The mode behind a card on the Play page (a format id such as "boss-blitz", or a special such as "daily"). */
export const modeOfPlayCard = (id: string) => BY_PLAY.get(id) ?? null;

/** The mode a route belongs to, or null when the route never locks (reference, a single card, a friend's link). */
export function modeOfRoute(route: SiteRoute): ModeInfo | null {
  if (route.page === "cards" && route.cardId) return null;
  const mode = BY_PAGE.get(route.page) ?? null;
  if (mode?.invite && "code" in route && route.code) return null;
  return mode;
}

export type ModeAccess = {
  mode: ModeInfo;
  open: boolean;
  /** The Clearance Level that opens it (1: from the start). */
  level: number;
  /** Why it is open: from the start, by level, because the player has played it, or everything is open. */
  reason: "start" | "level" | "played" | "everything" | "locked";
};

/** The facts access depends on: the player's level, the modes they have played, and whether everything is open. */
type AccessFacts = { level: number; used: ReadonlySet<string>; everything: boolean; unlockLevel: (mode: string) => number | null };

/** Pure: whether one mode is open for a player with these facts. */
export function modeAccess(mode: ModeInfo, facts: AccessFacts): ModeAccess {
  const level = facts.unlockLevel(mode.id) ?? 1;
  if (facts.everything) return { mode, open: true, level, reason: "everything" };
  if (level <= 1) return { mode, open: true, level, reason: "start" };
  if (facts.level >= level) return { mode, open: true, level, reason: "level" };
  if (facts.used.has(mode.id)) return { mode, open: true, level, reason: "played" };
  return { mode, open: false, level, reason: "locked" };
}

/** The modes a career and the saves beside it show the player has already played (content/modes.json `evidence`). */
export function modesEvidenced(career: { packHistory?: unknown[]; stats?: { byMode?: Record<string, { wins: number; losses: number }> } }, hasRecord: (name: string) => boolean): string[] {
  const careerFact = (fact: string) => {
    if (fact === "packs") return (career.packHistory?.length ?? 0) > 0;
    if (fact.startsWith("byMode:")) { const tally = career.stats?.byMode?.[fact.slice("byMode:".length)]; return Boolean(tally && tally.wins + tally.losses > 0); }
    return false;
  };
  return MODES.filter(({ evidence }) => (evidence.records ?? []).some(hasRecord) || (evidence.career ?? []).some(careerFact)).map((mode) => mode.id);
}
