// LD-01: projects the Living Dojo narrative package (content/living-dojo/source/personnel-v7/roster.json, the
// single narrative source) into the small files the site loads: an index for the Personnel cabinet, one dossier
// per fighter (loaded only when its file is opened), and the investigation archive. It keeps IDs stable, drops
// production-only fields (art prompts, coverage, evidence paths), filters junior pair material to junior-safe
// records, and only links cards that exist in the canonical catalog under the hinted name. Re-run after the
// roster changes:  node scripts/probes/project-living-dojo.mjs [path/to/personnel-folder]
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadStoryCampaigns, loadStorySpeakers, storyCampaignProblems } from "../story/story-campaigns.mjs";

const source = process.argv[2] ?? "content/living-dojo/source/personnel-v7";
const out = "app/data/living-dojo";
const rosterText = readFileSync(join(source, "roster.json"), "utf8");
const roster = JSON.parse(rosterText);
if (roster.schemaVersion !== 6) throw new Error(`Living Dojo projection expects roster schemaVersion 6, found ${roster.schemaVersion}`);
const read = (name) => JSON.parse(readFileSync(join(source, name), "utf8"));
const caseFiles = read("case-files.json").caseFiles;
const incidents = read("incidents.json").incidents;
const supporting = read("supporting-cast.json").supportingCast;
const contract = roster.runtimeContract ?? read("runtime-contract.json");
// The cards lore may link: the Second Printing's printed cards, each under the name it was first printed with (a
// reprinted card's earlier name, content/editions/second-printing/reprints.json), as the dossiers have always named them.
const reprints = JSON.parse(readFileSync("content/editions/second-printing/reprints.json", "utf8")).cards;
const cards = JSON.parse(readFileSync("content/editions/second-printing/cards.json", "utf8")).cards;
const cardById = new Map(cards.map((card) => [card.catalogId, { ...card, name: reprints[card.catalogId]?.from ?? card.name }]));
const names = new Map(roster.fighters.map((fighter) => [fighter.id, fighter.name]));
const junior = new Set(contract.audiencePolicy?.juniorFighterIds ?? []);
const delivery = contract.audiencePolicy?.delivery ?? {};
// Campaign scripts rewritten against the Story Bible replace the roster's campaign text (structure stays the roster's).
const speakerNames = new Map([...names, ...loadStorySpeakers(supporting)]);
const storyScripts = loadStoryCampaigns();
const fightersById = new Map(roster.fighters.map((fighter) => [fighter.id, fighter]));
const storyProblems = [...storyScripts].flatMap(([id, script]) => storyCampaignProblems(id, script, { fighter: fightersById.get(id), fighterNames: names, speakers: speakerNames, delivery, juniorIds: junior }));
if (storyProblems.length) throw new Error(`Story campaign scripts have problems (node scripts/story/check-story-campaigns.mjs):\n${storyProblems.join("\n")}`);

const beat = ({ id, kind, text, speakerId, delivery: how }) => ({ id, kind, text, speakerId: speakerId ?? null, ...(speakerId && !names.has(speakerId) ? { speakerName: speakerNames.get(speakerId) ?? null } : {}),
  delivery: how ?? (speakerId ? delivery[speakerId] ?? "spoken" : kind === "action" ? "stage_direction" : "narrator_caption") });
/** A rewritten script's beats carry no IDs; they get stable ones from where they sit. */
const storyBeats = (prefix, beats) => (beats ?? []).map((value, index) => ({ ...value, id: `${prefix}-${String(index + 1).padStart(2, "0")}` }));

/** The roster campaign with a Story Bible rewrite (content/story/campaigns) laid over its text, when there is one. */
function storyCampaign(fighter) {
  const campaign = fighter.campaign;
  const script = storyScripts.get(fighter.id);
  if (!campaign || !script) return campaign;
  const swap = (scene, prefix, beats) => scene || beats?.length ? { ...(scene ?? { id: prefix }), beats: storyBeats(prefix, beats) } : scene;
  return {
    ...campaign, title: script.title ?? campaign.title, scriptVersion: "story-bible",
    presentation: script.intertitles ? { ...campaign.presentation, intertitles: { ...(campaign.presentation?.intertitles ?? {}), ...script.intertitles } } : campaign.presentation,
    openingScene: swap(campaign.openingScene, `${campaign.openingScene?.id ?? `${fighter.id}-opening`}-sb`, script.opening),
    endingScene: swap(campaign.endingScene, `${campaign.endingScene?.id ?? `${fighter.id}-ending`}-sb`, script.ending),
    postCredits: campaign.postCredits ? { ...campaign.postCredits, beats: script.postCredits?.length ? storyBeats(`${campaign.postCredits.id}-sb`, script.postCredits) : campaign.postCredits.beats } : campaign.postCredits,
    nodes: campaign.nodes.map((node) => {
      const chapter = script.chapters[node.id];
      return { ...node, scene: chapter.scene, script: { ...node.script, preMatch: storyBeats(`${node.id}-sb-pre`, chapter.preMatch), victory: storyBeats(`${node.id}-sb-win`, chapter.victory), defeat: storyBeats(`${node.id}-sb-loss`, chapter.defeat) } };
    }),
    storyMode: script.storyMode,
  };
}

