/**
 * The Boss encounters of rules revision 2 (content/bosses/): the roster (which Profile fits which stage, and its
 * encounter there) and the encounters themselves, validated once on load so a typo never reaches a table.
 */
import rosterFile from "../../content/bosses/roster.json" with { type: "json" };
import encounterFile from "../../content/bosses/encounters.json" with { type: "json" };
import { validateRosterV2 } from "./boss-v2-encounter.mjs";

/** The Boss rules revision this content is written for; a session plays it only when its setup is stamped with it. */
export const BOSS_RULES_REVISION = 2;

if (rosterFile.revision !== BOSS_RULES_REVISION || encounterFile.revision !== BOSS_RULES_REVISION) throw new Error("content/bosses is not written for Boss rules revision 2");

export const BOSS_ROSTER = Object.freeze(rosterFile.roster);
export const BOSS_LADDERS = Object.freeze(rosterFile.ladders);
export const BOSS_ENCOUNTERS = Object.freeze(encounterFile.encounters);

const rosterErrors = validateRosterV2(BOSS_ROSTER, BOSS_ENCOUNTERS);
if (rosterErrors.length) throw new Error(`content/bosses/roster.json: ${rosterErrors.join("; ")}`);

const ENCOUNTERS = new Map(BOSS_ENCOUNTERS.map((encounter) => [encounter.id, encounter]));
const ROSTER = new Map(BOSS_ROSTER.map((entry) => [entry.profile, entry]));

/** Does this Profile fit this ladder stage (its roster stageFit), in revision 2? */
export const rosterFits = (profileId, stageId) => Boolean(ROSTER.get(profileId)?.stageFit.includes(stageId));

/** The encounter a Profile plays on a stage, or null. */
export function encounterFor(profileId, stageId) {
  const id = ROSTER.get(profileId)?.encounters[stageId];
  return id ? ENCOUNTERS.get(id) : null;
}

export const encounterById = (id) => ENCOUNTERS.get(id) ?? null;

/** Whether a random revision 2 ladder may draw this Profile (on the roster, and not held out of rotation). */
export const inRotation = (profileId) => ROSTER.has(profileId) && ROSTER.get(profileId).rotation !== false;
