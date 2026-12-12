// How a Story Mode bout is seated (framework §3.6), shared by the mat's launch (app/story/story-launch.ts, in the board's
// chunk) and Ringside, Quick-file and the odds (app/story/story-bout-play.ts, loaded with the engine): one fighter against
// another, or the protagonist's corner alone against a Boss profile. Pure and import-free, so the board stays light.

/** A Boss Blitz fight instead of a fighter (engine/story/bouts.mjs `bossFight`): the profile, its stage, its encounter. */
export type BossFight = { bossProfileId: string; stage: string; encounter: Record<string, unknown> | null; corner?: string[] };
/** What the seating reads from a bout. */
type Seated = { protagonistId: string; opponentId: string; seats: Record<string, unknown>[]; bossFight?: BossFight | null };

/**
 * How a Story bout is seated: one fighter against another (Quick Duel), or the protagonist leading a corner of three
 * against a Boss profile on one stage (Boss Blitz: one roster, the Boss keeping its own HP). The mat, Ringside,
 * Quick-file and the odds all use it, so a bout taken over from Ringside is the same bout on the mat.
 */
export function boutSeating(bout: Seated) {
  if (!bout.bossFight) return { mode: "quick-duel" as const, fighters: [bout.protagonistId, bout.opponentId], position: { seats: bout.seats } };
  const { bossProfileId, stage, encounter, corner = [] } = bout.bossFight;
  return {
    mode: "dojo-drama" as const, fighters: [bout.protagonistId], rosters: [[bout.protagonistId, ...corner]], position: { seats: bout.seats.slice(0, 1) },
    bossProfiles: [bossProfileId], bossStages: [stage], encounters: [encounter],
  };
}
