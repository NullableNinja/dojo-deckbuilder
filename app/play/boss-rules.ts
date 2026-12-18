// Which Boss rules a new Boss Blitz setup deals. One data switch, content/bosses/v3/roster.json `live`, ships off until
// the whole Bosses V3 stack is reviewed: off, "Your ladder" and the Cases deal the original rules with no stamp, so
// every save and replay is unchanged. On, they deal revision 3 encounters (docs/bosses-v3.md): a random ladder drawn
// from the match seed, or a Case's fixed three. The Preview tab always deals revision 3. Framework-free, for Node tests.
import { caseEncountersV3, drawLadderV3, rosterSummaryV3, V3_CASES, V3_REVISION } from "../../engine/bosses/v3/content.mjs";
import { Rng } from "../../engine/rng.mjs";
import { newSeed, type SessionSetup } from "../mat/engine-session.ts";
import { V3_LIVE } from "./boss-rules-switch.ts";

export { V3_LIVE };

type BossRules = { seed?: number; bossRevision?: 3; bossEncounters?: SessionSetup["bossEncounters"]; bossTier?: "master" };

/** A seeded random ladder; the bout uses the same seed, so a replay deals the same three Bosses. */
function drawnLadder(seed: number): BossRules {
  return { seed, bossRevision: V3_REVISION as 3, bossEncounters: drawLadderV3(new Rng(seed)) };
}

/** The rules a new "Your ladder" setup takes: nothing while the switch is off. */
export function ladderBossRules(live = V3_LIVE, seed = newSeed()): BossRules {
  return live ? drawnLadder(seed) : {};
}

/** The rules a Case takes: its own three encounters, HP-scaled; nothing while the switch is off or for an unknown Case. */
export function caseBossRules(caseId: string, live = V3_LIVE): BossRules {
  const encounters = live ? caseEncountersV3(caseId) : null;
  return encounters ? { bossRevision: V3_REVISION as 3, bossEncounters: encounters } : {};
}

/** The Preview tab's rules: always a revision 3 ladder, at Master when asked. */
export function previewBossRules(seed = newSeed(), tier: "standard" | "master" = "standard"): BossRules {
  return { ...drawnLadder(seed), ...(tier === "master" ? { bossTier: "master" as const } : {}) };
}

/** The Boss Profiles a Case's briefing shows: the encounters it deals when live, else its original lineup. */
export function caseLineup(file: { id: string; bosses: string[] }, live = V3_LIVE): string[] {
  const encounters = caseBossRules(file.id, live).bossEncounters as { profile: string }[] | undefined;
  return encounters ? encounters.map((encounter) => encounter.profile) : file.bosses;
}

/** The rule a Case's briefing shows for one of its Bosses: its revision 3 summary when the Case deals V3, else its
 * printed rule without the "Stage Fit" line. */
export function caseBossRule(caseId: string, profileId: string, printed: string | null | undefined, live = V3_LIVE): string | null {
  if (caseBossRules(caseId, live).bossRevision) return rosterSummaryV3(profileId);
  return printed?.replace(/^Stage Fit: [^.]+\.\s*/i, "") ?? null;
}

const ladderKey = (seed: number) => drawLadderV3(new Rng(seed)).map((encounter: { id: string }) => encounter.id).join("|");
/** A new Preview seed whose ladder differs from the one shown (about 1 draw in 27 repeats it; a few tries suffice). */
export function redrawPreviewSeed(current: number, draw: () => number = newSeed, tries = 12): number {
  const shown = ladderKey(current);
  let next = draw();
  for (let attempt = 1; attempt < tries && ladderKey(next) === shown; attempt += 1) next = draw();
  return next;
}

/** A Case's briefing: its V3 story when the Case deals V3 and its Bosses changed (content/bosses/v3/cases.json), else
 * the original (content/case-files.json). */
export function caseBriefing(file: { id: string; briefing: string }, live = V3_LIVE): string {
  return (live && (V3_CASES as { id: string; briefing?: string }[]).find((entry) => entry.id === file.id)?.briefing) || file.briefing;
}
