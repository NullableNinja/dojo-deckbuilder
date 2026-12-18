// The rules revision a campaign reel (a Ladder or Story bout) is saved under, and the repair for older reels that
// stored a mode label there instead.
import gameDefinition from "../data/game-definition.json" with { type: "json" };
import type { SavedSession } from "./engine-session.ts";

export const CAMPAIGN_REEL_RULES = gameDefinition.rulesRevision;

/** Old campaign reels used a mode label in place of the rules revision. Their tapes used v2.3-r5. */
export function restoreCampaignReelRevision(saved: SavedSession, revision: string): SavedSession {
  const { event, rulesVersion } = saved.setup;
  if (revision !== "v2.3-r5") return saved;
  const story = event?.kind === "saga" && rulesVersion === "saga-bout";
  const ladder = (event?.kind === "field-test" || event?.kind === "ladder-grudge") && rulesVersion === "field-test";
  return story || ladder ? { ...saved, setup: { ...saved.setup, rulesVersion: revision } } : saved;
}
