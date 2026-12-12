// Campaign scripts rewritten against the Story Bible (docs/story/) live in content/story/campaigns/<fighterId>.json,
// one file per fighter. They replace the roster's campaign text (scenes and beats) and keep everything that is
// structure: chapter IDs, order, opponents, prerequisites, unlocks, case clues and artwork. This module loads and
// validates them; scripts/probes/project-living-dojo.mjs merges them, scripts/story/check-story-campaigns.mjs reports on them.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const STORY_DIR = "content/story";
export const LIMITS = { beat: 240, tease: 120, bridge: 240, scene: 400 };
const KINDS = new Set(["narration", "dialogue", "action"]);
const NARRATION = new Set(["narrator_caption", "minutes", "night_book"]);
const PHASES = ["preMatch", "victory", "defeat"];
const PROFANITY = /\b(damn|damned|hell|crap|ass|bastard|shit\w*|fuck\w*|bitch\w*)\b/i;

export function loadStorySpeakers(supporting = []) {
  const path = join(STORY_DIR, "speakers.json");
  const extra = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")).speakers : [];
  return new Map([...supporting.map(({ id, name }) => [id, name]), ...extra.map(({ id, name }) => [id, name])]);
}

export function loadStoryCampaigns() {
  const dir = join(STORY_DIR, "campaigns");
  if (!existsSync(dir)) return new Map();
  return new Map(readdirSync(dir).filter((name) => name.endsWith(".json")).map((name) => {
    const script = JSON.parse(readFileSync(join(dir, name), "utf8"));
    return [name.replace(/\.json$/, ""), script];
  }));
}

/** Problems with one fighter's rewritten script, as plain sentences. Empty when it is ready to merge. */
export function storyCampaignProblems(fileId, script, { fighter, fighterNames, speakers, delivery, juniorIds }) {
  const problems = [];
  const at = (where, message) => problems.push(`${fileId} ${where}: ${message}`);
  if (script.schemaVersion !== 1) at("schemaVersion", "must be 1");
  if (script.fighterId !== fileId) at("fighterId", `must match the file name (${fileId})`);
  if (!fighter) { at("fighterId", "no such fighter in the roster"); return problems; }
  const campaign = fighter.campaign;
  const nodeIds = campaign.nodes.map((node) => node.id);
  const chapters = script.chapters ?? {};
  for (const id of nodeIds) if (!chapters[id]) at("chapters", `missing chapter ${id}`);
  for (const id of Object.keys(chapters)) if (!nodeIds.includes(id)) at("chapters", `${id} is not a chapter of this campaign (keep the roster's chapter IDs)`);
  const junior = juniorIds.has(fileId) || campaign.nodes.some((node) => juniorIds.has(node.opponentId));
  const checkBeats = (where, beats, { required = true } = {}) => {
    if (!Array.isArray(beats) || (required && !beats.length)) { at(where, required ? "needs at least one beat" : "must be a list"); return; }
    beats.forEach((beat, index) => {
      const here = `${where}[${index}]`;
      if (!KINDS.has(beat.kind)) at(here, `kind must be one of ${[...KINDS].join(", ")}`);
      const text = typeof beat.text === "string" ? beat.text.trim() : "";
      if (!text) at(here, "empty text");
      if (text.length > LIMITS.beat) at(here, `${text.length} characters (the budget is ${LIMITS.beat})`);
      if (/TODO|TBD|\[\[|lorem/i.test(text)) at(here, "placeholder text");
      if (PROFANITY.test(text)) at(here, `profanity ("${text.match(PROFANITY)[0]}")`);
      if (beat.kind === "dialogue") {
        if (!beat.speakerId) at(here, "dialogue needs a speakerId");
        else if (!fighterNames.has(beat.speakerId) && !speakers.has(beat.speakerId)) at(here, `unknown speaker ${beat.speakerId} (add non-fighters to content/story/speakers.json)`);
        const required = delivery[beat.speakerId];
        if (required && required !== "spoken" && beat.delivery && beat.delivery !== required) at(here, `${beat.speakerId} always uses delivery ${required}`);
      } else {
        if (beat.speakerId) at(here, `${beat.kind} beats have no speakerId`);
        if (beat.kind === "narration" && beat.delivery && !NARRATION.has(beat.delivery)) at(here, `narration delivery must be one of ${[...NARRATION].join(", ")}`);
        if (beat.kind === "action" && beat.delivery && beat.delivery !== "stage_direction") at(here, "action delivery must be stage_direction");
      }
      if (junior && /\b(blood|kill|dead|die|death|drunk)\b/i.test(text)) at(here, "junior campaign: keep it junior-safe");
    });
  };
  checkBeats("opening", script.opening);
  checkBeats("ending", script.ending);
  checkBeats("postCredits", script.postCredits ?? [], { required: false });
  for (const id of nodeIds) {
    const chapter = chapters[id];
    if (!chapter) continue;
    if (typeof chapter.scene !== "string" || !chapter.scene.trim()) at(`${id}.scene`, "needs a one-paragraph scene summary");
    else if (chapter.scene.length > LIMITS.scene) at(`${id}.scene`, `${chapter.scene.length} characters (the budget is ${LIMITS.scene})`);
    for (const phase of PHASES) checkBeats(`${id}.${phase}`, chapter[phase]);
  }
  const mode = script.storyMode ?? {};
  if (typeof mode.tease !== "string" || !mode.tease.trim()) at("storyMode.tease", "needs a tease");
  else if (mode.tease.length > LIMITS.tease) at("storyMode.tease", `${mode.tease.length} characters (the budget is ${LIMITS.tease})`);
  if (typeof mode.bridge !== "string" || !mode.bridge.trim()) at("storyMode.bridge", "needs a bridge");
  else if (mode.bridge.length > LIMITS.bridge) at("storyMode.bridge", `${mode.bridge.length} characters (the budget is ${LIMITS.bridge})`);
  return problems;
}
