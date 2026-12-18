// The Living Dojo on this device (LD-04): which character campaign chapters you have won, and what that opens in
// the Personnel Files. Records are public, confidential after the fighter's campaign, highly classified after the
// campaign plus the fighter's Gold Seal (the existing mastery), and a case file shows a teaser once any of its
// fighters' campaigns is complete and the full report once all are. These gates are progression, not security.
// The reducer is pure; the store is localStorage. No cloud, no other players' progress.
import { useSyncExternalStore } from "react";
import { asObject, defineRecord } from "../platform/save-record.ts";

import { saveKey } from "../platform/save-manifest.ts";
// ---------- Content shapes (scripts/probes/project-living-dojo.mjs writes them from roster.json) ----------

/** `speakerName` is set for speakers who are not fighters (supporting cast and content/story/speakers.json). */
export type Beat = { id: string; kind: string; text: string; speakerId: string | null; speakerName?: string | null; delivery: string };
export type Scene = { id: string; beats: Beat[] };
export type CampaignNode = { id: string; order: number; title: string; opponentId: string; opponentName: string; requiresNode: string | null; scene: string; preMatch: Beat[]; victory: Beat[]; defeat: Beat[] };
/** `storyMode`: Story Mode's tease and bridge for this campaign, when the rewritten script carries them (read-only; Story
 * Mode falls back to content/story/story-mode.json). */
export type Campaign = { id: string; title: string; format: string; template: string; style?: string; intertitles: { opening?: string; nodes?: Record<string, string>; ending?: string; postCredits?: string }; opening: Scene | null; ending: Scene | null; nodes: CampaignNode[]; postCredits: { id: string; beats: Beat[]; relatedCaseFileIds: string[] } | null; storyMode?: { tease?: string; bridge?: string } };
export type Unlock = { kind: string; fighterId?: string; fighterIds?: string[]; requiresCampaignCompleted?: boolean };
type ClassifiedRecord = { id: string; classification: "confidential" | "highly_classified" | string; unlock: Unlock; text: string };
export type Dossier = {
  schemaVersion: number; id: string; name: string; delivery: string; junior: boolean;
  biography: { origin?: string; innerLife?: string; offMat?: string; motivation?: string; flaw?: string; speechPattern?: string; signatureConcept?: string; arcTitle?: string; campaignArc?: string };
  profile: { public: Record<string, unknown>; classified: ClassifiedRecord[]; voiceGuide?: string };
  relationships: { id: string; type: string; title: string; sharedHistory: string; intensity: number; targetId: string; targetName: string; conversationIds: string[] }[];
  conversations: { id: string; relationshipId: string; fighters: string[]; context: string; variant: string; turns: { speakerId: string; text: string; delivery: string }[] }[];
  sayings: { id: string; context: string; text: string }[];
  campaign: Campaign | null;
  caseFileIds: string[]; incidentIds: string[];
  cardLore: { id: string; cardCatalogId: string; cardName: string; relationship: string; lore: string }[];
};
export type CaseFile = {
  id: string; title: string; fighters: string[]; unlock: Unlock; partialReveal: Unlock; teaser: string; evidence: string;
  evidenceNodes: { fighterId: string; nodeId: string; title: string; evidence: string }[];
  witnessAccounts: { id: string; fighterId: string; text: string }[]; unresolved: string[];
  report: { title: string; body: string[]; summary: string };
};
export type IndexEntry = { id: string; name: string; arcTitle?: string; motivation?: string; campaignTitle: string | null; nodes: number; relationships: number; caseFileIds: string[] };

// ---------- Progress ----------

type CampaignProgress = { nodes: string[]; completedAt: string; startedAt: string };
export type LivingSave = { version: 1; campaigns: Record<string, CampaignProgress>; seenPostCredits: string[] };
export const emptyLivingSave = (): LivingSave => ({ version: 1, campaigns: {}, seenPostCredits: [] });

/** Records a won chapter. Idempotent: winning a chapter twice changes nothing; the campaign completes once. */
/**
 * File a won chapter. Only a chapter of this campaign whose prerequisite is already won counts; the campaign is complete
 * when every one of its chapters is won (not when some number of wins is reached). Winning twice changes nothing.
 */
export function completeNode(save: LivingSave, fighterId: string, nodeId: string, chapters: Pick<CampaignNode, "id" | "requiresNode">[], now: string): LivingSave {
  const current = save.campaigns[fighterId] ?? { nodes: [], completedAt: "", startedAt: now };
  const chapter = chapters.find((entry) => entry.id === nodeId);
  if (!chapter || current.nodes.includes(nodeId)) return save;
  if (chapter.requiresNode && !current.nodes.includes(chapter.requiresNode)) return save;
  const nodes = [...current.nodes, nodeId];
  const complete = chapters.every((entry) => nodes.includes(entry.id));
  return { ...save, campaigns: { ...save.campaigns, [fighterId]: { ...current, nodes, completedAt: current.completedAt || (complete ? now : "") } } };
}