const scene = (value) => value ? { id: value.id, beats: (value.beats ?? []).map(beat) } : null;
const pairSafe = (fighters, audience) => !fighters.some((id) => junior.has(id)) || audience === "junior_safe";

function cardLore(fighter) {
  return (fighter.cardLoreLinks ?? []).flatMap((link) => {
    const card = cardById.get(link.cardCatalogId);
    if (!card) return [];
    if (link.cardNameHint && !card.name.toLowerCase().includes(String(link.cardNameHint).toLowerCase())) return [];
    return [{ id: link.id, cardCatalogId: link.cardCatalogId, cardName: card.name, relationship: link.relationship, lore: link.lore }];
  });
}

function dossier(fighter) {
  const bio = fighter.biography ?? {};
  const campaign = storyCampaign(fighter);
  return {
    schemaVersion: 6, id: fighter.id, name: fighter.name, delivery: delivery[fighter.id] ?? "spoken", junior: junior.has(fighter.id),
    biography: { origin: bio.origin, innerLife: bio.innerLife, offMat: bio.offMat, motivation: bio.motivation, flaw: bio.flaw, speechPattern: bio.speechPattern, signatureConcept: bio.signatureConcept, arcTitle: bio.arcTitle, campaignArc: bio.campaignArc },
    profile: { public: fighter.personalProfile?.public ?? {}, classified: (fighter.personalProfile?.classified ?? []).map(({ id, classification, unlock, text }) => ({ id, classification, unlock, text })), voiceGuide: fighter.personalProfile?.voiceGuide },
    relationships: (fighter.relationships ?? []).map(({ id, type, title, sharedHistory, intensity, targetId, conversationIds }) => ({ id, type, title, sharedHistory, intensity, targetId, targetName: names.get(targetId) ?? targetId, conversationIds: conversationIds ?? [] })),
    conversations: (fighter.authoredConversations ?? []).filter((talk) => !talk.spoiler && pairSafe(talk.fighters, talk.audience)).map(({ id, relationshipId, fighters, context, variant, turns }) => ({ id, relationshipId, fighters, context, variant, turns: turns.map(({ speakerId, text, delivery: how }) => ({ speakerId, text, delivery: how })) })),
    sayings: (fighter.dialogue ?? []).filter((line) => !line.spoiler && ["philosophy", "lore", "rare"].includes(line.context)).map(({ id, context, text }) => ({ id, context, text })),
    campaign: campaign ? {
      id: campaign.id, title: campaign.title, format: campaign.format,
      template: campaign.presentation?.templateId ?? "standard", style: campaign.presentation?.style, intertitles: campaign.presentation?.intertitles ?? {},
      opening: scene(campaign.openingScene), ending: scene(campaign.endingScene),
      nodes: campaign.nodes.map((node) => ({ id: node.id, order: node.order, title: node.title, opponentId: node.opponentId, opponentName: names.get(node.opponentId) ?? node.opponentId, requiresNode: node.requiresNode, scene: node.scene,
        preMatch: (node.script?.preMatch ?? []).map(beat), victory: (node.script?.victory ?? []).map(beat), defeat: (node.script?.defeat ?? []).map(beat) })),
      postCredits: campaign.postCredits ? { id: campaign.postCredits.id, beats: campaign.postCredits.beats.map(beat), relatedCaseFileIds: campaign.postCredits.relatedCaseFileIds ?? [] } : null,
      ...(campaign.storyMode ? { storyMode: campaign.storyMode, scriptVersion: campaign.scriptVersion } : {}),
    } : null,
    caseFileIds: fighter.caseFileIds ?? [], incidentIds: fighter.incidentIds ?? [], cardLore: cardLore(fighter),
  };
}

