// Where the player stands in the career, as plain data (no React): read by the shell, Home, setup and the
// Collection page, and unit tested. Numbers come from the career store and the level track in content/packs.json.
import { SECOND_PRINTING_COLLECTIBLE } from "../cards/card-index.ts";
import { economy, walletOf, type CareerProgress, type CareerSnapshot, type Milestone, type Reward } from "./career.ts";

export type CareerSummary = {
  level: number;
  /** Level plus the quarters of it claimed (7.75): cosmetics placed on a quarter milestone unlock by it. */
  position: number;
  merit: number;
  /** Progress inside the level, with its quarter milestones (content/packs.json levelTrack quarters). */
  progress: CareerProgress;
  /** 0..1 through the current level. */
  fraction: number;
  tickets: number;
  stubs: number;
  stubRate: number;
  /** Foil Sheets held: each draws one foil in the Collection. */
  sheets: number;
  diploma: string;
  nextLevel: { level: number; merit: number; rewards: Reward[] } | null;
  /** The next milestone that pays: a quarter of the way, or the level-up. */
  nextMilestone: Milestone | null;
  owned: number;
  total: number;
  /** The collection score (packs.json collectionScore): a personal record, never a leaderboard. */
  collectionScore: number;
  openDojo: boolean;
  readOnly: boolean;
};

/** The cards a career can collect: the Second Printing's collectible cards (the economy's ownedCards counts them). */
const CATALOG_SIZE = SECOND_PRINTING_COLLECTIBLE.length;

/** Where the player stands, or null when there is no career to show (everything unlocked, or storage blocked). */
export function summarizeCareer(snapshot: CareerSnapshot): CareerSummary | null {
  const state = snapshot.state;
  if (!state || (snapshot.status !== "career" && snapshot.status !== "read-only")) return null;
  const progress = economy.progressOf(state);
  const wallet = walletOf(state);
  const next = economy.levels.find((entry) => entry.level === progress.level + 1) ?? null;
  return {
    level: progress.level,
    position: economy.trackPosition(state),
    merit: state.merit,
    progress,
    fraction: progress.span ? Math.max(0, Math.min(1, progress.into / progress.span)) : 1,
    tickets: wallet.tickets,
    stubs: wallet.stubs,
    stubRate: wallet.stubRate,
    sheets: wallet.sheets,
    diploma: economy.diplomaFor(progress.level).name,
    nextLevel: next ? { level: next.level, merit: next.meritTotal, rewards: next.rewards } : null,
    nextMilestone: economy.upcomingMilestones(state, 1)[0] ?? null,
    owned: Math.min(CATALOG_SIZE, economy.ownedCards(state).size),
    total: CATALOG_SIZE,
    collectionScore: economy.collectionScore(state).total,
    openDojo: Boolean(state.openDojo),
    readOnly: snapshot.status === "read-only",
  };
}