export const campaignDone = (save: LivingSave, fighterId: string) => Boolean(save.campaigns[fighterId]?.completedAt);

// ---------- Gates ----------

/** `trusted`: the fighter trusts you after Job Board work for them, which opens their confidential record too. */
export type Facts = { completed: (fighterId: string) => boolean; mastered: (fighterId: string) => boolean; trusted?: (fighterId: string) => boolean };

/** Whether one of a fighter's classified records is open: its own unlock, or (confidential only) the fighter's trust. */
export function recordOpen(record: Pick<ClassifiedRecord, "classification" | "unlock">, fighterId: string, facts: Facts): boolean {
  return unlocked(record.unlock, facts) || (record.classification === "confidential" && Boolean(facts.trusted?.(fighterId)));
}

/** Whether an unlock condition is met. Unknown kinds stay locked rather than guessing. */
export function unlocked(unlock: Unlock | undefined, facts: Facts): boolean {
  if (!unlock) return true;
  const ids = unlock.fighterIds ?? (unlock.fighterId ? [unlock.fighterId] : []);
  switch (unlock.kind) {
    case "public": return true;
    case "campaign_completed": return ids.length > 0 && ids.every(facts.completed);
    case "fighter_mastered": return ids.length > 0 && ids.every((id) => facts.mastered(id) && (!unlock.requiresCampaignCompleted || facts.completed(id)));
    case "all_campaigns_completed": return ids.length > 0 && ids.every(facts.completed);
    case "any_campaign_completed": return ids.some(facts.completed);
    default: return false;
  }
}

/** What a locked record needs, in words for the sealed folder. */
export function unlockHint(unlock: Unlock, names: (id: string) => string): string {
  const who = (unlock.fighterIds ?? (unlock.fighterId ? [unlock.fighterId] : [])).map(names);
  switch (unlock.kind) {
    case "campaign_completed": return `Win all of ${who.join(" and ")}'s chapters in Story Mode`;
    case "fighter_mastered": return `Win all of ${who.join(" and ")}'s chapters in Story Mode and earn the Gold Seal`;
    case "all_campaigns_completed": return `Win every chapter of these fighters in Story Mode: ${who.join(", ")}`;
    case "any_campaign_completed": return `Win all of any one fighter's chapters in Story Mode: ${who.join(", ")}`;
    default: return "Sealed";
  }
}

/** A case file is sealed, shows its teaser (any participant's campaign done) or opens in full (all done). */
export function caseAccess(file: Pick<CaseFile, "unlock" | "partialReveal">, facts: Facts): "sealed" | "teaser" | "open" {
  if (unlocked(file.unlock, facts)) return "open";
  return unlocked(file.partialReveal, facts) ? "teaser" : "sealed";
}

// ---------- Store ----------

const KEY = saveKey("paper-fu-living-dojo-v1");
const listeners = new Set<() => void>();
let cached: LivingSave | null = null;

/** A stored value as the save, field by field; an unknown version or shape is an empty save. */
function asLivingSave(value: unknown): LivingSave {
  const parsed = value as { version?: unknown; campaigns?: unknown; seenPostCredits?: unknown } | null;
  if (!parsed || parsed.version !== 1 || typeof parsed.campaigns !== "object") return emptyLivingSave();
  const campaigns: Record<string, CampaignProgress> = {};
  for (const [id, entry] of Object.entries(parsed.campaigns as Record<string, Partial<CampaignProgress>>)) {
    if (!entry || !Array.isArray(entry.nodes)) continue;
    campaigns[id] = { nodes: entry.nodes.filter((node): node is string => typeof node === "string"), completedAt: typeof entry.completedAt === "string" ? entry.completedAt : "", startedAt: typeof entry.startedAt === "string" ? entry.startedAt : "" };
  }
  return { version: 1, campaigns, seenPostCredits: Array.isArray(parsed.seenPostCredits) ? parsed.seenPostCredits.filter((id: unknown) => typeof id === "string") : [] };
}

const livingRecord = defineRecord<LivingSave>({ label: "Living Dojo record", key: KEY, version: 1, parse: asLivingSave, empty: emptyLivingSave, readable: (text) => { const stored = asObject(JSON.parse(text)); return stored?.version === 1 && asObject(stored.campaigns) !== null; } });

/** Reads the save, tolerating old, partial or corrupted data (it falls back field by field). */
export function parseLivingSave(raw: string | null): LivingSave {
  return livingRecord.fromText(raw) ?? emptyLivingSave();
}

export function readLivingSave(): LivingSave {
  cached ??= livingRecord.read();
  return cached;
}

function write(next: LivingSave) {
  cached = next;
  livingRecord.write(next);
  for (const listener of listeners) listener();
  return next;
}

export const recordChapterWin = (fighterId: string, nodeId: string, chapters: Pick<CampaignNode, "id" | "requiresNode">[]) => write(completeNode(readLivingSave(), fighterId, nodeId, chapters, new Date().toISOString()));

export function useLivingSave() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, readLivingSave, emptyLivingSave);
}