// LD-02: what a fighter can say outside campaigns. Spoiler and campaign lines are left out before selection.
const VOICE_CONTEXTS = new Set(["general", "first_meeting", "rematch", "rivalry_intro", "rivalry_exchange", "ally_intro", "tag_team", "boss_intro", "mirror_match", "combat", "taking_damage", "comeback", "victory", "defeat"]);
function voice(fighter) {
  return {
    schemaVersion: 6, id: fighter.id, delivery: delivery[fighter.id] ?? "spoken", junior: junior.has(fighter.id),
    rivals: (fighter.relationships ?? []).filter((relation) => /rival/i.test(relation.type)).map((relation) => relation.targetId),
    lines: (fighter.dialogue ?? []).filter((line) => !line.spoiler && VOICE_CONTEXTS.has(line.context)).map(({ id, context, text, targetId, audience, delivery: how, weight }) => ({ id, context, text, ...(targetId ? { targetId } : {}), audience, delivery: how, weight: weight ?? 1 })),
    reactive: (fighter.reactiveDialogue ?? []).filter((line) => !line.spoiler).map(({ id, triggerId, event, text, audience, delivery: how, weight }) => ({ id, triggerId, event, text, audience, delivery: how, weight: weight ?? 1 })),
    conversations: (fighter.authoredConversations ?? []).filter((talk) => !talk.spoiler).map(({ id, fighters, context, variant, priority, weight, audience, conditions, turns }) => ({ id, fighters, context, variant, priority, weight: weight ?? 1, audience, conditions: conditions ?? {}, turns: turns.map(({ speakerId, targetId, text, delivery: how }) => ({ speakerId, targetId, text, delivery: how })) })),
  };
}

const digest = createHash("sha256").update(rosterText).digest("hex");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "fighters"), { recursive: true });
mkdirSync(join(out, "voices"), { recursive: true });
const write = (path, value) => writeFileSync(join(out, path), `${JSON.stringify(value)}\n`);

const index = roster.fighters.map((fighter) => ({ id: fighter.id, name: fighter.name, arcTitle: fighter.biography?.arcTitle, motivation: fighter.biography?.motivation, campaignTitle: fighter.campaign?.title ?? null, nodes: fighter.campaign?.nodes.length ?? 0, relationships: fighter.relationships?.length ?? 0, caseFileIds: fighter.caseFileIds ?? [] }));
for (const fighter of roster.fighters) { write(`fighters/${fighter.id}.json`, dossier(fighter)); write(`voices/${fighter.id}.json`, voice(fighter)); }
const incidentById = new Map(incidents.map((incident) => [incident.id, incident]));
const archive = caseFiles.map((file) => {
  const incident = incidentById.get(file.incidentId);
  return { id: file.id, title: file.title, fighters: file.fighters, unlock: file.unlock, partialReveal: file.partialReveal,
    teaser: incident?.establishedCore ?? "", evidence: incident?.proposedEvidence ?? file.reward?.artifactDescription ?? "",
    evidenceNodes: file.evidenceNodes.map(({ fighterId, nodeId, title, evidence }) => ({ fighterId, nodeId, title, evidence })),
    witnessAccounts: (incident?.witnessAccounts ?? []).map(({ id, fighterId, text }) => ({ id, fighterId, text })),
    unresolved: incident?.unresolved ?? [],
    report: { title: file.reward?.documentTitle ?? file.title, body: file.reward?.documentBody ?? [], summary: file.reward?.text ?? "" } };
});
const triggers = (contract.triggers ?? []).map(({ id, event, priority, conditions, maxPerMatch, minimumMatchesBetweenSameLine, allowInCampaign }) => ({ id, event, priority, conditions, maxPerMatch, cooldownMatches: minimumMatchesBetweenSameLine, allowInCampaign }));
write("index.json", { schemaVersion: 6, source: "roster.json", sha256: digest, world: { title: roster.world?.title, premise: roster.world?.premise }, juniorFighterIds: [...junior], triggers, fighters: index });
write("archive.json", { schemaVersion: 6, sha256: digest, caseFiles: archive, supportingCast: supporting.map(({ id, name, role, personality, sample }) => ({ id, name, role, personality, sample })) });
const lore = roster.fighters.reduce((sum, fighter) => sum + cardLore(fighter).length, 0);
const proposed = roster.fighters.reduce((sum, fighter) => sum + (fighter.cardLoreLinks?.length ?? 0), 0);
console.log(`Living Dojo: ${roster.fighters.length} dossiers, ${archive.length} case files, ${lore}/${proposed} card lore links verified against the catalog. roster sha256 ${digest.slice(0, 12)}`);
